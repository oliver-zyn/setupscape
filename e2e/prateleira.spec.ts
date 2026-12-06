import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPanel, partsList, pickProduct, saveSetup, waitForSceneDrawn } from "./helpers";

const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GR75Q",
};

/** O grupo "Prateleira", na seção QUARTO do painel da cena. */
function shelfGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Prateleira", exact: true });
}

function shelfSwitch(page: Page, name: "Prateleira na parede" | "Painel hexagonal de LED"): Locator {
  return shelfGroup(page).getByRole("switch", { name, exact: true });
}

function shelfStripSwitch(page: Page): Locator {
  return page.getByRole("group", { name: "Fitas de LED", exact: true }).getByRole("switch", { name: "Na prateleira" });
}

function panelColorGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Cor do painel", exact: true });
}

/** O próximo pedido de um GLB. */
function modelRequest(page: Page, file: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${file}`), { timeout: 60_000 });
}

test.describe("prateleira e painel hexagonal", () => {
  test("liga a prateleira, o painel com uma cor e a fita na borda, e o link salvo mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    // Sem prateleira, a fita da borda dela fica bloqueada, com o motivo; o painel nem aparece.
    await expect(shelfStripSwitch(page)).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("Sem prateleira na cena: ponha a prateleira para acender a fita na borda dela.")).toBeVisible();
    await expect(shelfSwitch(page, "Painel hexagonal de LED")).toHaveCount(0);

    const shelfModel = modelRequest(page, "wall_shelf.glb");
    await shelfSwitch(page, "Prateleira na parede").check();
    await expect(shelfSwitch(page, "Prateleira na parede")).toBeChecked();
    await shelfModel;
    await expect(shelfGroup(page).getByRole("group", { name: "Cor da prateleira" })).toBeVisible();

    const panelModel = modelRequest(page, "hex_panel.glb");
    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await shelfSwitch(page, "Painel hexagonal de LED").focus();
    await page.keyboard.press("Space");
    await expect(shelfSwitch(page, "Painel hexagonal de LED")).toBeChecked();
    await panelModel;
    const colors = panelColorGroup(page);
    await expect(colors.getByRole("button", { name: "Seguir a luz do quarto" })).toHaveAttribute("aria-pressed", "true");
    await colors.getByRole("button", { name: "Rosa", exact: true }).click();
    await expect(colors.getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute("aria-pressed", "true");

    // Um monitor de 27" no pé: a prateleira e o painel continuam cabendo (o painel vai para o lado dele).
    await pickProduct(page, MONITOR);
    await openPanel(page, "Cena");
    await expect(shelfSwitch(page, "Painel hexagonal de LED")).toBeChecked();
    await expect(page.getByText("O painel hexagonal não aparece.", { exact: false })).toHaveCount(0);

    await expect(shelfStripSwitch(page)).not.toHaveAttribute("aria-disabled", "true");
    await shelfStripSwitch(page).check();
    await expect(shelfStripSwitch(page)).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede os dois modelos e a lista mostra as peças.
    const viewer = await context.newPage();
    const viewerShelf = modelRequest(viewer, "wall_shelf.glb");
    const viewerPanel = modelRequest(viewer, "hex_panel.glb");
    await viewer.goto(page.url());
    await Promise.all([viewerShelf, viewerPanel]);
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    expect(parts).toContain("Prateleira flutuante");
    expect(parts).toContain("Painel hexagonal de LED");
    expect(parts).toContain("Fita de LED");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Cena");
    await expect(shelfSwitch(viewer, "Prateleira na parede")).toBeChecked();
    await expect(shelfSwitch(viewer, "Painel hexagonal de LED")).toBeChecked();
    await expect(shelfStripSwitch(viewer)).toBeChecked();
    await expect(panelColorGroup(viewer).getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await viewer.close();
  });

  test("no celular, a prateleira fica na gaveta da cena", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    const shelf = shelfSwitch(page, "Prateleira na parede");
    await shelf.scrollIntoViewIfNeeded();
    await expect(shelf).toBeVisible();
    const model = modelRequest(page, "wall_shelf.glb");
    await shelf.tap();
    await expect(shelf).toBeChecked();
    await model;
    const panel = shelfSwitch(page, "Painel hexagonal de LED");
    await panel.scrollIntoViewIfNeeded();
    await panel.tap();
    await expect(panel).toBeChecked();
    const follow = panelColorGroup(page).getByRole("button", { name: "Seguir a luz do quarto" });
    await follow.scrollIntoViewIfNeeded();
    await expect(follow).toBeVisible();

    await shelf.scrollIntoViewIfNeeded();
    await shelf.tap();
    await expect(shelf).not.toBeChecked();
    await expect(panelColorGroup(page)).toHaveCount(0);
    await waitForSceneDrawn(page);
  });
});
