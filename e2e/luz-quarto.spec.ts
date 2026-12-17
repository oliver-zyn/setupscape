import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  gotoEditor,
  openGroup,
  openMoreOptions,
  optionRadio,
  saveSetup,
  switchControl,
  waitForSceneDrawn,
} from "./helpers";

/** Uma peça qualquer: o link só é criado com pelo menos uma. */
const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

/** O interruptor "Luz colorida" do grupo Quarto. */
function lightSwitch(card: Locator): Locator {
  return switchControl(card, "Luz colorida");
}

/** As cores da luz do quarto (só com a luz colorida ligada). */
function lightColors(card: Locator): Locator {
  return card.getByRole("radiogroup", { name: "Cor da luz do quarto", exact: true });
}

/** A intensidade, em "Mais opções" do quarto (só com a luz colorida ligada). */
function intensitySlider(card: Locator): Locator {
  return card.getByRole("slider", { name: "Intensidade da luz do quarto", exact: true });
}

test.describe("luz colorida do quarto", () => {
  test("liga no roxo, a intensidade pelo teclado, e o link salvo mantém a escolha", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);

    const card = await openGroup(page, "Quarto");
    await expect(lightSwitch(card)).not.toBeChecked();
    await expect(lightColors(card)).toHaveCount(0);
    await openMoreOptions(card);
    await expect(intensitySlider(card)).toHaveCount(0);

    // Ligada, a luz começa no roxo, a 70%.
    await lightSwitch(card).click();
    await expect(lightSwitch(card)).toBeChecked();
    await expect(lightColors(card).getByRole("radio", { name: "Roxo", exact: true })).toBeChecked();
    const slider = intensitySlider(card);
    await expect(slider).toHaveAttribute("aria-valuetext", "70%");

    // Pelo teclado: duas setas para a direita, de 5 em 5.
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue("80");
    await expect(slider).toHaveAttribute("aria-valuetext", "80%");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova: a cena abre e, em "Montar o meu", o grupo Quarto mostra o roxo a 80%.
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const copy = await openGroup(viewer, "Quarto");
    await expect(lightSwitch(copy)).toBeChecked();
    await expect(optionRadio(copy, "Cor da luz do quarto", "Roxo")).toBeChecked();
    await openMoreOptions(copy);
    await expect(intensitySlider(copy)).toHaveValue("80");
    await viewer.close();
  });

  test("no celular, a luz do quarto fica na folha do grupo Quarto", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const card = await openGroup(page, "Quarto");

    const light = lightSwitch(card);
    await light.scrollIntoViewIfNeeded();
    await light.tap();
    await expect(light).toBeChecked();
    const roxo = lightColors(card).getByRole("radio", { name: "Roxo", exact: true });
    await roxo.scrollIntoViewIfNeeded();
    await expect(roxo).toBeChecked();
    await openMoreOptions(card);
    const slider = intensitySlider(card);
    await slider.scrollIntoViewIfNeeded();
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute("aria-valuetext", "70%");

    await light.scrollIntoViewIfNeeded();
    await light.tap();
    await expect(light).not.toBeChecked();
    await expect(slider).toHaveCount(0);
    await expect(lightColors(card)).toHaveCount(0);
    await waitForSceneDrawn(page);
  });
});
