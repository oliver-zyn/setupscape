import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  decorationAdder,
  dockButton,
  gotoEditor,
  groupCard,
  optionRadio,
  piece,
  pieceName,
  rowButton,
  waitForSceneDrawn,
  type GroupLabel,
} from "./helpers";

const MAX_TABS = 60;

/** Tab (ou Shift+Tab) até o elemento receber o foco. */
async function tabTo(page: Page, target: Locator, backward = false): Promise<void> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(backward ? "Shift+Tab" : "Tab");
  }
  await expect(target, `não chegou ao elemento em ${MAX_TABS} Tabs`).toBeFocused();
}

function cardButton(page: Page, name: string): Locator {
  return groupCard(page).getByRole("button", { name, exact: true });
}

/** O título do cartão aberto, com o nome do grupo. */
function cardTitle(page: Page, group: GroupLabel): Locator {
  return groupCard(page).getByRole("heading", { level: 2, name: group, exact: true });
}

/** O botão de pôr pelo Tab e Enter: o foco fica no "Remover" da peça que entrou. */
async function addWithKeyboard(page: Page, add: string, remove: string): Promise<void> {
  await tabTo(page, cardButton(page, add));
  await page.keyboard.press("Enter");
  await expect(cardButton(page, remove)).toBeFocused();
}

/** Tab até a opção marcada do campo e a seta para a direita: marca a próxima. */
async function nextOption(scope: Locator, page: Page, label: string, from: string, to: string): Promise<void> {
  await tabTo(page, optionRadio(scope, label, from));
  await page.keyboard.press("ArrowRight");
  const next = optionRadio(scope, label, to);
  await expect(next).toBeFocused();
  await expect(next).toBeChecked();
}

/** "Próximo: <grupo>" pelo Enter: o cartão troca e o foco vai para o título novo. */
async function next(page: Page, group: GroupLabel): Promise<void> {
  await tabTo(page, groupCard(page).getByRole("button", { name: `Próximo: ${group}` }));
  await page.keyboard.press("Enter");
  await expect(cardTitle(page, group)).toBeFocused();
  await expect(dockButton(page, group)).toHaveAttribute("aria-expanded", "true");
}

test.describe("montar o setup só com o teclado", () => {
  test.skip(({ isMobile }) => isMobile, "o celular monta por toque (zona.spec e a casca do editor)");

  test("a doca, \"Adicionar\", rádios, \"Próximo\" e a decoração montam PC, monitor, periféricos, cadeira e uma luminária", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    // PC: Tab até o grupo na doca; Enter abre o cartão, e o Tab chega a ele.
    await tabTo(page, dockButton(page, "PC"));
    await page.keyboard.press("Enter");
    await expect(dockButton(page, "PC")).toHaveAttribute("aria-expanded", "true");
    await expect(dockButton(page, "PC")).toBeFocused();
    await addWithKeyboard(page, "Adicionar PC", "Remover gabinete");
    const pcCase = piece(groupCard(page), "Gabinete");
    await nextOption(pcCase, page, "Tamanho e estilo do gabinete", "Clássico", "Malha");
    await expect(pieceName(pcCase)).toHaveText("Gabinete torre média preto com frente de malha");

    // "Próximo" passa de um grupo ao outro, na ordem da doca.
    await next(page, "Monitor");
    await addWithKeyboard(page, "Adicionar monitor", "Remover monitor");
    const monitor = piece(groupCard(page), "Monitor");
    await nextOption(monitor, page, "Formato do monitor", "Plano", "Curvo");
    await expect(pieceName(monitor)).toHaveText('Monitor curvo de 27" preto');

    // Periféricos: o teclado e o mouse no mesmo cartão.
    await next(page, "Periféricos");
    await addWithKeyboard(page, "Adicionar teclado", "Remover teclado");
    await addWithKeyboard(page, "Adicionar mouse", "Remover mouse");

    // Cadeira: Enter no grupo aberto da doca fecha o cartão, e de novo abre.
    await next(page, "Cadeira");
    await tabTo(page, dockButton(page, "Cadeira"));
    await page.keyboard.press("Enter");
    await expect(dockButton(page, "Cadeira")).toHaveAttribute("aria-expanded", "false");
    await expect(groupCard(page)).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(dockButton(page, "Cadeira")).toHaveAttribute("aria-expanded", "true");
    await addWithKeyboard(page, "Adicionar cadeira", "Remover cadeira");
    await nextOption(piece(groupCard(page), "Cadeira"), page, "Tipo de cadeira", "Gamer", "Ergonômica");

    // Decoração: a luminária entra pela lista e a linha dela abre, com o estilo.
    await next(page, "Quarto");
    await next(page, "Decoração");
    const card = groupCard(page);
    await expect(groupCard(page).getByRole("button", { name: /^Próximo/ })).toHaveCount(0);
    await tabTo(page, decorationAdder(card).getByRole("button", { name: "Luminária", exact: true }));
    await page.keyboard.press("Enter");
    const lamp = rowButton(card, "Luminária");
    await expect(lamp).toHaveAttribute("aria-expanded", "true");
    await expect(decorationAdder(card)).toContainText("1 de 12");
    const styles = card.getByRole("radiogroup", { name: /^Estilo de Luminária/ });
    await tabTo(page, styles.getByRole("radio", { checked: true }));
    await page.keyboard.press("ArrowRight");
    await expect(styles.getByRole("radio", { checked: true })).toBeFocused();

    // Esc com o foco no cartão fecha e devolve o foco ao grupo na doca.
    await page.keyboard.press("Escape");
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Decoração")).toBeFocused();
    await waitForSceneDrawn(page);
  });
});
