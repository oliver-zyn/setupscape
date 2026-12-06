import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  openGroupByMarker,
  openPanel,
  partPicker,
  partsList,
  pickProduct,
  saveSetup,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

/** Monitor 27" 16:9 plano do catálogo (`monitor_27_flat`). */
const MONITOR = { marker: "Adicionar monitor", card: "Monitor", chooser: "Escolher monitor", query: "27GN950" };

/** O cartão "Extras" do painel de peças. */
function extrasCard(page: Page): Locator {
  return setupPanel(page).getByRole("region", { name: "Extras", exact: true });
}

function shelfSwitch(page: Page): Locator {
  return page
    .getByRole("group", { name: "Prateleira", exact: true })
    .getByRole("switch", { name: "Prateleira na parede", exact: true });
}

/** Abre "Adicionar extra" pelo cartão, na aba `tab`. */
async function openTab(page: Page, tab: string): Promise<Locator> {
  await extrasCard(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
  const picker = partPicker(page, "Adicionar extra");
  await picker.getByRole("tab", { name: tab, exact: true }).click();
  await expect(picker.getByRole("tabpanel", { name: tab }).getByRole("list").first()).toBeVisible();
  return picker;
}

/** O nome como expressão regular, com os parênteses de "(par)" literais. */
function literal(name: string): RegExp {
  return new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

/**
 * Põe o extra `name` da aba `tab` (na `place` da aba, se a aba tem "Onde fica")
 * e confere que ele entrou na lista do cartão.
 */
async function addExtra(page: Page, tab: string, name: string, place?: "Mesa" | "Prateleira"): Promise<void> {
  const picker = await openTab(page, tab);
  if (place) {
    await picker.getByRole("group", { name: "Onde fica" }).getByRole("radio", { name: place, exact: true }).check();
  }
  await picker.getByRole("searchbox").fill(name);
  const result = picker.getByRole("list").first().getByRole("button", { name: literal(name) }).first();
  await expect(result).toBeVisible();
  const expanded = await result.getAttribute("aria-expanded");
  await result.click();
  if (expanded !== null) {
    await picker.getByRole("list", { name: /^Opções de / }).getByRole("button", { name: literal(name) }).click();
  }
  await expect(picker).toBeHidden();
  await expect(extrasCard(page).getByRole("button", { name: `Remover ${name}`, exact: true })).toBeVisible();
}

const ON_DESK = [
  ["Caixas de som", "Caixas de som de madeira (par)"],
  ["Webcam", "Webcam preta"],
  ["Microfone", "Microfone com braço preto"],
  ["Suporte de headset", "Suporte de headset preto"],
] as const;
const ON_SHELF = [
  ["Relógio", "Relógio retrô coral"],
  ["Figura", "Figura robô lilás"],
] as const;

test.describe("acessórios", () => {
  test("caixas de som, webcam, microfone e suporte com headset na mesa; relógio, figura, cacto e planta pendente na prateleira; o link mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(300_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");
    await shelfSwitch(page).check();
    await expect(shelfSwitch(page)).toBeChecked();
    await openPanel(page, "Peças");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^Adicionar extra/);

    for (const [tab, name] of ON_DESK) {
      await addExtra(page, tab, name);
    }
    // O headset vai para o suporte, na mesa.
    const headsets = await openTab(page, "Headset");
    await headsets.getByRole("group", { name: "Onde fica" }).getByRole("radio", { name: "Mesa", exact: true }).check();
    const firstHeadset = headsets.getByRole("list").first().getByRole("button").first();
    const expanded = await firstHeadset.getAttribute("aria-expanded");
    await firstHeadset.click();
    if (expanded !== null) {
      await headsets.getByRole("list", { name: /^Opções de / }).getByRole("button").first().click();
    }
    await expect(headsets).toBeHidden();
    for (const [tab, name] of ON_SHELF) {
      await addExtra(page, tab, name, "Prateleira");
    }
    // A aba "Planta" mede a planta comum, grande para a prateleira: o cacto entra
    // na mesa (a regra dele aceita) e vai para a prateleira pelo "Onde fica" dele.
    await addExtra(page, "Planta", "Cacto pequeno");
    const cactusPlace = extrasCard(page).getByRole("group", { name: /Onde fica.*Cacto pequeno/ });
    await expect(cactusPlace.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
    await cactusPlace.getByRole("radio", { name: "Prateleira", exact: true }).check();
    await expect(cactusPlace.getByRole("radio", { name: "Prateleira", exact: true })).toBeChecked();
    // A planta pendente só fica na prateleira: entra nela sem escolha.
    await addExtra(page, "Planta", "Planta pendente");

    const card = extrasCard(page);
    await expect(card.getByRole("button", { name: /^Remover/ })).toHaveCount(9);
    await expect(card.getByRole("status").filter({ hasText: /não aparece/ })).toHaveCount(0);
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
    expect(parts).toContain("Cacto pequeno");
    expect(parts).toContain("Planta pendente");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Peças");
    await openGroupByMarker(viewer, /^Adicionar extra/);
    await expect(extrasCard(viewer).getByRole("button", { name: /^Remover/ })).toHaveCount(9);
    await expect(extrasCard(viewer).getByRole("status").filter({ hasText: /não aparece/ })).toHaveCount(0);
    await viewer.close();
  });

  test("no celular, a webcam sem monitor é recusada com o motivo e as abas novas cabem na tela", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Peças");
    await openGroupByMarker(page, /^Adicionar extra/);
    const picker = await openTab(page, "Webcam");
    const tabs = picker.getByRole("tablist", { name: "Categoria" });
    const box = await tabs.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 390);
    // Setas trocam de aba pelo teclado.
    await picker.getByRole("tab", { name: "Webcam", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(picker.getByRole("tab", { name: "Suporte de headset", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(picker.getByRole("tab", { name: "Webcam", exact: true })).toBeFocused();

    await picker.getByRole("searchbox").fill("Webcam preta");
    await picker.getByRole("list").first().getByRole("button", { name: literal("Webcam preta") }).first().click();
    await expect(picker.getByRole("alert")).toContainText("Escolha um monitor primeiro.");
    await expect(extrasCard(page).getByRole("button", { name: /^Remover/ })).toHaveCount(0);
  });
});
