import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  drawerHandle,
  sceneCanvas,
  scenePanel,
  sceneRegion,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

const PANELS_COOKIE = "setupscape_paineis";

function menuButton(page: Page) {
  return page.getByRole("banner").getByRole("button", { name: /^(Esconder|Mostrar) painéis$/ });
}

async function canvasBox(page: Page) {
  const box = await sceneCanvas(page).boundingBox();
  expect(box, "o canvas da cena não está na tela").not.toBeNull();
  return box!;
}

async function panelsCookie(page: Page) {
  return (await page.context().cookies()).find((cookie) => cookie.name === PANELS_COOKIE)?.value;
}

test.describe("painéis do editor no computador", () => {
  test.skip(({ isMobile }) => isMobile, "no celular, os painéis são a gaveta");

  test("o botão e o atalho escondem e mostram os dois painéis sem mudar o canvas", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const before = await canvasBox(page);
    const menu = menuButton(page);
    await expect(menu).toHaveAccessibleName("Esconder painéis");
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(menu).toHaveAttribute("aria-keyshortcuts", "\\");
    await expect(menu).toHaveAttribute("title", "Esconder painéis (\\)");
    const controls = (await menu.getAttribute("aria-controls"))?.split(" ") ?? [];
    expect(controls).toHaveLength(2);
    expect(controls).toContain(await setupPanel(page).getAttribute("id"));
    expect(controls).toContain(await scenePanel(page).getAttribute("id"));

    await menu.click();
    await expect(setupPanel(page)).toBeHidden();
    await expect(scenePanel(page)).toBeHidden();
    await expect(menu).toHaveAccessibleName("Mostrar painéis");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("contentinfo")).toBeInViewport();
    expect(await canvasBox(page)).toEqual(before);

    await page.keyboard.press("\\");
    await expect(setupPanel(page)).toBeVisible();
    await expect(scenePanel(page)).toBeVisible();
    await expect(menu).toHaveAccessibleName("Esconder painéis");
    expect(await canvasBox(page)).toEqual(before);

    // O foco num painel que some volta para o botão de menu.
    await scenePanel(page).getByRole("radio").first().focus();
    await page.keyboard.press("\\");
    await expect(setupPanel(page)).toBeHidden();
    await expect(menu).toBeFocused();
  });

  test("num campo de texto, o \\ é texto, não atalho", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    const title = page.getByRole("dialog", { name: "Salvar e compartilhar" }).getByLabel("Título (opcional)");
    await expect(title).toBeFocused();
    await page.keyboard.press("\\");
    await expect(title).toHaveValue("\\");
    await expect(setupPanel(page)).toBeVisible();
  });

  test("a escolha fica no cookie e o servidor já manda a página com ela", async ({ page }) => {
    await page.goto("/");
    await menuButton(page).click();
    await expect(setupPanel(page)).toBeHidden();
    await expect.poll(() => panelsCookie(page)).toBe("escondidos");

    // O HTML do servidor já sai com os painéis escondidos: nada pisca na carga.
    const html = await (await page.request.get("/")).text();
    expect(html).toMatch(/aria-label="Mostrar painéis"[^>]*aria-expanded="false"/);

    await page.reload();
    await expect(menuButton(page)).toHaveAccessibleName("Mostrar painéis");
    await expect(setupPanel(page)).toBeHidden();

    await menuButton(page).click();
    await expect(setupPanel(page)).toBeVisible();
    await expect.poll(() => panelsCookie(page)).toBe("abertos");
  });

  test("com os painéis escondidos, o marcador os mostra no grupo certo", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    await menuButton(page).click();
    await expect(setupPanel(page)).toBeHidden();

    await sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true }).click();
    await expect(setupPanel(page)).toBeVisible();
    await expect(setupPanel(page).getByRole("region", { name: "Monitor", exact: true })).toBeVisible();
  });
});

test.describe("gaveta do editor no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "a gaveta só existe na tela estreita");

  test("a alça abre e recolhe a gaveta por toque e as abas trocam o painel", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const before = await canvasBox(page);
    const handle = drawerHandle(page);
    const tabs = page.getByRole("tablist", { name: "Painéis" });
    await expect(handle).toHaveAccessibleName("Abrir painel");
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(tabs.getByRole("tab", { name: "Peças" })).toHaveAttribute("aria-selected", "true");
    await expect(setupPanel(page)).toBeHidden();
    await expect(page.getByRole("contentinfo")).toBeInViewport();

    await handle.tap();
    await expect(handle).toHaveAccessibleName("Recolher painel");
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(setupPanel(page)).toBeVisible();
    await expect(scenePanel(page)).toBeHidden();
    await expect(page.getByRole("contentinfo")).toBeInViewport();
    expect(await canvasBox(page)).toEqual(before);

    await tabs.getByRole("tab", { name: "Cena" }).tap();
    await expect(tabs.getByRole("tab", { name: "Cena" })).toHaveAttribute("aria-selected", "true");
    await expect(scenePanel(page)).toBeVisible();
    await expect(setupPanel(page)).toBeHidden();

    await handle.tap();
    await expect(handle).toHaveAccessibleName("Abrir painel");
    await expect(scenePanel(page)).toBeHidden();
    expect(await canvasBox(page)).toEqual(before);

    // O botão de menu do cabeçalho faz o mesmo que a alça.
    const menu = menuButton(page);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.tap();
    await expect(handle).toHaveAccessibleName("Recolher painel");
    await expect(menu).toHaveAttribute("aria-expanded", "true");
  });

  test("tocar num marcador abre a gaveta na aba Peças, no grupo certo", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    // Começa na aba Cena, recolhida: o marcador precisa trazer a de peças.
    await page.getByRole("tab", { name: "Cena" }).tap();
    await drawerHandle(page).tap();
    await expect(drawerHandle(page)).toHaveAccessibleName("Abrir painel");

    await sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true }).tap();
    await expect(drawerHandle(page)).toHaveAccessibleName("Recolher painel");
    await expect(page.getByRole("tab", { name: "Peças" })).toHaveAttribute("aria-selected", "true");
    await expect(setupPanel(page)).toBeVisible();
    await expect(setupPanel(page).getByRole("region", { name: "Monitor", exact: true })).toBeVisible();
    await expect(setupPanel(page).getByRole("status").first()).toHaveText(/Painel mostrando: monitor/i);
  });
});
