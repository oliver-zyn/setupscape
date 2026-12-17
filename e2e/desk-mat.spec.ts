import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  partsList,
  piece,
  saveSetup,
  switchControl,
  waitForSceneDrawn,
} from "./helpers";

const KEYBOARD = { group: "Periféricos", add: "Adicionar teclado", piece: "Teclado" } as const;

const DESK_MAT = { group: "Periféricos", add: "Adicionar tapete de mesa", piece: "Tapete de mesa" } as const;

function keyboard(page: Page): Locator {
  return piece(groupCard(page), KEYBOARD.piece);
}

function deskMat(page: Page): Locator {
  return piece(groupCard(page), DESK_MAT.piece);
}

/** Os rádios "Desenho" do tapete, em "Mais opções" dele (o nome dito é "Desenho do tapete"). */
function patternGroup(page: Page): Locator {
  return deskMat(page).getByRole("radiogroup", { name: "Desenho do tapete", exact: true });
}

/** "Apoio de pulso", em "Mais opções" do teclado. */
function wristSwitch(page: Page): Locator {
  return switchControl(keyboard(page), "Apoio de pulso");
}

function wristColors(page: Page): Locator {
  return keyboard(page).getByRole("radiogroup", { name: "Cor do apoio de pulso", exact: true });
}

/** Abre o "Mais opções" do teclado e o do tapete, onde ficam o apoio e o desenho. */
async function openDetails(page: Page): Promise<void> {
  await openMoreOptions(keyboard(page));
  await openMoreOptions(deskMat(page));
}

/** O próximo pedido de um GLB. */
function modelRequest(page: Page, file: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${file}`), { timeout: 60_000 });
}

test.describe("desk mat temático e apoio de pulso", () => {
  test("lua e estrelas no desk mat e apoio de pulso azul; o link mantém os dois", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, KEYBOARD);
    await addPiece(page, DESK_MAT);
    await openDetails(page);

    // Os rádios andam pelas setas: de Liso para Lua e estrelas.
    const patterns = patternGroup(page);
    const plain = patterns.getByRole("radio", { name: "Liso", exact: true });
    const moon = patterns.getByRole("radio", { name: "Lua e estrelas", exact: true });
    await expect(patterns.getByRole("radio")).toHaveCount(3);
    await expect(plain).toBeChecked();
    await plain.focus();
    await page.keyboard.press("ArrowRight");
    await expect(moon).toBeFocused();
    await expect(moon).toBeChecked();
    await waitForSceneDrawn(page);

    const wristModel = modelRequest(page, "wrist_rest.glb");
    await expect(wristColors(page)).toHaveCount(0);
    await wristSwitch(page).click();
    await expect(wristSwitch(page)).toHaveAttribute("aria-checked", "true");
    await wristModel;
    await wristColors(page).getByRole("radio", { name: "Azul", exact: true }).click();
    await expect(wristColors(page).getByRole("radio", { name: "Azul", exact: true })).toBeChecked();
    await expect(page.getByText("O apoio de pulso não aparece.", { exact: false })).toHaveCount(0);
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova: a cena pede o apoio e o tapete, e a lista mostra o apoio.
    const viewer = await context.newPage();
    const models = ["wrist_rest.glb", "deskmat.glb"].map((file) => modelRequest(viewer, file));
    await viewer.goto(page.url());
    await Promise.all(models);
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Apoio de pulso");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openGroup(viewer, "Periféricos");
    await openDetails(viewer);
    await expect(wristSwitch(viewer)).toHaveAttribute("aria-checked", "true");
    await expect(wristColors(viewer).getByRole("radio", { name: "Azul", exact: true })).toBeChecked();
    await expect(patternGroup(viewer).getByRole("radio", { name: "Lua e estrelas", exact: true })).toBeChecked();

    // Desligar tira a cor; Liso volta o tapete de sempre.
    await wristSwitch(viewer).click();
    await expect(wristSwitch(viewer)).toHaveAttribute("aria-checked", "false");
    await expect(wristColors(viewer)).toHaveCount(0);
    await patternGroup(viewer).getByRole("radio", { name: "Liso", exact: true }).click();
    await expect(patternGroup(viewer).getByRole("radio", { name: "Liso", exact: true })).toBeChecked();
    await expect(patternGroup(viewer).getByRole("radio", { name: "Lua e estrelas", exact: true })).not.toBeChecked();
    await viewer.close();
  });

  test("no celular, o desenho e o apoio ficam na folha dos periféricos", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, KEYBOARD);
    await addPiece(page, DESK_MAT);
    await openDetails(page);

    const geometric = patternGroup(page).getByRole("radio", { name: "Geométrico", exact: true });
    await geometric.scrollIntoViewIfNeeded();
    await geometric.tap();
    await expect(geometric).toBeChecked();

    const toggle = wristSwitch(page);
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeVisible();
    const model = modelRequest(page, "wrist_rest.glb");
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await model;
    const colors = wristColors(page);
    await colors.scrollIntoViewIfNeeded();
    await expect(colors).toBeVisible();
    await waitForSceneDrawn(page);
  });
});
