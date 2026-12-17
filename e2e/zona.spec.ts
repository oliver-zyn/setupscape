import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  QUALITY_KEY,
  closeGroup,
  decorationAdder,
  dockButton,
  gotoEditor,
  groupCard,
  openGroup,
  sceneRegion,
} from "./helpers";

/** A casca do editor: o elemento com a zona (`data-accent`) que envolve o cabeçalho. */
function shell(page: Page): Locator {
  return page.locator("[data-accent]").filter({ has: page.getByRole("banner") });
}

function saveButton(page: Page): Locator {
  return page.getByRole("banner").getByRole("button", { name: /^Salvar/ });
}

/** A cor da zona no tema da página (`--color-zone-<zona>`), como o navegador escreve um fundo. */
async function zoneColor(page: Page, zone: string): Promise<string> {
  const hex = await page.evaluate(
    (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    `--color-zone-${zone}`,
  );
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

function background(locator: Locator): Promise<string> {
  return locator.evaluate((element) => getComputedStyle(element).backgroundColor);
}

/**
 * A zona chega à casca (`data-accent`); o botão principal fica sempre no ciano
 * da marca (a cor da zona Monitor), em qualquer zona (T71: um só primário).
 */
async function expectZone(page: Page, zone: string): Promise<void> {
  await expect(shell(page)).toHaveAttribute("data-accent", zone);
  const brand = await zoneColor(page, "monitor");
  await expect.poll(() => background(saveButton(page)), { message: `botão principal em ${zone}` }).toBe(brand);
}

function transition(locator: Locator): Promise<string> {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return `${style.transitionProperty} ${style.transitionDuration}`;
  });
}

test.describe("luz por zona no editor", () => {
  test("abrir um grupo acende a zona dele na casca, com o primário fixo; a mesa e o quarto acendem o ambiente", async ({
    page,
    isMobile,
  }) => {
    // Na Média, a troca anima (na Baixa ela é direta, testada abaixo).
    await page.addInitScript((key) => window.localStorage.setItem(key, "medium"), QUALITY_KEY);
    await gotoEditor(page);
    await expectZone(page, "neutro");
    await expect.poll(() => transition(shell(page))).toBe("--accent 0.45s");

    // O marcador da cena abre o grupo dele no cartão.
    const marker = sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true });
    await (isMobile ? marker.tap() : marker.click());
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Monitor", exact: true })).toBeVisible();
    await expectZone(page, "monitor");
    const monitor = dockButton(page, "Monitor");
    await expect(monitor).toHaveAttribute("aria-expanded", "true");
    expect(await background(monitor)).not.toBe("rgba(0, 0, 0, 0)");

    // A mesa e o quarto mexem no ambiente.
    await openGroup(page, "Quarto");
    await expectZone(page, "ambiente");
    await expect(monitor).toHaveAttribute("aria-expanded", "false");
    await openGroup(page, "Mesa");
    await expectZone(page, "ambiente");

    // De volta ao monitor, ele acende de novo; fechar o cartão volta ao neutro, com o foco no botão da doca.
    await openGroup(page, "Monitor");
    await expectZone(page, "monitor");
    await groupCard(page).getByRole("button", { name: "Fechar Monitor", exact: true }).focus();
    await closeGroup(page);
    await expectZone(page, "neutro");
    await expect(monitor).toHaveAttribute("aria-expanded", "false");
    await expect(monitor).toBeFocused();
  });

  test("a Decoração vazia abre a lista de pôr e acende a zona dos extras; outro toque na doca fecha", async ({
    page,
    isMobile,
  }) => {
    await gotoEditor(page);
    const card = await openGroup(page, "Decoração");
    await expectZone(page, "extras");
    // O grupo vazio diz o que cabe nele e já mostra "Adicionar decoração", com a contagem.
    await expect(card.getByText(/^Plantas, pôsteres, luminárias/)).toBeVisible();
    const adder = decorationAdder(card);
    await expect(adder).toBeVisible();
    await expect(adder).toContainText("0 de 12");
    await expect(adder.getByRole("button", { name: "Headset", exact: true })).toBeVisible();

    // O mesmo botão da doca fecha o cartão.
    const decor = dockButton(page, "Decoração");
    await (isMobile ? decor.tap() : decor.click());
    await expect(groupCard(page)).toHaveCount(0);
    await expect(decor).toHaveAttribute("aria-expanded", "false");
    await expectZone(page, "neutro");

    // O marcador dos extras na cena abre a mesma Decoração.
    const marker = sceneRegion(page).getByRole("button", { name: "Adicionar decoração", exact: true });
    await (isMobile ? marker.tap() : marker.click());
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Decoração", exact: true })).toBeVisible();
    await expect(decor).toHaveAttribute("aria-expanded", "true");
    await expectZone(page, "extras");
  });

  test("com menos movimento a troca de zona é direta", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((key) => window.localStorage.setItem(key, "medium"), QUALITY_KEY);
    await gotoEditor(page);
    await expect.poll(() => transition(shell(page))).toBe("--accent 0s");
  });

  test("na qualidade Baixa a troca de zona é direta", async ({ page }) => {
    await page.addInitScript((key) => window.localStorage.setItem(key, "low"), QUALITY_KEY);
    await gotoEditor(page);
    await expect(shell(page)).toHaveAttribute("data-movimento", "direto");
    await expect.poll(() => transition(shell(page))).toBe("none 0s");
  });
});
