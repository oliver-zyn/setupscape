import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openGroupByMarker, partsList, pickProduct, saveSetup, setupPanel, waitForSceneDrawn } from "./helpers";

/** Monitor 27" 16:9 plano do catálogo (`monitor_27_flat`). */
const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GN950",
};

function barSwitch(page: Page): Locator {
  return setupPanel(page).getByRole("switch", { name: "Barra de luz", exact: true });
}

function barColorGroup(page: Page): Locator {
  return setupPanel(page).getByRole("group", { name: "Cor da barra de luz", exact: true });
}

/** O próximo pedido do GLB da barra. */
function barModelRequest(page: Page): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/monitor_light_bar.glb"), {
    timeout: 60_000,
  });
}

test.describe("barra de luz do monitor", () => {
  test("liga com uma cor, o link salvo mantém a barra e tirar o monitor a tira", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await expect(barSwitch(page)).toHaveCount(0);
    await pickProduct(page, MONITOR);

    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await expect(barSwitch(page)).not.toBeChecked();
    await expect(barColorGroup(page)).toHaveCount(0);
    const model = barModelRequest(page);
    await barSwitch(page).focus();
    await page.keyboard.press("Space");
    await expect(barSwitch(page)).toBeChecked();
    await model;

    const colors = barColorGroup(page);
    await expect(colors.getByRole("button", { name: "Padrão" })).toHaveAttribute("aria-pressed", "true");
    await colors.getByRole("button", { name: "Rosa", exact: true }).click();
    await expect(colors.getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede a barra e a lista mostra a peça.
    const viewer = await context.newPage();
    const viewerModel = barModelRequest(viewer);
    await viewer.goto(page.url());
    await viewerModel;
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Barra de luz para monitor");
    await viewer.close();

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^Monitor: /);
    await expect(barSwitch(page)).toBeChecked();
    await expect(barColorGroup(page).getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Sem monitor, a barra sai junto: o interruptor some e, com outro monitor, volta desligado.
    await setupPanel(page).getByRole("button", { name: /^Remover/ }).first().click();
    await expect(barSwitch(page)).toHaveCount(0);
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);
    await expect(barSwitch(page)).not.toBeChecked();
  });

  test("no celular, a barra fica na gaveta do monitor", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);

    const toggle = barSwitch(page);
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeVisible();
    const model = barModelRequest(page);
    await toggle.tap();
    await expect(toggle).toBeChecked();
    await model;
    const follow = barColorGroup(page).getByRole("button", { name: "Seguir a luz do quarto" });
    await follow.scrollIntoViewIfNeeded();
    await follow.tap();
    await expect(follow).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(page);
  });
});
