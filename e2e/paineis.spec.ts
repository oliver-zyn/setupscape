import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  drawerHandle,
  extraPicker,
  openPanel,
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

/** Vista e luz do cabeçalho (só com os painéis escondidos, no computador). */
function headerSceneGroups(page: Page) {
  return page.getByRole("banner").getByRole("group", { name: /^(Vista|Luz|Qualidade)$/ });
}

/** Sobre o palco só ficam os marcadores: nenhum controle de vista, luz ou qualidade. */
async function expectOnlyMarkersOnStage(page: Page) {
  const scene = sceneRegion(page);
  await expect(scene.getByRole("button", { name: /^Adicionar / }).first()).toBeVisible();
  await expect(scene.getByRole("group")).toHaveCount(0);
  await expect(scene.getByRole("radio")).toHaveCount(0);
  await expect(scene.getByRole("button", { name: /^(Frente|3\/4|Dia|Noite|Qualidade)/ })).toHaveCount(0);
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

  test("V, L e \ só agem com o foco no palco, nos painéis ou no cabeçalho", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const panel = await openPanel(page, "Cena");
    const front = panel
      .getByRole("group", { name: "Vista", exact: true })
      .getByRole("radio", { name: "Frente", exact: true });
    await expect(front).not.toBeChecked();

    // Foco no body (fora do palco, dos painéis e do cabeçalho): a tecla não faz nada.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("v");
    await page.keyboard.press("\\");
    await expect(front).not.toBeChecked();
    await expect(setupPanel(page)).toBeVisible();

    // No palco (clique na cena) a tecla age.
    const box = await canvasBox(page);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.95);
    await page.keyboard.press("v");
    await expect(front).toBeChecked();

    // Num painel também.
    await panel.getByRole("group", { name: "Luz", exact: true }).getByRole("radio").first().focus();
    await page.keyboard.press("v");
    await expect(front).not.toBeChecked();

    // E o botão de menu, no cabeçalho, esconde os painéis.
    await menuButton(page).focus();
    await page.keyboard.press("\\");
    await expect(setupPanel(page)).toBeHidden();
  });

  test("com os painéis escondidos, vista e luz vão ao cabeçalho e o palco fica só com os marcadores", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    await expectOnlyMarkersOnStage(page);
    await expect(headerSceneGroups(page)).toHaveCount(0);
    await expect(page.getByRole("tabpanel", { name: /^(Peças|Cena)$/ })).toHaveCount(0);

    await menuButton(page).click();
    await expect(setupPanel(page)).toBeHidden();
    await expectOnlyMarkersOnStage(page);
    const header = page.getByRole("banner");
    const view = header.getByRole("group", { name: "Vista", exact: true });
    const lighting = header.getByRole("group", { name: "Luz", exact: true });
    // Vista e luz, nessa ordem, antes do tema; a qualidade fica só no painel.
    await expect(headerSceneGroups(page)).toHaveCount(2);
    await expect(view).toHaveAttribute("aria-keyshortcuts", "V");
    await expect(lighting).toHaveAttribute("aria-keyshortcuts", "L");
    const front = view.getByRole("radio", { name: "Frente", exact: true });
    await front.check();
    await expect(front).toBeChecked();
    await lighting.getByRole("radio", { name: "Noite", exact: true }).check();
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), LIGHTING_KEY)).toBe("night");
    // Os atalhos também valem com os painéis escondidos.
    await page.keyboard.press("v");
    await expect(view.getByRole("radio", { name: "3/4 (três quartos)", exact: true })).toBeChecked();
    await page.keyboard.press("v");
    await expect(front).toBeChecked();

    // O foco em vista e luz do cabeçalho, que saem ao mostrar os painéis, vai para o botão de menu.
    await front.focus();
    await page.keyboard.press("\\");
    await expect(scenePanel(page)).toBeVisible();
    await expect(menuButton(page)).toBeFocused();
    await expect(headerSceneGroups(page)).toHaveCount(0);
    // A escolha é a mesma no painel da cena.
    const panel = scenePanel(page);
    await expect(
      panel.getByRole("group", { name: "Vista", exact: true }).getByRole("radio", { name: "Frente", exact: true }),
    ).toBeChecked();
    await expect(
      panel.getByRole("group", { name: "Luz", exact: true }).getByRole("radio", { name: "Noite", exact: true }),
    ).toBeChecked();
  });

  test("esconder os painéis fecha a lista \"Adicionar extra\", que não volta ao mostrar", async ({ page }) => {
    await page.goto("/");
    const row = setupPanel(page).getByRole("button", { name: "Extras", exact: true });
    await row.click();
    const picker = extraPicker(page);
    await expect(picker.getByRole("list", { name: "Tipos de extra" }).getByRole("button").first()).toBeFocused();

    // O foco no seletor que some vai para o botão de menu.
    await picker.getByRole("button", { name: "Fechar", exact: true }).focus();
    await page.keyboard.press("\\");
    await expect(setupPanel(page)).toBeHidden();
    await expect(picker).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();

    await page.keyboard.press("\\");
    await expect(setupPanel(page)).toBeVisible();
    // O grupo continua aberto; a lista, não.
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(setupPanel(page).getByRole("region", { name: "Extras", exact: true })).toBeVisible();
    await expect(picker).toHaveCount(0);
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

  test("com os painéis escondidos, o marcador os mostra no grupo certo; o dos extras, com a lista ao lado", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    await menuButton(page).click();
    await expect(setupPanel(page)).toBeHidden();

    await sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true }).click();
    await expect(setupPanel(page)).toBeVisible();
    const monitor = setupPanel(page).getByRole("region", { name: "Monitor", exact: true });
    await expect(monitor.getByRole("button", { name: "Adicionar monitor", exact: true })).toBeVisible();
    await expect(extraPicker(page)).toHaveCount(0);

    await menuButton(page).click();
    await expect(setupPanel(page)).toBeHidden();
    await sceneRegion(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
    await expect(setupPanel(page).getByRole("region", { name: "Extras", exact: true })).toBeVisible();
    await expect(
      extraPicker(page).getByRole("list", { name: "Tipos de extra" }).getByRole("button").first(),
    ).toBeFocused();
  });
});

test.describe("gaveta do editor no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "a gaveta só existe na tela estreita");

  test("cada aba mostra o tabpanel dela, e a aba Cena traz vista, luz e qualidade com o palco limpo", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const tabs = page.getByRole("tablist", { name: "Painéis" });
    const sceneTab = tabs.getByRole("tab", { name: "Cena" });
    await sceneTab.tap();
    const tabpanel = scenePanel(page).getByRole("tabpanel", { name: "Cena", exact: true });
    await expect(tabpanel).toBeVisible();
    expect(await sceneTab.getAttribute("aria-controls")).toBe(await tabpanel.getAttribute("id"));
    for (const name of ["Vista", "Luz", "Qualidade"]) {
      await expect(tabpanel.getByRole("group", { name, exact: true })).toBeVisible();
    }
    await expect(headerSceneGroups(page)).toHaveCount(0);
    await expectOnlyMarkersOnStage(page);

    const piecesTab = tabs.getByRole("tab", { name: "Peças" });
    await piecesTab.tap();
    const piecesPanel = setupPanel(page).getByRole("tabpanel", { name: "Peças", exact: true });
    await expect(piecesPanel).toBeVisible();
    expect(await piecesTab.getAttribute("aria-controls")).toBe(await piecesPanel.getAttribute("id"));
  });

  test("a aba Cena e a alça fecham a lista \"Adicionar extra\", que não volta sozinha", async ({ page }) => {
    await page.goto("/");
    await openPanel(page, "Peças");
    await setupPanel(page).getByRole("button", { name: "Extras", exact: true }).tap();
    const picker = extraPicker(page);
    const firstType = picker.getByRole("list", { name: "Tipos de extra" }).getByRole("button").first();
    await expect(firstType).toBeFocused();
    const tabs = page.getByRole("tablist", { name: "Painéis" });

    await tabs.getByRole("tab", { name: "Cena" }).tap();
    await expect(scenePanel(page)).toBeVisible();
    await expect(picker).toHaveCount(0);
    await tabs.getByRole("tab", { name: "Peças" }).tap();
    const card = setupPanel(page).getByRole("region", { name: "Extras", exact: true });
    await expect(card).toBeVisible();
    await expect(picker).toHaveCount(0);

    // Recolher a gaveta também fecha.
    await card.getByRole("button", { name: "Adicionar extra", exact: true }).tap();
    await expect(firstType).toBeFocused();
    await drawerHandle(page).tap();
    await expect(drawerHandle(page)).toHaveAccessibleName("Abrir painel");
    await expect(picker).toHaveCount(0);
    await drawerHandle(page).tap();
    await expect(card).toBeVisible();
    await expect(picker).toHaveCount(0);
  });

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

    await handle.tap();
    await expect(handle).toHaveAccessibleName("Recolher painel");
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(setupPanel(page)).toBeVisible();
    await expect(scenePanel(page)).toBeHidden();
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

  test("tocar num marcador abre a gaveta na aba Peças, no grupo certo; o dos extras, na lista", async ({ page }) => {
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

    // A lista dos extras ocupa a gaveta no lugar do painel; fechá-la mostra o grupo.
    await drawerHandle(page).tap();
    await expect(drawerHandle(page)).toHaveAccessibleName("Abrir painel");
    await sceneRegion(page).getByRole("button", { name: "Adicionar extra", exact: true }).tap();
    const picker = extraPicker(page);
    await expect(picker).toBeVisible();
    await picker.getByRole("button", { name: "Fechar", exact: true }).tap();
    await expect(setupPanel(page)).toBeVisible();
    await expect(setupPanel(page).getByRole("region", { name: "Extras", exact: true })).toBeVisible();
    await expect(setupPanel(page).getByRole("status").first()).toHaveText(/Painel mostrando: extras/i);
  });
});
