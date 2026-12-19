import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  QUALITY_KEY,
  THEME_KEY,
  cameraBar,
  cameraViewButton,
  canvasStats,
  chooseLighting,
  gotoEditor,
  lightingButton,
  presetGallery,
  waitForSceneDrawn,
} from "./helpers";

/** Cor de fundo efetiva da página (o body, ou o html se o body for transparente). */
function pageBackground(page: Page): Promise<string> {
  return page.evaluate(() => {
    const transparent = (color: string) => color === "transparent" || color === "rgba(0, 0, 0, 0)";
    const body = getComputedStyle(document.body).backgroundColor;
    return transparent(body) ? getComputedStyle(document.documentElement).backgroundColor : body;
  });
}

function storedValue(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => window.localStorage.getItem(name), key);
}

/**
 * Recarrega o editor. Sem link salvo neste navegador, a cena não fica guardada
 * e a galeria de setups prontos abre de novo: fecha no "Fechar". As
 * preferências (tema, luz, qualidade) ficam.
 */
async function reloadEditor(page: Page): Promise<void> {
  await page.reload();
  const gallery = presetGallery(page);
  await expect(gallery).toBeVisible({ timeout: 30_000 });
  await gallery.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(gallery).toBeHidden();
}

test.describe("tema do site", () => {
  test("o botão do cabeçalho alterna claro e escuro e a escolha volta ao recarregar", async ({ page, context }) => {
    await gotoEditor(page);
    const header = page.getByRole("banner");
    const toDark = header.getByRole("button", { name: "Ativar tema escuro" });
    const toLight = header.getByRole("button", { name: "Ativar tema claro" });
    await expect(toDark).toBeVisible();
    const lightBackground = await pageBackground(page);

    await toDark.click();
    await expect(toLight).toBeVisible();
    await expect.poll(() => pageBackground(page)).not.toBe(lightBackground);
    const darkBackground = await pageBackground(page);
    const savedTheme = () => storedValue(page, THEME_KEY);
    await expect.poll(savedTheme).toBe("escuro");

    await reloadEditor(page);
    await expect(toLight).toBeVisible();
    expect(await pageBackground(page)).toBe(darkBackground);

    await toLight.click();
    await expect(toDark).toBeVisible();
    await expect.poll(() => pageBackground(page)).toBe(lightBackground);
    await expect.poll(savedTheme).toBe("claro");
    // O site não grava cookie nenhum: o tema e as outras preferências ficam no localStorage.
    expect(await context.cookies()).toEqual([]);
    await reloadEditor(page);
    await expect(toDark).toBeVisible();
    expect(await pageBackground(page)).toBe(lightBackground);
  });
});

/** O vidro da interface no `<html>`: "none" quando a qualidade Baixa o tira (`disableGlass`). */
function glassFilter(page: Page): Promise<string> {
  return page.evaluate(() => document.documentElement.style.getPropertyValue("--glass-filter"));
}

function meanLuma(page: Page): () => Promise<number> {
  return async () => (await canvasStats(page)).meanLuma;
}

test.describe("dia e noite da cena", () => {
  test("a barra da câmera alterna a luz, escurece a cena e a escolha volta ao recarregar", async ({ page }) => {
    await gotoEditor(page);
    const day = await waitForSceneDrawn(page);
    await expect(lightingButton(page, "Dia")).toHaveAttribute("aria-pressed", "true");

    await chooseLighting(page, "Noite");
    await expect(lightingButton(page, "Dia")).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("night");
    await expect
      .poll(meanLuma(page), { message: "a cena não escureceu à noite" })
      .toBeLessThan(day.meanLuma - 5);

    await reloadEditor(page);
    await waitForSceneDrawn(page);
    await expect(lightingButton(page, "Noite")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(meanLuma(page)).toBeLessThan(day.meanLuma - 5);

    await chooseLighting(page, "Dia");
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("day");
  });
});

/** Abre "Ajustes" (⚙) no cabeçalho e devolve o menu. */
async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole("banner").getByRole("button", { name: "Ajustes", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

const AUTO_NOTE =
  /^No Auto, a cena se ajusta ao aparelho\. Aqui, ela usa a (Alta|Média|Baixa)\.$/;

/** As opções de qualidade (o grupo de rádios dentro de "Qualidade da cena"), descritas pela nota do Auto. */
function qualityChoices(menu: Locator): Locator {
  return menu.getByRole("group", { name: "Qualidade da cena", exact: true }).getByRole("group");
}

test.describe("qualidade da cena", () => {
  test("a qualidade fica em Ajustes; a \"Baixa\" fica salva e tira o vidro", async ({ page }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    let menu = await openSettings(page);
    await expect(menu.getByRole("group", { name: "Qualidade da cena", exact: true })).toBeVisible();
    const option = (name: string) => menu.getByRole("menuitemradio", { name, exact: true });
    await expect(option("Auto")).toBeChecked();
    // O Auto diz o que escolheu neste aparelho, na descrição das opções.
    await expect(menu.getByText(AUTO_NOTE)).toBeVisible();
    await expect(qualityChoices(menu)).toHaveAccessibleDescription(AUTO_NOTE);

    await option("Média").click();
    await expect(option("Média")).toBeChecked();
    await expect.poll(() => storedValue(page, QUALITY_KEY)).toBe("medium");
    await expect(menu.getByText(AUTO_NOTE)).toHaveCount(0);
    await expect(qualityChoices(menu)).toHaveAccessibleDescription("");
    await expect.poll(() => glassFilter(page)).toBe("");

    await option("Baixa").click();
    await expect.poll(() => storedValue(page, QUALITY_KEY)).toBe("low");
    await expect.poll(() => glassFilter(page)).toBe("none");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    await reloadEditor(page);
    await waitForSceneDrawn(page);
    menu = await openSettings(page);
    await expect(option("Baixa")).toBeChecked();
    await expect(option("Auto")).not.toBeChecked();
    await expect.poll(() => glassFilter(page)).toBe("none");
  });
});

test.describe("atalhos da cena", () => {
  test("V alterna a vista e L, a luz; com modificador ou num campo de texto, nada", async ({ page }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const view = cameraBar(page).getByRole("group", { name: "Vista", exact: true });
    const lighting = cameraBar(page).getByRole("group", { name: "Luz", exact: true });
    const front = cameraViewButton(page, "Frente");
    const threeQuarters = cameraViewButton(page, "3/4 (três quartos)");
    const night = lightingButton(page, "Noite");
    await expect(view).toHaveAttribute("aria-keyshortcuts", "V");
    await expect(lighting).toHaveAttribute("aria-keyshortcuts", "L");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");
    const announcement = page.getByRole("status").filter({ hasText: /^(Vista|Luz): / });

    // O atalho vale com o foco na barra da câmera (ou no palco, ou no cabeçalho).
    await threeQuarters.focus();
    await page.keyboard.press("v");
    await expect(front).toHaveAttribute("aria-pressed", "true");
    await expect(announcement).toHaveText("Vista: Frente");
    await page.keyboard.press("V");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");
    await expect(announcement).toHaveText("Vista: três quartos");

    await page.keyboard.press("l");
    await expect(night).toHaveAttribute("aria-pressed", "true");
    await expect(announcement).toHaveText("Luz: Noite");
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("night");

    // Com Ctrl ou Shift a letra é de outro atalho.
    await page.keyboard.press("Shift+L");
    await page.keyboard.press("Control+v");
    await expect(night).toHaveAttribute("aria-pressed", "true");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");

    // Num campo de texto, as letras escrevem.
    await page.getByRole("banner").getByRole("button", { name: /^Salvar/ }).click();
    const title = page.getByRole("dialog", { name: "Salvar e compartilhar" }).getByLabel("Título (opcional)");
    await expect(title).toBeFocused();
    await page.keyboard.type("vl");
    await expect(title).toHaveValue("vl");
    await page.keyboard.press("Escape");
    await expect(night).toHaveAttribute("aria-pressed", "true");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");
  });

  test("as setas andam dentro da vista e da luz, Espaço e Enter escolhem, Tab passa de uma à outra", async ({
    page,
  }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const front = cameraViewButton(page, "Frente");
    const threeQuarters = cameraViewButton(page, "3/4 (três quartos)");
    const day = lightingButton(page, "Dia");
    const night = lightingButton(page, "Noite");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");

    await threeQuarters.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(front).toBeFocused();
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(front).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowRight");
    await expect(threeQuarters).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("Tab");
    await expect(day).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(night).toBeFocused();
    await page.keyboard.press("Space");
    await expect(night).toHaveAttribute("aria-pressed", "true");
    await expect(day).toHaveAttribute("aria-pressed", "false");
  });
});
