import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  lightingButton,
  openGroup,
  partsList,
  piece,
  presetGallery,
  saveSetup,
  sceneRegion,
  waitForSceneDrawn,
} from "./helpers";

function galleryButton(page: Page): Locator {
  return page.getByRole("banner").getByRole("button", { name: "Setups prontos", exact: true });
}

/** O cartão de um setup pronto na galeria, pelo nome (o nome dito segue com a descrição). */
function presetTile(page: Page, name: string): Locator {
  return presetGallery(page).getByRole("button", { name: new RegExp(`^${name}\\b`) });
}

/** O aviso embaixo, depois de trocar a cena inteira, com "Desfazer". */
function undoNotice(page: Page, text: string): Locator {
  return page.getByRole("status").filter({ hasText: text });
}

/** Cada grupo de peças ganhou o que o setup pronto traz: nenhum cartão sobrou vazio. */
async function expectGroupsFilled(page: Page): Promise<void> {
  let card = await openGroup(page, "PC");
  await expect(piece(card, "Gabinete")).toBeVisible();
  card = await openGroup(page, "Monitor");
  await expect(card.getByRole("button", { name: "Adicionar monitor", exact: true })).toHaveCount(0);
  card = await openGroup(page, "Periféricos");
  await expect(piece(card, "Teclado")).toBeVisible();
  await expect(piece(card, "Mouse")).toBeVisible();
  card = await openGroup(page, "Cadeira");
  await expect(piece(card, "Cadeira")).toBeVisible();
  card = await openGroup(page, "Decoração");
  await expect(card.getByRole("heading", { level: 3 }).getByRole("button").first()).toBeVisible();
}

test.describe("setups prontos", () => {
  test.beforeEach(async ({ page }) => {
    // Começa de dia: o setup pronto é quem põe a noite.
    await page.addInitScript((key) => window.localStorage.setItem(key, "day"), LIGHTING_KEY);
  });

  test("a galeria abre na primeira visita e pelo cabeçalho; o Roxo sonhador monta o setup, põe a noite e o link salvo abre igual", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");

    // Primeira visita, sem setup em edição: a galeria abre sozinha, com o quarto vazio e os nove setups.
    const gallery = presetGallery(page);
    await expect(gallery).toBeVisible();
    await expect(gallery).toHaveAccessibleName("Comece por um setup pronto");
    await expect(gallery.getByRole("button", { name: /^Montar do zero/ })).toBeVisible();
    await expect(gallery.getByRole("listitem")).toHaveCount(10);
    await page.keyboard.press("Escape");
    await expect(gallery).toBeHidden();
    await waitForSceneDrawn(page);

    // Teclado: o botão do cabeçalho abre de novo; o Esc fecha e devolve o foco a ele.
    await galleryButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(gallery).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gallery).toBeHidden();
    await expect(galleryButton(page)).toBeFocused();

    await galleryButton(page).click();
    await presetTile(page, "Roxo sonhador").click();
    await expect(gallery).toBeHidden();
    await expect(undoNotice(page, "Roxo sonhador aplicado.")).toHaveCount(1);
    await expect(undoNotice(page, "Roxo sonhador aplicado.").getByRole("button", { name: "Desfazer" })).toBeVisible();
    await expect(lightingButton(page, "Noite")).toHaveAttribute("aria-pressed", "true");
    await expectGroupsFilled(page);
    await waitForSceneDrawn(page);

    // Com a cena montada, a galeria tem o outro título.
    await galleryButton(page).click();
    await expect(gallery).toHaveAccessibleName("Setups prontos");
    await page.keyboard.press("Escape");
    await expect(gallery).toBeHidden();

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    for (const name of ["Planta pendente", "Projetor de estrelas branco", "Barra de luz para monitor", "Painel hexagonal de LED"]) {
      expect(parts).toContain(name);
    }
    await viewer.close();
  });

  test("no celular, a galeria cabe em 390 px, o Neon entra e o Desfazer volta ao quarto vazio", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular");
    test.setTimeout(180_000);
    await page.goto("/");
    const gallery = presetGallery(page);
    await expect(gallery).toBeVisible();
    const box = await gallery.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);

    const neon = presetTile(page, "Neon");
    await neon.scrollIntoViewIfNeeded();
    await neon.tap();
    await expect(gallery).toBeHidden();
    const notice = undoNotice(page, "Neon aplicado.");
    await expect(notice).toHaveCount(1);
    await expect(lightingButton(page, "Noite")).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(page);

    // "Desfazer" devolve a cena de antes: o quarto vazio, de dia, com todos os marcadores.
    await notice.getByRole("button", { name: "Desfazer" }).tap();
    await expect(notice).toHaveCount(0);
    await expect(lightingButton(page, "Dia")).toHaveAttribute("aria-pressed", "true");
    await expect(sceneRegion(page).getByRole("button", { name: "Adicionar PC", exact: true })).toBeVisible();
  });
});
