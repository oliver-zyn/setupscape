import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addExtra,
  addPiece,
  extraPicker,
  openGroupByMarker,
  openPanel,
  partsList,
  saveSetup,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

/** O cartão "Extras" do painel de peças. */
function extrasCard(page: Page): Locator {
  return setupPanel(page).getByRole("region", { name: "Extras", exact: true });
}

function shelfSwitch(page: Page): Locator {
  return page
    .getByRole("group", { name: "Prateleira", exact: true })
    .getByRole("switch", { name: "Prateleira na parede", exact: true });
}

/** "Onde fica" de um extra da lista do cartão, pelo nome dele. */
function placeOf(page: Page, name: string): Locator {
  return extrasCard(page).getByRole("group", { name: `Onde fica de ${name}`, exact: true });
}

/** Põe o extra pela lista e confere que ele entrou no cartão. */
async function addExtraNamed(page: Page, type: string, name: string, variant?: string): Promise<void> {
  await addExtra(page, type, variant);
  await expect(extrasCard(page).getByRole("button", { name: `Remover ${name}`, exact: true })).toBeVisible();
}

/** Muda o extra `name` de lugar pelo "Onde fica" dele. */
async function moveTo(page: Page, name: string, place: "Mesa" | "Prateleira"): Promise<void> {
  const radio = placeOf(page, name).getByRole("radio", { name: place, exact: true });
  await radio.check();
  await expect(radio).toBeChecked();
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
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");
    await shelfSwitch(page).check();
    await expect(shelfSwitch(page)).toBeChecked();
    await openPanel(page, "Peças");
    await waitForSceneDrawn(page);
    await addPiece(page, { marker: "Adicionar monitor", card: "Monitor" });
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^Adicionar extra/);

    for (const [type, name] of ON_DESK) {
      await addExtraNamed(page, type, name);
    }
    // Na mesa por padrão: vão para a prateleira pelo "Onde fica" de cada um.
    for (const [type, name] of ON_SHELF) {
      await addExtraNamed(page, type, name);
      await expect(placeOf(page, name).getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
      await moveTo(page, name, "Prateleira");
    }
    await addExtraNamed(page, "Planta", "Cacto em vaso coral", "Cacto");
    await moveTo(page, "Cacto em vaso coral", "Prateleira");
    // A planta pendente só fica na prateleira: entra nela sem escolha.
    await addExtraNamed(page, "Planta", "Planta pendente em vaso branco", "Pendente");
    await expect(placeOf(page, "Planta pendente em vaso branco")).toHaveCount(0);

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
    expect(parts).toContain("Cacto em vaso coral");
    expect(parts).toContain("Planta pendente em vaso branco");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Peças");
    await openGroupByMarker(viewer, /^Adicionar extra/);
    await expect(extrasCard(viewer).getByRole("button", { name: /^Remover/ })).toHaveCount(9);
    await expect(extrasCard(viewer).getByRole("status").filter({ hasText: /não aparece/ })).toHaveCount(0);
    await expect(placeOf(viewer, "Relógio retrô coral").getByRole("radio", { name: "Prateleira", exact: true })).toBeChecked();
    await viewer.close();
  });

  test("no celular, a webcam sem monitor é recusada com o motivo e a lista cabe na tela", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Peças");
    await openGroupByMarker(page, /^Adicionar extra/);
    await extrasCard(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
    const picker = extraPicker(page);
    const types = picker.getByRole("list", { name: "Tipos de extra" });
    const box = await types.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 390);
    // As setas passam de um tipo a outro pelo teclado.
    const webcam = types.getByRole("button", { name: /^Webcam\b/ });
    await webcam.focus();
    await page.keyboard.press("ArrowDown");
    await expect(types.getByRole("button", { name: /^Suporte de headset\b/ })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(webcam).toBeFocused();

    await webcam.click();
    await expect(picker.getByRole("alert")).toContainText("Escolha um monitor primeiro.");
    await expect(extrasCard(page).getByRole("button", { name: /^Remover/ })).toHaveCount(0);
  });
});
