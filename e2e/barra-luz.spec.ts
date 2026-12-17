import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  partsList,
  piece,
  saveSetup,
  switchControl,
  waitForSceneDrawn,
} from "./helpers";

/** O monitor padrão: plano de 27" (`monitor_27_flat`). */
const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

function monitor(page: Page): Locator {
  return piece(groupCard(page), "Monitor");
}

/** "Barra de luz", em "Mais opções" do monitor principal. */
function barSwitch(page: Page): Locator {
  return switchControl(groupCard(page), "Barra de luz");
}

/** "Cor própria da barra": desligada, a barra segue a luz do quarto. */
function ownColorSwitch(page: Page): Locator {
  return switchControl(groupCard(page), "Cor própria da barra");
}

function barColorGroup(page: Page): Locator {
  return groupCard(page).getByRole("radiogroup", { name: "Cor da luz da barra de luz", exact: true });
}

/** O próximo pedido do GLB da barra. */
function barModelRequest(page: Page): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/monitor_light_bar.glb"), {
    timeout: 60_000,
  });
}

test.describe("barra de luz do monitor", () => {
  test("liga com uma cor, o link salvo mantém a barra e tirar o monitor a tira", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await openGroup(page, "Monitor");
    await expect(barSwitch(page)).toHaveCount(0);
    await addPiece(page, MONITOR);
    await openMoreOptions(monitor(page));

    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await expect(barSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect(ownColorSwitch(page)).toHaveCount(0);
    const model = barModelRequest(page);
    await barSwitch(page).focus();
    await page.keyboard.press("Space");
    await expect(barSwitch(page)).toHaveAttribute("aria-checked", "true");
    await model;

    // Ligada, a barra segue a luz do quarto; a cor própria começa na padrão (branca quente).
    await expect(ownColorSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect(barColorGroup(page)).toHaveCount(0);
    await ownColorSwitch(page).click();
    await expect(ownColorSwitch(page)).toHaveAttribute("aria-checked", "true");
    const colors = barColorGroup(page);
    await expect(colors.getByRole("radio", { name: "Padrão", exact: true })).toBeChecked();
    await colors.getByRole("radio", { name: "Rosa", exact: true }).click();
    await expect(colors.getByRole("radio", { name: "Rosa", exact: true })).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede a barra e a lista mostra a peça.
    const viewer = await context.newPage();
    const viewerModel = barModelRequest(viewer);
    await viewer.goto(page.url());
    await viewerModel;
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Barra de luz para monitor");
    await viewer.close();

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    await openGroup(page, "Monitor");
    await openMoreOptions(monitor(page));
    await expect(barSwitch(page)).toHaveAttribute("aria-checked", "true");
    await expect(ownColorSwitch(page)).toHaveAttribute("aria-checked", "true");
    await expect(barColorGroup(page).getByRole("radio", { name: "Rosa", exact: true })).toBeChecked();

    // Sem monitor, a barra sai junto: o interruptor some e, com outro monitor, volta desligado.
    await monitor(page).getByRole("button", { name: "Remover monitor", exact: true }).click();
    await expect(barSwitch(page)).toHaveCount(0);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);
    await openMoreOptions(monitor(page));
    await expect(barSwitch(page)).toHaveAttribute("aria-checked", "false");
  });

  test("no celular, a barra fica na folha do monitor e segue a luz do quarto", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);
    await openMoreOptions(monitor(page));

    const toggle = barSwitch(page);
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeVisible();
    const model = barModelRequest(page);
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await model;
    const own = ownColorSwitch(page);
    await own.scrollIntoViewIfNeeded();
    await expect(own).toHaveAttribute("aria-checked", "false");
    await own.tap();
    const pink = barColorGroup(page).getByRole("radio", { name: "Rosa", exact: true });
    await pink.scrollIntoViewIfNeeded();
    await pink.tap();
    await expect(pink).toBeChecked();
    await waitForSceneDrawn(page);
  });
});
