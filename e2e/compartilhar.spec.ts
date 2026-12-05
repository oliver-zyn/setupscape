import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openSetupDrawer, partsList, pngSize, setupDrawerHandle, waitForSceneDrawn } from "./helpers";

/** Painel "Peças do setup" da página do setup (gaveta no celular). */
function setupPartsPanel(page: Page): Locator {
  return page.getByRole("complementary", { name: "Peças do setup" });
}

/** Linha de peça do painel: a definição focável com o nome curto (a dica traz o nome completo). */
function partRow(panel: Locator, name: RegExp): Locator {
  return panel.getByRole("definition").filter({ hasText: name });
}

test.describe("link compartilhado", () => {
  test("um link da rodada 1 (/s/Vitrine001) continua abrindo com cena e peças", async ({ page }) => {
    const response = await page.goto("/s/Vitrine001");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Setup compartilhado");
    const parts = await partsList(page);
    expect(parts.length).toBeGreaterThan(0);
    await expect(page.getByRole("link", { name: "Montar o meu" })).toHaveAttribute(
      "href",
      "/?base=Vitrine001",
    );
    await waitForSceneDrawn(page);
  });

  test("a vitrine v1 com dois monitores lista o nome curto e a medida, e a dica traz o nome completo", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    await openSetupDrawer(page);
    const panel = setupPartsPanel(page);
    const row = partRow(panel, /^2× LG 27GN950-B UltraGear/);
    await expect(row).toContainText('27"');
    await expect(row).not.toHaveAttribute("title");
    await expect(row).toHaveAccessibleDescription(/LG 27GN950-B UltraGear Gaming Monitor 27" 144Hz 4K/);
    const tip = panel.getByRole("tooltip").filter({ hasText: "Gaming Monitor" });
    await row.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(row).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip.getByRole("list", { name: "Especificações" })).toContainText("3840 × 2160");
  });

  test("\"Copiar link\" copia o endereço do setup e vira \"Link copiado\"", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
    await page.goto("/s/Vitrine002");
    await page.getByRole("button", { name: "Copiar link" }).click();
    await expect(page.getByRole("button", { name: "Link copiado" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/s\/Vitrine002$/);
  });

  test("o menu \"Baixar card\" abre pelo teclado, anda pelas setas e o Esc devolve o foco", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    const trigger = page.getByRole("button", { name: "Baixar card" });
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    const menu = page.getByRole("menu", { name: "Baixar card" });
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("menuitem", { name: /^Story/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: /^Feed/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: /^Story/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  for (const [format, size] of [
    ["Story", { width: 1080, height: 1920 }],
    ["Feed", { width: 1080, height: 1350 }],
  ] as const) {
    test(`"Baixar card" > ${format} baixa um PNG de ${size.width} × ${size.height}`, async ({ page }, testInfo) => {
      await page.goto("/s/Vitrine002");
      await waitForSceneDrawn(page);
      await page.getByRole("button", { name: "Baixar card" }).click();
      const downloading = page.waitForEvent("download");
      await page.getByRole("menu", { name: "Baixar card" }).getByRole("menuitem", { name: new RegExp(`^${format}`) }).click();
      const download = await downloading;
      expect(download.suggestedFilename()).toBe(`setupscape-Vitrine002-${format.toLowerCase()}.png`);
      const file = testInfo.outputPath(download.suggestedFilename());
      await download.saveAs(file);
      expect(await pngSize(file)).toEqual(size);
      await expect(page.getByRole("menu", { name: "Baixar card" })).toBeHidden();
    });
  }

  test("\"Montar o meu\" abre o editor com uma cópia do setup", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL((url) => url.pathname === "/" && url.searchParams.get("base") === "Vitrine002");
    await expect(page.getByText(/Você está editando uma cópia de um setup compartilhado/)).toBeVisible();
  });
});

test.describe("painel \"Peças do setup\"", () => {
  test("no computador, o botão de menu e o \\ escondem e mostram o painel", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, o painel é a gaveta");
    await page.goto("/s/Vitrine002");
    const panel = setupPartsPanel(page);
    const hide = page.getByRole("button", { name: "Esconder painéis" });
    await expect(hide).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(`[id="${await hide.getAttribute("aria-controls")}"]`)).toHaveAccessibleName(
      "Peças do setup",
    );
    await expect(panel).toBeVisible();

    await hide.click();
    await expect(panel).toBeHidden();
    const show = page.getByRole("button", { name: "Mostrar painéis" });
    await expect(show).toHaveAttribute("aria-expanded", "false");
    // As ações e o título continuam à mostra.
    await expect(page.getByRole("link", { name: "Montar o meu" })).toBeVisible();

    await page.keyboard.press("\\");
    await expect(panel).toBeVisible();
    await expect(page.getByRole("button", { name: "Esconder painéis" })).toBeVisible();
  });

  test("a escolha fica no cookie do editor: escondido, a página já abre assim", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, o painel é a gaveta");
    await page.goto("/s/Vitrine002");
    await page.getByRole("button", { name: "Esconder painéis" }).click();
    await expect(setupPartsPanel(page)).toBeHidden();
    await page.reload();
    await expect(page.getByRole("button", { name: "Mostrar painéis" })).toBeVisible();
    await expect(setupPartsPanel(page)).toBeHidden();
    await page.getByRole("button", { name: "Mostrar painéis" }).click();
    await expect(setupPartsPanel(page)).toBeVisible();
  });

  test("no celular, a lista é uma gaveta recolhida: a alça \"Peças\" abre e recolhe, e \"Copiar lista\" fica à mostra", async ({ page, isMobile }) => {
    test.skip(!isMobile, "a gaveta só existe na tela estreita");
    await page.goto("/s/Vitrine002");
    const panel = setupPartsPanel(page);
    const row = partRow(panel, /^2× LG 27GN950-B UltraGear/);
    await expect(row).toBeHidden();
    await expect(panel.getByRole("heading", { name: "Peças do setup", level: 2 })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Copiar lista" })).toBeVisible();
    // O título e as ações continuam no topo do palco.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Baixar card" })).toBeVisible();

    await openSetupDrawer(page);
    await expect(row).toBeVisible();
    await setupDrawerHandle(page).click();
    await expect(setupDrawerHandle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeHidden();
  });
});
