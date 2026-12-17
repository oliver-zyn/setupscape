import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { LIGHTING_KEY, openPanel, partsList, saveSetup, scenePanel, setupPanel, waitForSceneDrawn } from "./helpers";

const START = "Começar de um modelo";

function startButton(page: Page): Locator {
  return setupPanel(page).getByRole("button", { name: START, exact: true });
}

function presetDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: START });
}

function groupRow(page: Page, name: string): Locator {
  return setupPanel(page).getByRole("button", { name, exact: true });
}

/** A região de status do painel de peças com o anúncio. */
function announced(page: Page, text: string): Locator {
  return setupPanel(page).getByRole("status").filter({ hasText: text });
}

async function lightIsNight(page: Page): Promise<void> {
  const panel = await openPanel(page, "Cena");
  const night = scenePanel(page).getByRole("group", { name: "Luz", exact: true }).getByRole("radio", { name: "Noite", exact: true });
  await expect(panel).toBeVisible();
  await expect(night).toBeChecked();
}

test.describe("modelos de um clique", () => {
  test.beforeEach(async ({ page }) => {
    // Começa de dia: o modelo é quem põe a noite.
    await page.addInitScript((key) => window.localStorage.setItem(key, "day"), LIGHTING_KEY);
  });

  test("o Roxo sonhador monta o setup, põe a noite e o link salvo abre igual", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);

    // Teclado: abrir, Esc fecha e devolve o foco ao botão.
    await startButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(presetDialog(page)).toBeVisible();
    await expect(presetDialog(page).getByRole("button")).toHaveCount(10);
    await page.keyboard.press("Escape");
    await expect(presetDialog(page)).toBeHidden();
    await expect(startButton(page)).toBeFocused();

    await startButton(page).click();
    await presetDialog(page).getByRole("button", { name: "Roxo sonhador", exact: true }).click();
    await expect(presetDialog(page)).toBeHidden();
    await expect(announced(page, "Modelo Roxo sonhador aplicado.")).toHaveCount(1);
    await expect(groupRow(page, "PC")).toBeFocused();
    await expect(startButton(page)).toHaveCount(0);
    for (const row of ["PC", "Monitor", "Teclado e mouse", "Cadeira", "Extras"]) {
      await expect(groupRow(page, row)).not.toHaveAccessibleDescription("Nenhuma peça escolhida.");
    }
    await lightIsNight(page);
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    for (const name of ["Planta pendente", "Projetor de estrelas branco", "Barra de luz para monitor", "Painel hexagonal de LED"]) {
      expect(parts).toContain(name);
    }
    await viewer.close();
  });

  test("no celular, o modelo entra pela gaveta e a lista cabe em 390 px", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Peças");
    await startButton(page).click();
    const dialog = presetDialog(page);
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await dialog.getByRole("button", { name: "Neon", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(announced(page, "Modelo Neon aplicado.")).toHaveCount(1);
    await expect(groupRow(page, "PC")).toBeFocused();
    await lightIsNight(page);
  });
});
