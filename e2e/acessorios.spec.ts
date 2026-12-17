import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addDecoration,
  addPiece,
  chooseOption,
  decorationAdder,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  openRow,
  optionRadio,
  partsList,
  rowButton,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

/** "Onde fica" de uma decoração, pelo nome dela (fica em "Mais opções" da linha). */
function placeOf(card: Locator, name: string): Locator {
  return card.getByRole("radiogroup", { name: `Onde fica de ${name}`, exact: true });
}

/** Põe a decoração pela lista e confere que a linha dela entrou, aberta. */
async function addDecorNamed(page: Page, type: string, name: string): Promise<Locator> {
  const card = await addDecoration(page, type);
  await expect(rowButton(card, name)).toHaveAttribute("aria-expanded", "true");
  return card;
}

/** Muda a decoração `name` (com a linha aberta) de lugar pelo "Onde fica" dela. */
async function moveTo(card: Locator, name: string, place: "Mesa" | "Prateleira"): Promise<void> {
  await openMoreOptions(card.getByRole("region", { name: new RegExp(`^${name}`) }));
  await chooseOption(card, `Onde fica de ${name}`, place);
}

/**
 * Troca o tipo de uma planta na linha dela: o nome da planta muda junto
 * ("Cacto em vaso coral"), e o do grupo de rádios também.
 */
async function chooseVariant(card: Locator, from: string, variant: string, to: string): Promise<void> {
  await optionRadio(card, `Tipo de ${from}`, variant).click();
  await expect(optionRadio(card, `Tipo de ${to}`, variant)).toBeChecked();
  await expect(rowButton(card, to)).toBeVisible();
}

const ON_DESK = [
  ["Caixas de som", "Caixas de som de madeira"],
  ["Webcam", "Webcam preta"],
  ["Microfone", "Microfone com braço preto"],
  ["Suporte de headset", "Suporte de headset preto"],
  // O headset vai para o suporte, na mesa.
  ["Headset", "Headset preto"],
] as const;
const ON_SHELF = [
  ["Relógio", "Relógio retrô coral"],
  ["Figura", "Figura de robô branca"],
] as const;

test.describe("acessórios", () => {
  test("caixas de som, webcam, microfone e suporte com headset na mesa; relógio, figura, cacto e planta pendente na prateleira; o link mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(300_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    // A prateleira entra pela mesma lista das decorações.
    const shelfCard = await addDecoration(page, "Prateleira");
    await expect(rowButton(shelfCard, "Prateleira")).toBeVisible();
    await expect(decorationAdder(shelfCard).getByRole("button", { name: "Prateleira", exact: true })).toHaveCount(0);
    await waitForSceneDrawn(page);
    await addPiece(page, { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" });
    await waitForSceneDrawn(page);

    for (const [type, name] of ON_DESK) {
      await addDecorNamed(page, type, name);
    }
    // Na mesa por padrão: vão para a prateleira pelo "Onde fica" de cada um.
    for (const [type, name] of ON_SHELF) {
      const card = await addDecorNamed(page, type, name);
      await openMoreOptions(card.getByRole("region", { name: new RegExp(`^${name}`) }));
      await expect(optionRadio(card, `Onde fica de ${name}`, "Mesa")).toBeChecked();
      await chooseOption(card, `Onde fica de ${name}`, "Prateleira");
    }
    // O cacto é um tipo de planta: a planta entra pequena e vira cacto na linha dela.
    const plants = await addDecorNamed(page, "Planta", "Planta pequena em vaso branco");
    await chooseVariant(plants, "Planta pequena em vaso branco", "Cacto", "Cacto em vaso coral");
    await moveTo(plants, "Cacto em vaso coral", "Prateleira");
    // A planta pendente só fica na prateleira: entra nela sem escolha.
    const hanging = await addDecorNamed(page, "Planta", "Planta pequena em vaso branco");
    await chooseVariant(hanging, "Planta pequena em vaso branco", "Pendente", "Planta pendente em vaso branco");
    await expect(rowButton(hanging, "Planta pendente em vaso branco")).toContainText("Na prateleira");
    await expect(placeOf(hanging, "Planta pendente em vaso branco")).toHaveCount(0);
    await expect(hanging.getByRole("button", { name: /^Mais opções de Planta pendente/ })).toHaveCount(0);

    const card = groupCard(page);
    await expect(decorationAdder(card)).toContainText("9 de 12");
    await expect(card).not.toContainText("Não aparece na cena");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    for (const [, name] of [...ON_DESK, ...ON_SHELF]) {
      expect(parts).toContain(name);
    }
    expect(parts).toContain("Cacto em vaso coral");
    expect(parts).toContain("Planta pendente em vaso branco");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const reopened = await openGroup(viewer, "Decoração");
    await expect(decorationAdder(reopened)).toContainText("9 de 12");
    await expect(reopened).not.toContainText("Não aparece na cena");
    await openRow(reopened, "Relógio retrô coral");
    await openMoreOptions(reopened.getByRole("region", { name: /^Relógio retrô coral/ }));
    await expect(optionRadio(reopened, "Onde fica de Relógio retrô coral", "Prateleira")).toBeChecked();
    await viewer.close();
  });

  test("no celular, a webcam sem monitor é recusada com o motivo e a lista cabe na tela", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const card = await openGroup(page, "Decoração");
    const adder = decorationAdder(card);
    const webcam = adder.getByRole("button", { name: "Webcam", exact: true });
    await webcam.scrollIntoViewIfNeeded();
    for (const type of await adder.getByRole("button").all()) {
      const box = await type.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 390);
    }
    // O Tab passa de um tipo a outro pelo teclado.
    await webcam.focus();
    await page.keyboard.press("Tab");
    await expect(adder.getByRole("button", { name: "Suporte de headset", exact: true })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(webcam).toBeFocused();

    await webcam.click();
    await expect(adder.getByRole("alert")).toContainText("Escolha um monitor primeiro.");
    await expect(adder).toContainText("0 de 12");
  });
});
