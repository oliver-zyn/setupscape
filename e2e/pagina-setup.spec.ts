import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  openSetupDrawer,
  sceneCanvas,
  sceneRegion,
  setupDrawerHandle,
  waitForSceneDrawn,
} from "./helpers";

const PANELS_COOKIE = "setupscape_paineis";

/** Painel "Peças do setup" (gaveta no celular). */
function setupPartsPanel(page: Page) {
  return page.getByRole("complementary", { name: "Peças do setup" });
}

/** Grupos de rádio de vista, luz e qualidade dentro de um trecho da página. */
function sceneGroup(scope: Locator, name: "Vista" | "Luz" | "Qualidade"): Locator {
  return scope.getByRole("group", { name, exact: true });
}

async function panelsCookie(page: Page) {
  return (await page.context().cookies()).find((cookie) => cookie.name === PANELS_COOKIE)?.value;
}

/** Sobre a cena do /s não fica nada: nenhum botão, grupo ou rádio (o /s não tem marcadores). */
async function expectNothingOverScene(page: Page) {
  await expect(sceneCanvas(page)).toBeAttached({ timeout: 45_000 });
  const scene = sceneRegion(page);
  await expect(scene.getByRole("button")).toHaveCount(0);
  await expect(scene.getByRole("group")).toHaveCount(0);
  await expect(scene.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Qualidade da cena/ })).toHaveCount(0);
}

test.describe("lista de peças da /s", () => {
  test("a linha é focável, sem botão nem seta, e mostra o nome completo no hover e no foco", async ({ page, isMobile }) => {
    await page.goto("/s/Vitrine002");
    await openSetupDrawer(page);
    const panel = setupPartsPanel(page);
    await expect(panel.getByRole("button", { name: /Monitor plano/ })).toHaveCount(0);

    const focusable = panel.locator("dd[tabindex='0']").filter({ hasText: "Monitor plano" });
    const tip = panel.getByRole("tooltip").filter({ hasText: 'Monitor plano de 27" branco' });
    await expect(tip).toBeHidden();

    if (!isMobile) {
      await focusable.hover();
      await expect(tip).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(tip).toBeHidden();
    }

    await focusable.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(focusable).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText("#f1f1f1");
    await expect(focusable).toHaveAccessibleDescription(/Monitor plano de 27" branco/);
  });

  test('"Montar o meu" usa o mesmo primário do editor', async ({ page }) => {
    const bg = (locator: ReturnType<typeof page.locator>) =>
      locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.goto("/s/Vitrine002");
    const onShare = await bg(page.getByRole("link", { name: "Montar o meu" }));
    await page.goto("/");
    const onEditor = await bg(page.getByRole("button", { name: "Salvar e compartilhar" }));
    expect(onShare).toBe(onEditor);
  });
});

test.describe("controles da cena na /s", () => {
  test("nada fica por cima da cena: vista, luz e qualidade estão fora dela", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    await expectNothingOverScene(page);
  });

  test("no computador, vista e luz ficam no cabeçalho com o painel à mostra ou escondido, e a qualidade no painel", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "no celular, os três ficam na gaveta");
    await page.goto("/s/Vitrine002");
    const banner = page.getByRole("banner");
    const panel = setupPartsPanel(page);
    await expect(sceneGroup(banner, "Vista")).toBeVisible();
    await expect(sceneGroup(banner, "Luz")).toBeVisible();
    await expect(sceneGroup(banner, "Qualidade")).toHaveCount(0);
    await expect(sceneGroup(panel, "Qualidade")).toBeVisible();
    // Vista e luz do painel só existem para a gaveta do celular.
    await expect(sceneGroup(panel, "Vista")).toBeHidden();
    await expect(sceneGroup(panel, "Luz")).toBeHidden();
    await expect(sceneGroup(banner, "Vista")).toHaveAttribute("aria-keyshortcuts", "V");
    await expect(sceneGroup(banner, "Luz")).toHaveAttribute("aria-keyshortcuts", "L");

    await page.getByRole("button", { name: "Esconder painéis" }).click();
    await expect(panel).toBeHidden();
    await expect(sceneGroup(banner, "Vista")).toBeVisible();
    await expect(sceneGroup(banner, "Luz")).toBeVisible();
    await expect(sceneGroup(panel, "Qualidade")).toBeHidden();
    await expectNothingOverScene(page);
  });

  test("V, L e \ com o foco fora do palco e dos painéis não fazem nada", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, vista e luz ficam na gaveta");
    await page.goto("/s/Vitrine002");
    const banner = page.getByRole("banner");
    const night = sceneGroup(banner, "Luz").getByRole("radio", { name: "Noite", exact: true });
    const day = sceneGroup(banner, "Luz").getByRole("radio", { name: "Dia", exact: true });
    const before = (await night.isChecked()) ? night : day;
    // Foco no body, fora do palco, dos painéis e do cabeçalho.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("l");
    await page.keyboard.press("\\");
    await expect(before).toBeChecked();
    await expect(page.getByRole("button", { name: "Esconder painéis" })).toBeVisible();

    // O clique no palco só vale com a cena desenhada: antes, enquanto um modelo
    // ainda carrega, o foco do clique pode se perder e o L não chega ao palco.
    await waitForSceneDrawn(page);
    const box = await sceneCanvas(page).boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height * 0.95);
    await page.keyboard.press("l");
    await expect(before).not.toBeChecked();
  });

  test("no computador, o cabeçalho troca vista e luz, e V e L também, com o anúncio", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, vista e luz ficam na gaveta");
    await page.goto("/s/Vitrine002");
    const banner = page.getByRole("banner");
    const front = sceneGroup(banner, "Vista").getByRole("radio", { name: "Frente", exact: true });
    const threeQuarters = sceneGroup(banner, "Vista").getByRole("radio", { name: "3/4 (três quartos)", exact: true });
    const night = sceneGroup(banner, "Luz").getByRole("radio", { name: "Noite", exact: true });
    const day = sceneGroup(banner, "Luz").getByRole("radio", { name: "Dia", exact: true });
    await expect(threeQuarters).toBeChecked();
    await expect(day).toBeChecked();

    await front.check();
    await expect(front).toBeChecked();
    await night.check();
    await expect(night).toBeChecked();
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), LIGHTING_KEY))
      .toBe("night");

    const announcement = page.getByRole("status").filter({ hasText: /^(Vista|Luz): / });
    await page.keyboard.press("v");
    await expect(threeQuarters).toBeChecked();
    await expect(announcement).toHaveText("Vista: três quartos");
    await page.keyboard.press("l");
    await expect(day).toBeChecked();
    await expect(announcement).toHaveText("Luz: Dia");
  });
});

test.describe("gaveta da /s no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "a gaveta só existe na tela estreita");

  test("começa recolhida com a alça \"Peças\", que abre e recolhe; vista, luz e qualidade ficam no fim dela", async ({
    page,
  }) => {
    await page.goto("/s/Vitrine002");
    const panel = setupPartsPanel(page);
    const handle = setupDrawerHandle(page);
    const row = panel.getByRole("definition").filter({ hasText: /^2× Monitor plano de 27" branco/ });
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: "Mostrar painéis" })).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeHidden();
    await expect(panel.getByRole("heading", { name: "Peças do setup", level: 2 })).toBeVisible();
    // No cabeçalho de 390 px não há lugar: vista e luz moram na gaveta.
    await expect(sceneGroup(page.getByRole("banner"), "Vista")).toBeHidden();
    await expect(sceneGroup(page.getByRole("banner"), "Luz")).toBeHidden();

    await openSetupDrawer(page);
    await expect(row).toBeVisible();
    await expect(page.getByRole("button", { name: "Esconder painéis" })).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Vista", "Luz", "Qualidade"] as const) {
      await expect(sceneGroup(panel, name)).toBeVisible();
    }
    const night = sceneGroup(panel, "Luz").getByRole("radio", { name: "Noite", exact: true });
    await night.check();
    await expect(night).toBeChecked();

    // Recolher pelo teclado com o foco lá dentro devolve o foco à alça.
    await night.focus();
    await page.keyboard.press("\\");
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeHidden();
    await expect(handle).toBeFocused();
    await expectNothingOverScene(page);
  });

  test("a preferência do editor não muda a gaveta, e abrir a gaveta não mexe no cookie do editor", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: PANELS_COOKIE, value: "abertos", url: baseURL! }]);
    await page.goto("/s/Vitrine002");
    const handle = setupDrawerHandle(page);
    await expect(handle).toHaveAttribute("aria-expanded", "false");

    await openSetupDrawer(page);
    await page.getByRole("button", { name: "Esconder painéis" }).tap();
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    expect(await panelsCookie(page)).toBe("abertos");

    // Aberta, a gaveta vale só nesta visita: recarregada, a página volta com ela recolhida.
    await openSetupDrawer(page);
    await page.reload();
    await expect(setupDrawerHandle(page)).toHaveAttribute("aria-expanded", "false");
    expect(await panelsCookie(page)).toBe("abertos");
  });
});
