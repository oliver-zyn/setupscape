import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  chooseOption,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  optionRadio,
  piece,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

/** O monitor padrão: plano de 27" (`monitor_27_flat`), que vai para retrato. */
const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

/**
 * Uma imagem da tela de um monitor, pelo nome dele: "monitor" (só um),
 * "monitor principal" ou "segundo monitor" (com dois).
 */
function screenRadio(scope: Locator, monitor: string, name: string): Locator {
  return optionRadio(scope, `Imagem da tela do ${monitor}`, name);
}

/** Com dois monitores, a escolha de qual mostrar no cartão. */
async function showMonitor(card: Locator, which: "Principal" | "Segundo"): Promise<void> {
  await chooseOption(card, "Qual monitor", which);
}

test.describe("papel de parede nas telas", () => {
  test("floresta no principal, galáxia no segundo em retrato, e o link salvo mantém os dois", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);
    const card = groupCard(page);

    // Pelo teclado: o foco no escolhido (Padrão) e a seta passa para Floresta.
    const standard = screenRadio(card, "monitor", "Padrão");
    await expect(standard).toBeChecked();
    await standard.focus();
    await page.keyboard.press("ArrowRight");
    await expect(screenRadio(card, "monitor", "Floresta")).toBeChecked();

    // O segundo monitor começa como cópia do primeiro (com a floresta); vira retrato com a galáxia.
    await card.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const second = piece(card, "Segundo monitor");
    await expect(second).toBeVisible();
    await expect(screenRadio(second, "segundo monitor", "Floresta")).toBeChecked();
    await openMoreOptions(second);
    await chooseOption(second, "Orientação do segundo monitor", "Retrato");
    await chooseOption(second, "Imagem da tela do segundo monitor", "Galáxia");
    await showMonitor(card, "Principal");
    await expect(screenRadio(piece(card, "Monitor principal"), "monitor principal", "Floresta")).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova: "Montar o meu" leva as duas telas para o editor.
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const reopened = await openGroup(viewer, "Monitor");
    await expect(screenRadio(piece(reopened, "Monitor principal"), "monitor principal", "Floresta")).toBeChecked();
    await showMonitor(reopened, "Segundo");
    const reopenedSecond = piece(reopened, "Segundo monitor");
    await expect(screenRadio(reopenedSecond, "segundo monitor", "Galáxia")).toBeChecked();
    await openMoreOptions(reopenedSecond);
    await expect(optionRadio(reopenedSecond, "Orientação do segundo monitor", "Retrato")).toBeChecked();
    await viewer.close();
  });

  test("no celular, a tela fica na folha e volta ao padrão", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);

    const monitor = piece(groupCard(page), "Monitor");
    await expect(screenRadio(monitor, "monitor", "Padrão")).toBeChecked();
    await chooseOption(monitor, "Imagem da tela do monitor", "Jogo");
    await waitForSceneDrawn(page);
    await chooseOption(monitor, "Imagem da tela do monitor", "Padrão");
  });
});
