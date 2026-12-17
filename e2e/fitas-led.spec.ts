import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  gotoEditor,
  openGroup,
  openMoreOptions,
  optionRadio,
  partsList,
  saveSetup,
  switchControl,
  waitForSceneDrawn,
} from "./helpers";

const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

/** Abre o grupo Quarto e o "Mais opções" dele, onde ficam as fitas. */
async function openStrips(page: Page): Promise<Locator> {
  const card = await openGroup(page, "Quarto");
  await openMoreOptions(card);
  return card;
}

/** Um chip das fitas de LED: aceso, `aria-pressed="true"`. */
function stripChip(card: Locator, name: "Sob a mesa" | "Atrás do monitor"): Locator {
  return card.getByRole("group", { name: "Fitas de LED", exact: true }).getByRole("button", { name, exact: true });
}

/** "Cor própria das fitas": desligado, elas seguem a luz do quarto. */
function ownColorSwitch(card: Locator): Locator {
  return switchControl(card, "Cor própria das fitas");
}

/** O próximo pedido do GLB da fita. */
function stripModelRequest(page: Page): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/led_strip.glb"), {
    timeout: 60_000,
  });
}

test.describe("fitas de LED", () => {
  test("sob a mesa e atrás do monitor, com cor própria, e o link salvo mantém as fitas", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    let card = await openStrips(page);

    // Sem monitor, a fita de trás dele fica bloqueada, com o motivo em texto: clicar não liga.
    const behind = stripChip(card, "Atrás do monitor");
    await expect(behind).toHaveAttribute("aria-disabled", "true");
    await expect(behind).toHaveAccessibleDescription(
      "Sem monitor na cena: escolha um monitor para acender a fita atrás dele.",
    );
    await expect(card.getByText("Sem monitor na cena: escolha um monitor para acender a fita atrás dele.")).toBeVisible();
    // Bloqueado continua focável; a barra de espaço não muda nada.
    await behind.focus();
    await expect(behind).toBeFocused();
    await page.keyboard.press("Space");
    await expect(behind).toHaveAttribute("aria-pressed", "false");
    await expect(ownColorSwitch(card)).toHaveCount(0);

    await addPiece(page, MONITOR);
    card = await openStrips(page);
    await expect(stripChip(card, "Atrás do monitor")).not.toHaveAttribute("aria-disabled", "true");
    await expect(ownColorSwitch(card)).toHaveCount(0);

    const model = stripModelRequest(page);
    await stripChip(card, "Sob a mesa").click();
    await expect(stripChip(card, "Sob a mesa")).toHaveAttribute("aria-pressed", "true");
    await model;
    // Pelo teclado: o foco no chip e a barra de espaço.
    await stripChip(card, "Atrás do monitor").focus();
    await page.keyboard.press("Space");
    await expect(stripChip(card, "Atrás do monitor")).toHaveAttribute("aria-pressed", "true");

    // Acesas, as fitas seguem a luz do quarto até ganharem uma cor própria.
    await expect(ownColorSwitch(card)).not.toBeChecked();
    await ownColorSwitch(card).click();
    await expect(ownColorSwitch(card)).toBeChecked();
    const rosa = optionRadio(card, "Cor da luz das fitas de LED", "Rosa");
    await rosa.click();
    await expect(rosa).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede a fita e a lista mostra a peça.
    const viewer = await context.newPage();
    const viewerModel = stripModelRequest(viewer);
    await viewer.goto(page.url());
    await viewerModel;
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Fita de LED");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const copy = await openStrips(viewer);
    await expect(stripChip(copy, "Sob a mesa")).toHaveAttribute("aria-pressed", "true");
    await expect(stripChip(copy, "Atrás do monitor")).toHaveAttribute("aria-pressed", "true");
    await expect(ownColorSwitch(copy)).toBeChecked();
    await expect(optionRadio(copy, "Cor da luz das fitas de LED", "Rosa")).toBeChecked();
    await viewer.close();
  });

  test("no celular, as fitas ficam na folha do grupo Quarto", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const card = await openStrips(page);

    const desk = stripChip(card, "Sob a mesa");
    await desk.scrollIntoViewIfNeeded();
    await expect(desk).toBeVisible();
    const model = stripModelRequest(page);
    await desk.tap();
    await expect(desk).toHaveAttribute("aria-pressed", "true");
    await model;
    const own = ownColorSwitch(card);
    await own.scrollIntoViewIfNeeded();
    await expect(own).toBeVisible();
    await expect(own).not.toBeChecked();

    await desk.scrollIntoViewIfNeeded();
    await desk.tap();
    await expect(desk).toHaveAttribute("aria-pressed", "false");
    await expect(own).toHaveCount(0);
    await waitForSceneDrawn(page);
  });
});
