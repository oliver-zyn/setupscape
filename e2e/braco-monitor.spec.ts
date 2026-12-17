import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  chooseOption,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  optionRadio,
  partsList,
  piece,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

/** O monitor padrão: plano de 27" (`monitor_27_flat`), que vai para retrato. */
const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

/** O próximo pedido do GLB de um modelo do manifesto (o arquivo tem o nome do id). */
function modelRequest(page: Page, id: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${id}.glb`), {
    timeout: 60_000,
  });
}

/**
 * O suporte, em "Mais opções" do monitor à mostra: "monitor" (só um),
 * "monitor principal" ou "segundo monitor". Um suporte vale para todos.
 */
function standRadio(scope: Locator, monitor: string, name: "Pé" | "Braço"): Locator {
  return optionRadio(scope, `Suporte do ${monitor}`, name);
}

test.describe("braço articulado de monitor", () => {
  test("um monitor no braço simples, dois no duplo, e o link salvo mantém o braço", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);
    const card = groupCard(page);
    const monitor = piece(card, "Monitor");
    await openMoreOptions(monitor);

    // Pelo teclado: o foco no escolhido (Pé) e a seta passa para Braço.
    const foot = standRadio(monitor, "monitor", "Pé");
    const arm = standRadio(monitor, "monitor", "Braço");
    await expect(foot).toBeChecked();
    const single = modelRequest(page, "monitor_arm_single");
    await foot.focus();
    await page.keyboard.press("ArrowRight");
    await expect(arm).toBeChecked();
    await single;

    // O segundo monitor herda o braço; em retrato, os dois ficam no duplo.
    const double = modelRequest(page, "monitor_arm_double");
    await card.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const second = piece(card, "Segundo monitor");
    await openMoreOptions(second);
    await chooseOption(second, "Orientação do segundo monitor", "Retrato");
    await double;
    await expect(standRadio(second, "segundo monitor", "Braço")).toBeChecked();
    await expect(second.getByText("Vale para os dois monitores.")).toBeVisible();
    await chooseOption(card, "Qual monitor", "Principal");
    const first = piece(card, "Monitor principal");
    await openMoreOptions(first);
    await expect(standRadio(first, "monitor principal", "Braço")).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede o duplo e a lista mostra o braço.
    const viewer = await context.newPage();
    const viewerDouble = modelRequest(viewer, "monitor_arm_double");
    await viewer.goto(page.url());
    await viewerDouble;
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Braço articulado duplo");
    await viewer.close();

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    const reopened = piece(await openGroup(page, "Monitor"), "Monitor principal");
    await openMoreOptions(reopened);
    await expect(standRadio(reopened, "monitor principal", "Braço")).toBeChecked();
  });

  test("no celular, o suporte fica na folha e o braço chega à cena", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);

    const monitor = piece(groupCard(page), "Monitor");
    await openMoreOptions(monitor);
    await expect(standRadio(monitor, "monitor", "Pé")).toBeChecked();
    const single = modelRequest(page, "monitor_arm_single");
    await chooseOption(monitor, "Suporte do monitor", "Braço");
    await single;
    await waitForSceneDrawn(page);
  });
});
