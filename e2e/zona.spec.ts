import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  QUALITY_KEY,
  expectPickerFromScene,
  openPanel,
  partPicker,
  sceneRegion,
  scenePanel,
  setupPanel,
} from "./helpers";

/** A casca do editor: o elemento com a zona (`data-accent`) que envolve o cabeçalho. */
function shell(page: Page): Locator {
  return page.locator("[data-accent]").filter({ has: page.getByRole("banner") });
}

function saveButton(page: Page): Locator {
  return page.getByRole("banner").getByRole("button", { name: "Salvar e compartilhar" });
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
  test("abrir um grupo acende a zona dele na casca, com o primário fixo; o painel da cena acende o ambiente", async ({
    page,
    isMobile,
  }) => {
    // Na Média, a troca anima (na Baixa ela é direta, testada abaixo).
    await page.addInitScript((key) => window.localStorage.setItem(key, "medium"), QUALITY_KEY);
    await page.goto("/");
    await expectZone(page, "neutro");
    await expect.poll(() => transition(shell(page))).toBe("--accent 0.45s");

    const marker = sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true });
    await (isMobile ? marker.tap() : marker.click());
    await expectZone(page, "monitor");
    // O marcador abre também o seletor do monitor, que no celular cobre o painel na gaveta: Esc o fecha.
    await expectPickerFromScene(page);
    await page.keyboard.press("Escape");
    await expectZone(page, "monitor");
    // No celular, com o grupo aberto, a lista fica escondida: a linha é achada mesmo assim.
    const row = setupPanel(page).getByRole("button", { name: "Monitor", exact: true, includeHidden: true });
    await expect(row).toHaveAttribute("aria-expanded", "true");
    expect(await background(row)).not.toBe("rgba(0, 0, 0, 0)");

    // Mexer no painel da cena (aba Cena no celular, foco no painel no computador): ambiente.
    if (isMobile) {
      await page.getByRole("tab", { name: "Cena", exact: true }).tap();
    } else {
      await scenePanel(page).getByRole("radio").first().focus();
    }
    await expectZone(page, "ambiente");

    // De volta às peças, o grupo aberto acende de novo; fechar o grupo volta ao neutro.
    const close = setupPanel(page).getByRole("button", { name: "Fechar grupo" });
    if (isMobile) {
      await page.getByRole("tab", { name: "Peças", exact: true }).tap();
    } else {
      await close.focus();
    }
    await expectZone(page, "monitor");
    await (isMobile ? close.tap() : close.click());
    await expectZone(page, "neutro");
    await expect(row).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeFocused();
  });

  test("a linha de um grupo vazio abre o grupo e o seletor e acende a zona", async ({ page, isMobile }) => {
    await page.goto("/");
    const panel = await openPanel(page, "Peças");
    // No celular, com o seletor aberto, o painel inteiro dá lugar a ele: a linha é achada mesmo assim.
    const row = page
      .getByRole("complementary", { name: "Painel do setup", includeHidden: true })
      .getByRole("button", { name: "Cadeira", exact: true, includeHidden: true });
    await expect(row).toHaveAccessibleDescription("Nenhuma peça escolhida.");
    await (isMobile ? row.tap() : row.click());
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expectZone(page, "cadeira");
    // O grupo vazio já abre o seletor da cadeira, com o foco na busca.
    const picker = partPicker(page, "Escolher cadeira");
    await expect(picker.getByRole("searchbox")).toBeFocused();

    if (isMobile) {
      // No celular o seletor ocupa a gaveta; "Fechar" volta ao grupo e ao botão que escolhe.
      await expect(panel).toBeHidden();
      await picker.getByRole("button", { name: "Fechar", exact: true }).tap();
      await expect(picker).toBeHidden();
      const card = panel.getByRole("region", { name: "Cadeira", exact: true });
      await expect(card).toBeVisible();
      await expect(card.getByRole("button", { name: "Escolher cadeira" })).toBeFocused();
      // A gaveta é baixa: com um grupo aberto, só ele; "Fechar grupo" volta à lista.
      await expect(row).toBeHidden();
      await panel.getByRole("button", { name: "Fechar grupo" }).tap();
    } else {
      // No computador o seletor é uma coluna ao lado: o detalhe continua à mostra.
      await expect(panel.getByRole("region", { name: "Cadeira", exact: true })).toBeVisible();
      // A linha aberta fecha o grupo, e o seletor fecha junto.
      await row.click();
      await expect(picker).toBeHidden();
    }
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute("aria-expanded", "false");
    await expectZone(page, "neutro");
  });

  test("com menos movimento a troca de zona é direta", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((key) => window.localStorage.setItem(key, "medium"), QUALITY_KEY);
    await page.goto("/");
    await expect.poll(() => transition(shell(page))).toBe("--accent 0s");
  });

  test("na qualidade Baixa a troca de zona é direta", async ({ page }) => {
    await page.addInitScript((key) => window.localStorage.setItem(key, "low"), QUALITY_KEY);
    await page.goto("/");
    await expect(shell(page)).toHaveAttribute("data-movimento", "direto");
    await expect.poll(() => transition(shell(page))).toBe("none 0s");
  });
});
