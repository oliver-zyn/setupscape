import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  QUALITY_KEY,
  THEME_COOKIE,
  canvasStats,
  sceneRegion,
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

test.describe("dia e noite da cena", () => {
  test("o controle alterna a luz, escurece a cena e a escolha volta ao recarregar", async ({ page }) => {
    await page.goto("/");
    const day = await waitForSceneDrawn(page);
    const lighting = sceneRegion(page).getByRole("group", { name: "Luz da cena" });
    const dayButton = lighting.getByRole("button", { name: "Dia" });
    const nightButton = lighting.getByRole("button", { name: "Noite" });
    await expect(dayButton).toHaveAttribute("aria-pressed", "true");

    await nightButton.click();
    await expect(nightButton).toHaveAttribute("aria-pressed", "true");
    await expect(dayButton).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("night");
    await expect
      .poll(async () => (await canvasStats(page)).meanLuma, { message: "a cena não escureceu à noite" })
      .toBeLessThan(day.meanLuma - 5);

    await page.reload();
    await expect(nightButton).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(page);
    await expect.poll(async () => (await canvasStats(page)).meanLuma).toBeLessThan(day.meanLuma - 5);

    await dayButton.click();
    await expect.poll(() => storedValue(page, LIGHTING_KEY)).toBe("day");
  });
});

test.describe("qualidade da cena", () => {
  test("a engrenagem abre o menu e a escolha \"Baixa\" fica salva", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const scene = sceneRegion(page);
    const gear = scene.getByRole("button", { name: /^Qualidade da cena/ });
    await expect(gear).toHaveAttribute("aria-expanded", "false");
    await gear.click();
    await expect(gear).toHaveAttribute("aria-expanded", "true");
    const menu = scene.getByRole("group", { name: "Qualidade" });
    await expect(menu.getByRole("radio", { name: /^Automática/ })).toBeChecked();

    await menu.getByRole("radio", { name: "Baixa", exact: true }).check();
    await expect.poll(() => storedValue(page, QUALITY_KEY)).toBe("low");

    await page.reload();
    await waitForSceneDrawn(page);
    await expect(gear).toHaveAccessibleName(/^Qualidade da cena: Baixa$/);
    await gear.click();
    await expect(menu.getByRole("radio", { name: "Baixa", exact: true })).toBeChecked();
    await expect(menu.getByRole("radio", { name: /^Automática/ })).not.toBeChecked();
  });
});
