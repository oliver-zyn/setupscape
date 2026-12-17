import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addDecoration,
  addPiece,
  decorationAdder,
  gotoEditor,
  openGroup,
  openMoreOptions,
  openRow,
  optionRadio,
  partsList,
  rowButton,
  saveSetup,
  switchControl,
  waitForSceneDrawn,
} from "./helpers";

const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

const NO_SHELF_REASON = "Sem prateleira na cena: ponha a prateleira (em Decoração) para acender a fita dela.";

/** O chip "Na prateleira" das fitas de LED, em "Mais opções" do grupo Quarto. */
async function shelfStrip(page: Page): Promise<Locator> {
  const card = await openGroup(page, "Quarto");
  await openMoreOptions(card);
  return card.getByRole("group", { name: "Fitas de LED", exact: true }).getByRole("button", { name: "Na prateleira" });
}

function panelSwitch(card: Locator): Locator {
  return switchControl(card, "Painel hexagonal de LED");
}

/** "Cor própria do painel": desligado, o painel segue a luz do quarto. */
function ownPanelColor(card: Locator): Locator {
  return switchControl(card, "Cor própria do painel");
}

/** O próximo pedido de um GLB. */
function modelRequest(page: Page, file: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${file}`), { timeout: 60_000 });
}

test.describe("prateleira e painel hexagonal", () => {
  test("põe a prateleira, o painel com uma cor e a fita na borda, e o link salvo mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    // Sem prateleira, a fita da borda dela fica bloqueada, com o motivo.
    let strip = await shelfStrip(page);
    await expect(strip).toHaveAttribute("aria-disabled", "true");
    await expect(strip).toHaveAccessibleDescription(NO_SHELF_REASON);
    await expect(page.getByText(NO_SHELF_REASON)).toBeVisible();

    // A prateleira entra pela Decoração; a linha dela abre com a cor e o painel.
    const decor = await openGroup(page, "Decoração");
    await expect(rowButton(decor, "Prateleira")).toHaveCount(0);
    const shelfModel = modelRequest(page, "wall_shelf.glb");
    await addDecoration(page, "Prateleira");
    await shelfModel;
    await expect(rowButton(decor, "Prateleira")).toHaveAttribute("aria-expanded", "true");
    await expect(decor.getByRole("radiogroup", { name: "Cor da prateleira", exact: true })).toBeVisible();
    // Já na cena, ela sai da lista de pôr.
    await expect(decorationAdder(decor).getByRole("button", { name: "Prateleira", exact: true })).toHaveCount(0);

    const panelModel = modelRequest(page, "hex_panel.glb");
    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await panelSwitch(decor).focus();
    await page.keyboard.press("Space");
    await expect(panelSwitch(decor)).toBeChecked();
    await panelModel;
    await expect(ownPanelColor(decor)).not.toBeChecked();
    await ownPanelColor(decor).click();
    await expect(ownPanelColor(decor)).toBeChecked();
    const rosa = optionRadio(decor, "Cor da luz do painel hexagonal", "Rosa");
    await rosa.click();
    await expect(rosa).toBeChecked();

    // Um monitor de 27" no pé: a prateleira e o painel continuam cabendo (o painel vai para o lado dele).
    await addPiece(page, MONITOR);
    const after = await openGroup(page, "Decoração");
    await openRow(after, "Prateleira");
    await expect(panelSwitch(after)).toBeChecked();
    await expect(after.getByText("O painel hexagonal não aparece.", { exact: false })).toHaveCount(0);

    strip = await shelfStrip(page);
    await expect(strip).not.toHaveAttribute("aria-disabled", "true");
    await strip.click();
    await expect(strip).toHaveAttribute("aria-pressed", "true");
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
    const copy = await openGroup(viewer, "Decoração");
    await openRow(copy, "Prateleira");
    await expect(panelSwitch(copy)).toBeChecked();
    await expect(ownPanelColor(copy)).toBeChecked();
    await expect(optionRadio(copy, "Cor da luz do painel hexagonal", "Rosa")).toBeChecked();
    await expect(await shelfStrip(viewer)).toHaveAttribute("aria-pressed", "true");
    await viewer.close();
  });

  test("no celular, a prateleira fica na folha da Decoração", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    const model = modelRequest(page, "wall_shelf.glb");
    const card = await addDecoration(page, "Prateleira");
    await model;
    const shelfRow = rowButton(card, "Prateleira");
    await expect(shelfRow).toHaveAttribute("aria-expanded", "true");
    const panel = panelSwitch(card);
    await panel.scrollIntoViewIfNeeded();
    await panel.tap();
    await expect(panel).toBeChecked();
    const own = ownPanelColor(card);
    await own.scrollIntoViewIfNeeded();
    await expect(own).toBeVisible();

    const remove = card.getByRole("button", { name: "Remover prateleira", exact: true });
    await remove.scrollIntoViewIfNeeded();
    await remove.tap();
    await expect(shelfRow).toHaveCount(0);
    await expect(own).toHaveCount(0);
    await expect(decorationAdder(card).getByRole("button", { name: "Prateleira", exact: true })).toBeVisible();
    await waitForSceneDrawn(page);
  });
});
