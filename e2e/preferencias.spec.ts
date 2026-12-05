import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  QUALITY_KEY,
  THEME_COOKIE,
  canvasStats,
  openPanel,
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

test.describe("tema do site", () => {
  test("o botão do cabeçalho alterna claro e escuro e a escolha volta ao recarregar", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    const header = page.getByRole("banner");
    const toDark = header.getByRole("button", { name: "Ativar tema escuro" });
    const toLight = header.getByRole("button", { name: "Ativar tema claro" });
    await expect(toDark).toBeVisible();
    const lightBackground = await pageBackground(page);

    await toDark.click();
    await expect(toLight).toBeVisible();
    await expect.poll(() => pageBackground(page)).not.toBe(lightBackground);
    const darkBackground = await pageBackground(page);
    const themeCookie = async () =>
      (await context.cookies()).find((cookie) => cookie.name === THEME_COOKIE)?.value;
    await expect.poll(themeCookie).toBe("escuro");

    await page.reload();
    await expect(toLight).toBeVisible();
    expect(await pageBackground(page)).toBe(darkBackground);

    await toLight.click();
    await expect(toDark).toBeVisible();
    await expect.poll(() => pageBackground(page)).toBe(lightBackground);
    await expect.poll(themeCookie).toBe("claro");
    await page.reload();
    await expect(toDark).toBeVisible();
    expect(await pageBackground(page)).toBe(lightBackground);
  });
});

/** O vidro dos painéis no `<html>`: "none" quando a qualidade Baixa o tira (`disableGlass`). */
function glassFilter(page: Page): Promise<string> {
  return page.evaluate(() => document.documentElement.style.getPropertyValue("--glass-filter"));
}

function meanLuma(page: Page): () => Promise<number> {
  return async () => (await canvasStats(page)).meanLuma;
}

test.describe("dia e noite da cena", () => {
  test("o controle do painel da cena alterna a luz, escurece a cena e a escolha volta ao recarregar", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    // No celular a gaveta abre na aba Cena: a luz de antes e a de depois com a mesma casca por cima.
    const lighting = (await openPanel(page, "Cena")).getByRole("group", { name: "Luz", exact: true });
    const day = await waitForSceneDrawn(page);
    const dayOption = lighting.getByRole("radio", { name: "Dia", exact: true });
    const nightOption = lighting.getByRole("radio", { name: "Noite", exact: true });
    await expect(dayOption).toBeChecked();

    await nightOption.check();
    await expect(nightOption).toBeChecked();
    await expect(dayOption).not.toBeChecked();
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("night");
    await expect
      .poll(meanLuma(page), { message: "a cena não escureceu à noite" })
      .toBeLessThan(day.meanLuma - 5);

    await page.reload();
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");
    await expect(nightOption).toBeChecked();
    await expect.poll(meanLuma(page)).toBeLessThan(day.meanLuma - 5);

    await dayOption.check();
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("day");
  });
});

test.describe("qualidade da cena", () => {
  test("a qualidade fica no painel da cena; a \"Baixa\" fica salva e tira o vidro", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const quality = (await openPanel(page, "Cena")).getByRole("group", { name: "Qualidade", exact: true });
    const option = (name: string) => quality.getByRole("radio", { name, exact: true });
    await expect(option("Auto")).toBeChecked();
    await expect(quality).toHaveAccessibleDescription(
      /^Neste aparelho, o automático usa a (Alta|Média|Baixa)\.$/,
    );

    await option("Média").check();
    await expect.poll(() => storedValue(page, QUALITY_KEY)).toBe("medium");
    await expect(quality).toHaveAccessibleDescription("");
    await expect.poll(() => glassFilter(page)).toBe("");

    await option("Baixa").check();
    await expect.poll(() => storedValue(page, QUALITY_KEY)).toBe("low");
    await expect.poll(() => glassFilter(page)).toBe("none");

    await page.reload();
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");
    await expect(option("Baixa")).toBeChecked();
    await expect(option("Auto")).not.toBeChecked();
    await expect.poll(() => glassFilter(page)).toBe("none");
  });
});

test.describe("atalhos da cena", () => {
  test("V alterna a vista e L, a luz; com modificador ou num campo de texto, nada", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const panel = await openPanel(page, "Cena");
    const view = panel.getByRole("group", { name: "Vista", exact: true });
    const lighting = panel.getByRole("group", { name: "Luz", exact: true });
    const front = view.getByRole("radio", { name: "Frente", exact: true });
    const threeQuarters = view.getByRole("radio", { name: "3/4 (três quartos)", exact: true });
    const night = lighting.getByRole("radio", { name: "Noite", exact: true });
    await expect(view).toHaveAttribute("aria-keyshortcuts", "V");
    await expect(view).toHaveAttribute("title", "Vista (V)");
    await expect(lighting).toHaveAttribute("aria-keyshortcuts", "L");
    await expect(lighting).toHaveAttribute("title", "Luz (L)");
    await expect(threeQuarters).toBeChecked();
    const announcement = page.getByRole("status").filter({ hasText: /^(Vista|Luz): / });

    // O atalho vale com o foco no painel (ou no palco, ou no cabeçalho).
    await threeQuarters.focus();
    await page.keyboard.press("v");
    await expect(front).toBeChecked();
    await expect(announcement).toHaveText("Vista: Frente");
    await page.keyboard.press("V");
    await expect(threeQuarters).toBeChecked();
    await expect(announcement).toHaveText("Vista: três quartos");

    await page.keyboard.press("l");
    await expect(night).toBeChecked();
    await expect(announcement).toHaveText("Luz: Noite");
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("night");

    // Com Ctrl ou Shift a letra é de outro atalho.
    await page.keyboard.press("Shift+L");
    await page.keyboard.press("Control+v");
    await expect(night).toBeChecked();
    await expect(threeQuarters).toBeChecked();

    // Num campo de texto, as letras escrevem.
    await page.getByRole("banner").getByRole("button", { name: /^Salvar/ }).click();
    const title = page.getByRole("dialog", { name: "Salvar e compartilhar" }).getByLabel("Título (opcional)");
    await expect(title).toBeFocused();
    await page.keyboard.type("vl");
    await expect(title).toHaveValue("vl");
    await page.keyboard.press("Escape");
    await expect(night).toBeChecked();
    await expect(threeQuarters).toBeChecked();
  });

  test("as setas movem a escolha dentro das pílulas de vista e luz", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const panel = await openPanel(page, "Cena");
    const view = panel.getByRole("group", { name: "Vista", exact: true });
    const lighting = panel.getByRole("group", { name: "Luz", exact: true });
    const front = view.getByRole("radio", { name: "Frente", exact: true });
    const threeQuarters = view.getByRole("radio", { name: "3/4 (três quartos)", exact: true });
    const night = lighting.getByRole("radio", { name: "Noite", exact: true });
    await expect(threeQuarters).toBeChecked();
    await threeQuarters.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(front).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(threeQuarters).toBeChecked();
    await lighting.getByRole("radio", { name: "Dia", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(night).toBeChecked();
  });
});
