import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { extraPicker, filledMarkerNames, optionRadio, pieceCard, sceneRegion, setupPanel, waitForSceneDrawn } from "./helpers";

const MAX_TABS = 60;

function row(page: Page, label: string): Locator {
  return setupPanel(page).getByRole("list", { name: "Peças" }).getByRole("button", { name: label, exact: true });
}

function cardButton(page: Page, card: string, name: string): Locator {
  return pieceCard(page, card).getByRole("button", { name, exact: true });
}

/** Tab (ou Shift+Tab) até o elemento receber o foco. */
async function tabTo(page: Page, target: Locator, backward = false): Promise<void> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(backward ? "Shift+Tab" : "Tab");
  }
  await expect(target, `não chegou ao elemento em ${MAX_TABS} Tabs`).toBeFocused();
}

/** "Adicionar" do cartão pelo Tab e Enter: o foco fica no "Remover", que toma o lugar dele. */
async function addWithKeyboard(page: Page, card: string, name: string): Promise<void> {
  await tabTo(page, cardButton(page, card, `Adicionar ${name}`));
  await page.keyboard.press("Enter");
  await expect(cardButton(page, card, `Remover ${name}`)).toBeFocused();
}

/** Tab até a opção marcada do grupo e a seta para a direita: marca a próxima. */
async function nextOption(page: Page, card: string, legend: string, from: string, to: string): Promise<void> {
  const current = optionRadio(pieceCard(page, card), legend, from);
  await tabTo(page, current);
  await page.keyboard.press("ArrowRight");
  const next = optionRadio(pieceCard(page, card), legend, to);
  await expect(next).toBeFocused();
  await expect(next).toBeChecked();
}

test.describe("montar o setup só com o teclado", () => {
  test.skip(({ isMobile }) => isMobile, "o celular monta por toque (zona.spec e paineis.spec)");

  test("linhas, \"Adicionar\", rádios e a lista dos extras montam PC, monitor, periféricos, cadeira e um extra", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);

    // PC: Tab até a primeira linha; Enter abre o grupo, e o Tab chega ao cartão.
    await tabTo(page, row(page, "PC"));
    await page.keyboard.press("Enter");
    await expect(row(page, "PC")).toHaveAttribute("aria-expanded", "true");
    await expect(row(page, "PC")).toBeFocused();
    await addWithKeyboard(page, "Gabinete", "gabinete");
    await nextOption(page, "Gabinete", "Estilo do gabinete", "Clássico", "Frente de malha");
    await expect(row(page, "PC")).toHaveAccessibleDescription(/Gabinete torre média preto com frente de malha/);

    // As setas passam de uma linha a outra.
    await tabTo(page, row(page, "PC"), true);
    await page.keyboard.press("ArrowDown");
    await expect(row(page, "Monitor")).toBeFocused();
    await page.keyboard.press("Enter");
    await addWithKeyboard(page, "Monitor", "monitor");
    await nextOption(page, "Monitor", "Formato do monitor", "Plano", "Curvo");
    await expect(row(page, "Monitor")).toHaveAccessibleDescription(/Monitor curvo de 27" preto, 27 polegadas/);

    // Teclado e mouse: os dois cartões do mesmo grupo.
    await tabTo(page, row(page, "Teclado e mouse"), true);
    await page.keyboard.press("Enter");
    await addWithKeyboard(page, "Teclado", "teclado");
    await addWithKeyboard(page, "Mouse", "mouse");

    // Cadeira: Enter na linha do grupo aberto fecha, e de novo abre.
    await tabTo(page, row(page, "Cadeira"), true);
    await page.keyboard.press("Enter");
    await expect(row(page, "Cadeira")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Enter");
    await expect(row(page, "Cadeira")).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(row(page, "Cadeira")).toHaveAttribute("aria-expanded", "true");
    await addWithKeyboard(page, "Cadeira", "cadeira");
    await nextOption(page, "Cadeira", "Tipo da cadeira", "Gamer", "Ergonômica");

    // Extras: a linha vazia abre a lista ao lado; Esc a fecha e devolve o foco à linha.
    await tabTo(page, row(page, "Cadeira"), true);
    await page.keyboard.press("End");
    await expect(row(page, "Extras")).toBeFocused();
    await page.keyboard.press("Enter");
    const picker = extraPicker(page);
    const types = picker.getByRole("list", { name: "Tipos de extra" });
    await expect(types.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(row(page, "Extras")).toBeFocused();
    // Enter fecha o grupo; de novo, abre o grupo e a lista.
    await page.keyboard.press("Enter");
    await expect(row(page, "Extras")).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(types.getByRole("button").first()).toBeFocused();
    // A seta desce até a luminária; Enter abre os estilos, a seta entra neles e Enter escolhe.
    await page.keyboard.press("ArrowDown");
    const lamp = types.getByRole("button", { name: /^Luminária\b/ });
    await expect(lamp).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(lamp).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await expect(picker.getByRole("button", { name: /^Articulada, Luminária\b/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker).toBeHidden();
    await expect(row(page, "Extras")).toBeFocused();
    await expect(row(page, "Extras")).toHaveAccessibleDescription(/1 de 12 extras/);

    // A lista e a cena: cinco grupos com peça, quatro marcadores cheios e o de extras citando o dele.
    for (const label of ["PC", "Monitor", "Teclado e mouse", "Cadeira", "Extras"]) {
      await expect(row(page, label)).not.toHaveAccessibleDescription("Nenhuma peça escolhida.");
    }
    await expect.poll(async () => (await filledMarkerNames(page)).length).toBe(4);
    await expect(
      sceneRegion(page).getByRole("button", { name: "Adicionar extra (Extras: Luminária articulada preta)" }),
    ).toBeVisible();
    await waitForSceneDrawn(page);
  });
});
