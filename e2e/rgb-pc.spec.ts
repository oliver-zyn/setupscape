import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  gotoEditor,
  openGroup,
  openMoreOptions,
  optionRadio,
  piece,
  saveSetup,
  switchControl,
  waitForSceneDrawn,
} from "./helpers";

/** Torre média com frente de vidro: as ventoinhas à mostra acendem no RGB. */
const PC_CASE = {
  group: "PC",
  add: "Adicionar PC",
  piece: "Gabinete",
  options: { "Tamanho e estilo do gabinete": "Vidro" },
} as const;

/** "Cor de LED própria", em "Mais opções" do gabinete: desligada, o RGB segue a luz do quarto. */
function ownColor(pcCase: Locator): Locator {
  return switchControl(pcCase, "Cor de LED própria");
}

/** Uma amostra da cor própria do LED ("Rosa", "Padrão"). */
function ledSwatch(pcCase: Locator, name: string): Locator {
  return optionRadio(pcCase, "Cor da luz do PC", name);
}

test.describe("cor do RGB do PC", () => {
  test("o PC novo segue a luz do quarto; a cor própria chega ao link salvo e ao Montar o meu", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    // Sem gabinete, não há o que acender.
    const empty = await openGroup(page, "PC");
    await expect(empty.getByRole("switch")).toHaveCount(0);

    await addPiece(page, PC_CASE);
    const pcCase = piece(empty, "Gabinete");
    await expect(switchControl(pcCase, "Luz colorida")).toHaveAttribute("aria-checked", "true");
    await openMoreOptions(pcCase);
    await expect(ownColor(pcCase)).toHaveAttribute("aria-checked", "false");
    await expect(pcCase.getByRole("radiogroup", { name: "Cor da luz do PC" })).toHaveCount(0);

    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await ownColor(pcCase).focus();
    await page.keyboard.press("Space");
    await expect(ownColor(pcCase)).toHaveAttribute("aria-checked", "true");
    // Sem cor escolhida, o azul padrão do PC.
    await expect(ledSwatch(pcCase, "Padrão")).toBeChecked();

    await ledSwatch(pcCase, "Rosa").click();
    await expect(ledSwatch(pcCase, "Rosa")).toBeChecked();
    await expect(ledSwatch(pcCase, "Padrão")).not.toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const reopened = piece(await openGroup(viewer, "PC"), "Gabinete");
    await openMoreOptions(reopened);
    await expect(ownColor(reopened)).toHaveAttribute("aria-checked", "true");
    await expect(ledSwatch(reopened, "Rosa")).toBeChecked();

    // Desligar a cor própria volta a seguir a luz do quarto; desligar a luz apaga o gabinete.
    await ownColor(reopened).click();
    await expect(ownColor(reopened)).toHaveAttribute("aria-checked", "false");
    await expect(reopened.getByRole("radiogroup", { name: "Cor da luz do PC" })).toHaveCount(0);
    await switchControl(reopened, "Luz colorida").click();
    await expect(switchControl(reopened, "Luz colorida")).toHaveAttribute("aria-checked", "false");
    await waitForSceneDrawn(viewer);
    await viewer.close();
  });

  test("no celular, a cor própria do LED fica no gabinete, na folha", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const pcCase = piece(await openGroup(page, "PC"), "Gabinete");
    await openMoreOptions(pcCase);
    const own = ownColor(pcCase);
    await own.scrollIntoViewIfNeeded();
    await own.tap();
    await expect(own).toHaveAttribute("aria-checked", "true");
    const pink = ledSwatch(pcCase, "Rosa");
    await pink.scrollIntoViewIfNeeded();
    await expect(pink).toBeVisible();
    await pink.tap();
    await expect(pink).toBeChecked();
    await own.scrollIntoViewIfNeeded();
    await own.tap();
    await expect(own).toHaveAttribute("aria-checked", "false");
    await waitForSceneDrawn(page);
  });
});
