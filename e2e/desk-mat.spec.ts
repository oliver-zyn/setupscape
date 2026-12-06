import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openGroupByMarker, partsList, pickProduct, saveSetup, setupPanel, waitForSceneDrawn } from "./helpers";

const KEYBOARD = {
  marker: "Adicionar teclado e mouse",
  card: "Teclado",
  chooser: "Escolher teclado",
  query: "Dark Mount",
};

const DESK_MAT = { card: "Mousepad ou desk mat", chooser: "Escolher mousepad ou desk mat", query: "Desk mat" };

function card(page: Page, name: string): Locator {
  return setupPanel(page).getByRole("region", { name, exact: true });
}

/** Os rádios "Desenho" do cartão do tapete (o nome para o leitor de tela é "Desenho do tapete"). */
function patternGroup(page: Page): Locator {
  return card(page, DESK_MAT.card).getByRole("group", { name: "Desenho do tapete", exact: true });
}

function wristSwitch(page: Page): Locator {
  return card(page, KEYBOARD.card).getByRole("switch", { name: "Apoio de pulso", exact: true });
}

function wristColors(page: Page): Locator {
  return card(page, KEYBOARD.card).getByRole("group", { name: "Cor do apoio de pulso", exact: true });
}

/** O próximo pedido de um GLB. */
function modelRequest(page: Page, file: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${file}`), { timeout: 60_000 });
}

test.describe("desk mat temático e apoio de pulso", () => {
  test("lua e estrelas no desk mat e apoio de pulso azul; o link mantém os dois", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, KEYBOARD);
    await pickProduct(page, DESK_MAT);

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
    await wristSwitch(page).check();
    await expect(wristSwitch(page)).toBeChecked();
    await wristModel;
    await wristColors(page).getByRole("button", { name: "Azul", exact: true }).click();
    await expect(wristColors(page).getByRole("button", { name: "Azul", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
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
    await openGroupByMarker(viewer, /^Teclado e mouse: /);
    await expect(wristSwitch(viewer)).toBeChecked();
    await expect(wristColors(viewer).getByRole("button", { name: "Azul", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(patternGroup(viewer).getByRole("radio", { name: "Lua e estrelas", exact: true })).toBeChecked();

    // Desligar tira a cor; Liso volta o tapete de sempre.
    await wristSwitch(viewer).uncheck();
    await expect(wristColors(viewer)).toHaveCount(0);
    await patternGroup(viewer).getByRole("radio", { name: "Liso", exact: true }).check();
    await expect(patternGroup(viewer).getByRole("radio", { name: "Lua e estrelas", exact: true })).not.toBeChecked();
    await viewer.close();
  });

  test("no celular, o desenho e o apoio ficam na gaveta do teclado e mouse", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, KEYBOARD);
    await pickProduct(page, DESK_MAT);

    const geometric = patternGroup(page).getByRole("radio", { name: "Geométrico", exact: true });
    await geometric.scrollIntoViewIfNeeded();
    await geometric.tap();
    await expect(geometric).toBeChecked();

    const toggle = wristSwitch(page);
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeVisible();
    const model = modelRequest(page, "wrist_rest.glb");
    await toggle.tap();
    await expect(toggle).toBeChecked();
    await model;
    const colors = wristColors(page);
    await colors.scrollIntoViewIfNeeded();
    await expect(colors).toBeVisible();
    await waitForSceneDrawn(page);
  });
});
