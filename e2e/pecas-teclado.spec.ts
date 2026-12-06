import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  filledMarkerNames,
  firstResult,
  partPicker,
  sceneRegion,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

const MAX_TABS = 60;

function row(page: Page, label: string): Locator {
  return setupPanel(page).getByRole("list", { name: "Peças" }).getByRole("button", { name: label, exact: true });
}

/** Tab (ou Shift+Tab) até o elemento receber o foco. */
async function tabTo(page: Page, target: Locator, backward = false): Promise<void> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(backward ? "Shift+Tab" : "Tab");
  }
  await expect(target, `não chegou ao elemento em ${MAX_TABS} Tabs`).toBeFocused();
}

/**
 * No seletor aberto (foco no campo): digita, desce com a seta até o primeiro
 * resultado e escolhe com Enter. Num grupo de variantes, Enter abre as opções
 * e a seta desce até a primeira. O seletor fecha.
 */
async function chooseWithKeyboard(page: Page, picker: Locator, query?: string): Promise<void> {
  await expect(picker.getByRole("searchbox")).toBeFocused();
  const first = firstResult(picker);
  if (query) {
    await page.keyboard.type(query);
    await expect(first).toContainText(query, { ignoreCase: true });
  } else {
    await expect(first).toBeVisible();
  }
  await page.keyboard.press("ArrowDown");
  await expect(first).toBeFocused();
  if ((await first.getAttribute("aria-expanded")) === "false") {
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await expect(picker.getByRole("list", { name: /^Opções de / }).getByRole("button").first()).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expect(picker).toBeHidden();
}

test.describe("montar o setup só com o teclado", () => {
  test.skip(({ isMobile }) => isMobile, "o celular monta por toque (zona.spec e paineis.spec)");

  test("linhas, seletor em coluna, setas, Enter e Esc montam PC, monitor, periféricos, cadeira e um extra", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);

    // PC: Tab até a primeira linha; Enter num grupo vazio abre o grupo e o seletor ao lado.
    await tabTo(page, row(page, "PC"));
    await page.keyboard.press("Enter");
    await expect(row(page, "PC")).toHaveAttribute("aria-expanded", "true");
    await chooseWithKeyboard(page, partPicker(page, "Escolher gabinete"), "O11 Air");
    await expect(row(page, "PC")).toBeFocused();
    await expect(row(page, "PC")).toHaveAccessibleDescription(/O11 Air/);

    // As setas passam de uma linha a outra.
    await page.keyboard.press("ArrowDown");
    await expect(row(page, "Monitor")).toBeFocused();
    await page.keyboard.press("Enter");
    const monitorPicker = partPicker(page, "Escolher monitor");
    // Do campo, a seta entra na lista; no primeiro resultado, a seta para cima volta ao campo.
    await expect(firstResult(monitorPicker)).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(firstResult(monitorPicker)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(monitorPicker.getByRole("searchbox")).toBeFocused();
    await chooseWithKeyboard(page, monitorPicker, "27GR75Q");
    await expect(row(page, "Monitor")).toBeFocused();
    await expect(row(page, "Monitor")).toHaveAccessibleDescription(/27GR75Q.*polegadas/);

    // Teclado pela linha; o mouse pelo botão do cartão, no detalhe abaixo da lista.
    await page.keyboard.press("ArrowDown");
    await expect(row(page, "Teclado e mouse")).toBeFocused();
    await page.keyboard.press("Enter");
    await chooseWithKeyboard(page, partPicker(page, "Escolher teclado"), "K70 CORE TKL");
    await expect(row(page, "Teclado e mouse")).toBeFocused();
    const chooseMouse = setupPanel(page)
      .getByRole("region", { name: "Mouse", exact: true })
      .getByRole("button", { name: "Escolher mouse", exact: true });
    await tabTo(page, chooseMouse);
    await page.keyboard.press("Enter");
    await expect(chooseMouse).toHaveAttribute("aria-expanded", "true");
    await chooseWithKeyboard(page, partPicker(page, "Escolher mouse"), "Superlight");
    // O foco volta ao botão que abriu, que agora troca o mouse.
    await expect(
      setupPanel(page).getByRole("region", { name: "Mouse", exact: true }).getByRole("button", { name: "Trocar mouse" }),
    ).toBeFocused();

    // Cadeira: Esc fecha o seletor e devolve o foco à linha; Enter fecha o grupo e abre de novo.
    await tabTo(page, row(page, "Cadeira"), true);
    await page.keyboard.press("Enter");
    const chairPicker = partPicker(page, "Escolher cadeira");
    await expect(chairPicker.getByRole("searchbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(chairPicker).toBeHidden();
    await expect(row(page, "Cadeira")).toBeFocused();
    await expect(row(page, "Cadeira")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Enter");
    await expect(row(page, "Cadeira")).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    // Esc com texto limpa o campo; o seletor continua aberto.
    await page.keyboard.type("xyz");
    await page.keyboard.press("Escape");
    await expect(chairPicker.getByRole("searchbox")).toHaveValue("");
    await chooseWithKeyboard(page, chairPicker, "Embrace");
    await expect(row(page, "Cadeira")).toBeFocused();

    // Um extra: o primeiro da categoria livre.
    await page.keyboard.press("End");
    await expect(row(page, "Extras")).toBeFocused();
    await page.keyboard.press("Enter");
    await chooseWithKeyboard(page, partPicker(page, "Adicionar extra"));
    await expect(row(page, "Extras")).toBeFocused();
    await expect(row(page, "Extras")).toHaveAccessibleDescription(/1 de 12 extras/);

    // A lista e a cena: cinco grupos com peça, quatro marcadores cheios e o de extras citando o dele.
    for (const label of ["PC", "Monitor", "Teclado e mouse", "Cadeira", "Extras"]) {
      await expect(row(page, label)).not.toHaveAccessibleDescription("Nenhuma peça escolhida.");
    }
    await expect.poll(async () => (await filledMarkerNames(page)).length).toBe(4);
    await expect(sceneRegion(page).getByRole("button", { name: /^Adicionar extra \(Extras: / })).toBeVisible();
    await waitForSceneDrawn(page);
  });
});
