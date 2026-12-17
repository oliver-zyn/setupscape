import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  type GroupLabel,
  cameraBar,
  cameraViewButton,
  closeGroup,
  dockButton,
  enterViewMode,
  exitViewMode,
  gotoEditor,
  groupCard,
  groupDock,
  lightingButton,
  openGroup,
  presetGallery,
  saveSetup,
  sceneCanvas,
  sceneRegion,
  waitForSceneDrawn,
} from "./helpers";

/** Os grupos na ordem da doca, que é a do "Próximo". */
const GROUPS: readonly GroupLabel[] = ["Mesa", "PC", "Monitor", "Periféricos", "Cadeira", "Quarto", "Decoração"];

/** Um controle do conteúdo de cada grupo com a cena vazia. */
const FIRST_CONTROL: Readonly<Record<GroupLabel, string>> = {
  Mesa: "Mais cores",
  PC: "Adicionar PC",
  Monitor: "Adicionar monitor",
  Periféricos: "Adicionar teclado",
  Cadeira: "Adicionar cadeira",
  Quarto: "Mais cores",
  Decoração: "Planta",
};

function viewButton(page: Page): Locator {
  return page.getByRole("button", { name: "Visualizar", exact: true });
}

function editButton(page: Page): Locator {
  return page.getByRole("button", { name: "Editar", exact: true });
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found, "o elemento não está na tela").not.toBeNull();
  return found!;
}

/**
 * O editor já hidratado e sem a galeria por cima: a doca só abre um grupo
 * depois da hidratação, e a galeria, se abrisse, cobriria a doca.
 */
async function expectNoGalleryAfterHydration(page: Page) {
  await openGroup(page, "Mesa");
  await expect(presetGallery(page)).toHaveCount(0);
  await closeGroup(page);
}

/** No modo de visualização, só o "Editar" fica: nada da interface, nem os marcadores. */
async function expectOnlyEditButton(page: Page) {
  await expect(editButton(page)).toBeVisible();
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(groupDock(page)).toBeHidden();
  await expect(cameraBar(page)).toBeHidden();
  await expect(groupCard(page)).toHaveCount(0);
  await expect(sceneRegion(page).getByRole("button")).toHaveCount(0);
}

async function expectEditing(page: Page) {
  await expect(editButton(page)).toHaveCount(0);
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(groupDock(page)).toBeVisible();
  await expect(cameraBar(page)).toBeVisible();
}

test.describe("galeria de setups prontos", () => {
  test("na primeira visita ela abre sozinha, e \"Montar do zero\" fecha e abre a Mesa com a cena vazia", async ({
    page,
  }) => {
    await page.goto("/");
    const gallery = page.getByRole("dialog", { name: "Comece por um setup pronto" });
    await expect(gallery).toBeVisible({ timeout: 30_000 });
    const tiles = gallery.getByRole("list").getByRole("button");
    await expect(tiles.first()).toHaveAccessibleName(/^Montar do zero/);
    expect(await tiles.count()).toBeGreaterThan(2);
    await expect(gallery.getByRole("button", { name: /^Roxo sonhador/ })).toBeVisible();

    await gallery.getByRole("button", { name: /^Montar do zero/ }).click();
    await expect(gallery).toBeHidden();
    await expect(dockButton(page, "Mesa")).toHaveAttribute("aria-expanded", "true");
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Mesa", exact: true })).toBeVisible();
    // A cena continua vazia: os marcadores de "Adicionar" à mostra, nenhum de peça.
    await expect(sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true })).toBeAttached();
  });

  test("com um setup copiado ela não abre, e \"Setups prontos\" a reabre com esse nome", async ({ page }) => {
    await page.goto("/?base=Vitrine002");
    await expectNoGalleryAfterHydration(page);

    await page.getByRole("button", { name: "Setups prontos", exact: true }).click();
    const gallery = presetGallery(page);
    await expect(gallery).toBeVisible();
    await expect(gallery).toHaveAccessibleName("Setups prontos");
    await page.keyboard.press("Escape");
    await expect(gallery).toBeHidden();
  });

  test("depois de salvar um setup neste navegador, o editor abre sem a galeria", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/?base=Vitrine002");
    await waitForSceneDrawn(page);
    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]{10}$/, { timeout: 60_000 });

    await page.goto("/");
    await expectNoGalleryAfterHydration(page);
    // Com a cena vazia, o título volta a ser o do começo.
    await page.getByRole("button", { name: "Setups prontos", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Comece por um setup pronto" })).toBeVisible();
  });
});

test.describe("doca e cartão do grupo", () => {
  test("a doca traz os grupos em ordem; um toque abre o cartão, outro toque ou o ✕ fecham", async ({
    page,
    isMobile,
  }) => {
    await gotoEditor(page);
    await expect(groupDock(page).getByRole("button")).toHaveText([...GROUPS]);
    for (const group of GROUPS) await expect(dockButton(page, group)).toHaveAttribute("aria-expanded", "false");
    await expect(groupCard(page)).toHaveCount(0);

    const pc = dockButton(page, "PC");
    await pc.click();
    await expect(pc).toHaveAttribute("aria-expanded", "true");
    const card = groupCard(page);
    await expect(card.getByRole("heading", { level: 2, name: "PC", exact: true })).toBeVisible();
    await expect(pc).toHaveAttribute("aria-controls", (await card.getAttribute("id"))!);

    // Outro toque no mesmo grupo fecha.
    await pc.click();
    await expect(groupCard(page)).toHaveCount(0);
    await expect(pc).toHaveAttribute("aria-expanded", "false");
    await expect(pc).not.toHaveAttribute("aria-controls");

    // Outro grupo troca o cartão.
    await openGroup(page, "Monitor");
    await dockButton(page, "Cadeira").click();
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Cadeira", exact: true })).toBeVisible();
    await expect(dockButton(page, "Monitor")).toHaveAttribute("aria-expanded", "false");
    await expect(dockButton(page, "Cadeira")).toHaveAttribute("aria-expanded", "true");

    // O ✕ fecha; no computador, o foco que estava nele volta ao botão do grupo.
    await groupCard(page).getByRole("button", { name: "Fechar Cadeira", exact: true }).click();
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Cadeira")).toHaveAttribute("aria-expanded", "false");
    if (!isMobile) await expect(dockButton(page, "Cadeira")).toBeFocused();
  });

  test("cada grupo aberto pela doca já mostra o conteúdo, inclusive na primeira vez", async ({ page }) => {
    await gotoEditor(page);
    for (const group of GROUPS) {
      const card = await openGroup(page, group);
      // Sem esperar: o conteúdo chega junto com o título, sem cartão vazio no meio.
      const control = card.getByRole("button", { name: FIRST_CONTROL[group], exact: true });
      expect(await control.isVisible(), `${group} abriu sem o conteúdo`).toBe(true);
    }
  });

  test("no celular, a doca mostra os 7 grupos de uma vez, sem rolar, a 360 e a 390 px (e a 320, só os ícones)", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "no computador, a doca é a pílula de sempre");
    await gotoEditor(page);
    for (const width of [360, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const dock = groupDock(page);
      await expect(dock.getByRole("button")).toHaveText([...GROUPS]);
      expect(await dock.evaluate((nav) => nav.scrollWidth - nav.clientWidth), `a doca rola a ${width} px`).toBe(0);
      for (const group of GROUPS) {
        const button = dockButton(page, group);
        const found = await box(button);
        expect(found.x, `${group} sai pela esquerda a ${width} px`).toBeGreaterThanOrEqual(0);
        expect(found.x + found.width, `${group} sai pela direita a ${width} px`).toBeLessThanOrEqual(width);
        expect(found.width, `${group} estreito demais para o toque`).toBeGreaterThanOrEqual(44);
        expect(found.height, `${group} baixo demais para o toque`).toBeGreaterThanOrEqual(44);
        // O nome inteiro cabe no botão, sem cortar nem vazar.
        expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth), `${group} vaza`).toBe(
          true,
        );
      }
      await openGroup(page, "Decoração");
      await expect(dockButton(page, "Decoração")).toHaveAttribute("aria-expanded", "true");
      await closeGroup(page);
    }
  });

  test("\"Próximo\" leva ao grupo seguinte com o foco no título, e o último não tem", async ({ page }) => {
    await gotoEditor(page);
    let card = await openGroup(page, "Mesa");
    for (const [index, group] of GROUPS.slice(0, -1).entries()) {
      const next = GROUPS[index + 1]!;
      await expect(card.getByRole("heading", { level: 2, name: group, exact: true })).toBeVisible();
      await card.getByRole("button", { name: `Próximo: ${next}`, exact: true }).click();
      card = groupCard(page);
      const title = card.getByRole("heading", { level: 2, name: next, exact: true });
      await expect(title).toBeVisible();
      await expect(title).toBeFocused();
      await expect(dockButton(page, next)).toHaveAttribute("aria-expanded", "true");
      await expect(dockButton(page, group)).toHaveAttribute("aria-expanded", "false");
    }
    await expect(card.getByRole("button", { name: /^Próximo/ })).toHaveCount(0);
  });

  test("no computador, Esc com o foco no cartão o fecha e devolve o foco à doca; fora dele, não", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "no celular, a folha tem o Esc dela");
    await gotoEditor(page);
    const card = await openGroup(page, "Quarto");
    await card.getByRole("button", { name: "Fechar Quarto", exact: true }).focus();
    await page.keyboard.press("Escape");
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Quarto")).toBeFocused();

    await openGroup(page, "Quarto");
    await viewButton(page).focus();
    await page.keyboard.press("Escape");
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Quarto", exact: true })).toBeVisible();
  });

  test("num campo de texto, o \\ é texto, não atalho", async ({ page }) => {
    await gotoEditor(page);
    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    const title = page.getByRole("dialog", { name: "Salvar e compartilhar" }).getByLabel("Título (opcional)");
    await expect(title).toBeFocused();
    await page.keyboard.press("\\");
    await expect(title).toHaveValue("\\");
    await expect(editButton(page)).toHaveCount(0);
  });

  test("V, L e \\ só agem com o foco no palco, na interface ou no cabeçalho", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular, o foco do teclado não é o caminho principal");
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const front = cameraViewButton(page, "Frente");
    await expect(front).toHaveAttribute("aria-pressed", "false");

    // Foco no body (fora do palco, da interface e do cabeçalho): a tecla não faz nada.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("v");
    await page.keyboard.press("\\");
    await expect(front).toHaveAttribute("aria-pressed", "false");
    await expect(editButton(page)).toHaveCount(0);

    // No palco (um clique na parede, longe dos marcadores e da doca) a tecla age.
    const stage = await box(sceneCanvas(page));
    await page.mouse.click(stage.x + stage.width * 0.92, stage.y + stage.height * 0.45);
    await page.keyboard.press("v");
    await expect(front).toHaveAttribute("aria-pressed", "true");

    // Na doca e no cartão também.
    await dockButton(page, "Mesa").focus();
    await page.keyboard.press("v");
    await expect(front).toHaveAttribute("aria-pressed", "false");
    const card = await openGroup(page, "Mesa");
    await card.getByRole("button", { name: "Fechar Mesa", exact: true }).focus();
    await page.keyboard.press("l");
    await expect(lightingButton(page, "Noite")).toHaveAttribute("aria-pressed", "true");

    // E no cabeçalho, o \ entra no modo de visualização.
    await viewButton(page).focus();
    await page.keyboard.press("\\");
    await expect(editButton(page)).toBeVisible();
  });
});

test.describe("modo de visualização", () => {
  test("\"Visualizar\" e \\ entram, e Esc, \\ e \"Editar\" saem; só o \"Editar\" fica à mostra", async ({
    page,
    isMobile,
  }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await expect(viewButton(page)).toHaveAttribute("aria-keyshortcuts", "\\");
    await openGroup(page, "Mesa");
    await expect(sceneRegion(page).getByRole("button").first()).toBeVisible();

    await viewButton(page).click();
    await expectOnlyEditButton(page);
    await expect(editButton(page)).toBeFocused();

    // Esc sai; o cartão que estava aberto volta.
    await page.keyboard.press("Escape");
    await expectEditing(page);
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Mesa", exact: true })).toBeVisible();
    if (!isMobile) await expect(viewButton(page)).toBeFocused();

    // O \ entra e sai.
    await viewButton(page).focus();
    await page.keyboard.press("\\");
    await expectOnlyEditButton(page);
    await page.keyboard.press("\\");
    await expectEditing(page);

    // O "Editar" também sai.
    await enterViewMode(page);
    await expectOnlyEditButton(page);
    await exitViewMode(page);
    await expectEditing(page);
  });

  test("o modo de visualização não fica gravado: recarregar volta à edição", async ({ page }) => {
    await page.goto("/?base=Vitrine002");
    await waitForSceneDrawn(page);
    await enterViewMode(page);
    await expectOnlyEditButton(page);

    await page.reload();
    await expect(viewButton(page)).toBeVisible();
    await expectEditing(page);
  });
});

test.describe("folha do grupo no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "a folha só existe na tela estreita");

  test("a folha sobe até a metade sobre a doca, com a barra da câmera por cima e a cena à mostra", async ({
    page,
  }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const canvasBefore = await box(sceneCanvas(page));
    const viewport = page.viewportSize()!;
    const dockTop = (await box(groupDock(page))).y;
    const cameraClosed = await box(cameraBar(page));
    expect(cameraClosed.y + cameraClosed.height).toBeLessThanOrEqual(dockTop + 1);

    const sheet = await openGroup(page, "Monitor");
    // A folha termina na doca e ocupa metade da altura da tela.
    await expect
      .poll(async () => {
        const found = await box(sheet);
        return Math.round(found.y + found.height);
      })
      .toBeCloseTo(Math.round(dockTop), -1);
    const open = await box(sheet);
    expect(open.height).toBeGreaterThan(viewport.height * 0.45);
    expect(open.height).toBeLessThan(viewport.height * 0.55);
    // A barra da câmera sobe para cima da folha.
    await expect
      .poll(async () => {
        const camera = await box(cameraBar(page));
        return camera.y + camera.height <= open.y + 1;
      })
      .toBe(true);
    // A cena nunca desliga: o canvas fica do mesmo tamanho, à mostra acima da folha.
    await expect(sceneCanvas(page)).toBeVisible();
    expect(await box(sceneCanvas(page))).toEqual(canvasBefore);

    await closeGroup(page);
    await expect
      .poll(async () => Math.round((await box(cameraBar(page))).y))
      .toBe(Math.round(cameraClosed.y));
  });

  test("com o foco na folha (não modal), V troca a vista e \\ entra no modo de visualização", async ({ page }) => {
    await gotoEditor(page);
    const sheet = await openGroup(page, "Monitor");
    const title = sheet.getByRole("heading", { level: 2, name: "Monitor", exact: true });
    await expect(title).toBeFocused();
    await expect(cameraViewButton(page, "3/4 (três quartos)")).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("v");
    await expect(cameraViewButton(page, "Frente")).toHaveAttribute("aria-pressed", "true");
    await title.focus();
    await page.keyboard.press("\\");
    await expectOnlyEditButton(page);
    await page.keyboard.press("Escape");
    await expectEditing(page);
  });

  test("arrastar a folha para baixo com o dedo a recolhe", async ({ page }) => {
    await gotoEditor(page);
    const sheet = await openGroup(page, "Mesa");
    // O dedo no título (fora da parte que rola) e um arrasto de 350 px para baixo, em passos.
    const head = await box(sheet.getByRole("heading", { level: 2, name: "Mesa", exact: true }));
    const start = { x: Math.round(head.x + head.width / 2), y: Math.round(head.y + head.height / 2) };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: start.x, y: start.y + step * 35 }],
      });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Mesa")).toHaveAttribute("aria-expanded", "false");
  });
});

test.describe("folha do grupo com o mouse, numa janela estreita sem toque", () => {
  test.skip(({ isMobile }) => isMobile, "no celular, o arrasto é do dedo");
  test.use({ viewport: { width: 390, height: 844 } });

  /** Um arrasto do mouse para baixo, em passos, como uma pessoa faria. */
  async function dragDown(page: Page, from: { x: number; y: number }, distance: number) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let step = 1; step <= 10; step += 1) {
      await page.mouse.move(from.x, from.y + (distance * step) / 10);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
  }

  function center(found: { x: number; y: number; width: number; height: number }) {
    return { x: Math.round(found.x + found.width / 2), y: Math.round(found.y + found.height / 2) };
  }

  test("a alça e o cabeçalho recolhem a folha; o conteúdo rola e seleciona sem recolher", async ({ page }) => {
    await gotoEditor(page);
    let sheet = await openGroup(page, "Mesa");
    const open = await box(sheet);
    // O "Próximo", no fim do conteúdo, termina abaixo da folha: há o que rolar.
    const next = sheet.getByRole("button", { name: "Próximo: PC", exact: true });
    const nextBox = await box(next);
    const before = nextBox.y;
    expect(nextBox.y + nextBox.height).toBeGreaterThan(open.y + open.height);

    // Dentro do conteúdo, o arrasto do mouse não mexe na folha.
    const inside = { x: open.x + 6, y: Math.round(open.y + open.height * 0.6) };
    await dragDown(page, inside, 300);
    await expect(groupCard(page)).toHaveCount(1);
    expect((await box(sheet)).y).toBeCloseTo(open.y, 0);

    // A roda do mouse rola o conteúdo, e a folha fica onde está.
    await page.mouse.move(inside.x, inside.y);
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await box(next)).y).toBeLessThan(before);
    expect((await box(sheet)).y).toBeCloseTo(open.y, 0);
    await expect(dockButton(page, "Mesa")).toHaveAttribute("aria-expanded", "true");

    // A alça recolhe.
    await dragDown(page, center(await box(sheet.getByTestId("alca-da-folha"))), 350);
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Mesa")).toHaveAttribute("aria-expanded", "false");

    // O cabeçalho (o título) também.
    sheet = await openGroup(page, "Quarto");
    await dragDown(page, center(await box(sheet.getByRole("heading", { level: 2, name: "Quarto", exact: true }))), 350);
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Quarto")).toHaveAttribute("aria-expanded", "false");

    // As abas do PC e o ✕ são botões: apertar neles e arrastar não mexe na folha.
    sheet = await openGroup(page, "PC");
    await sheet.getByRole("button", { name: "Adicionar PC", exact: true }).click();
    const outside = sheet.getByRole("tab", { name: "Por fora", exact: true });
    await expect(outside).toHaveAttribute("aria-selected", "true");
    await dragDown(page, center(await box(outside)), 350);
    await expect(groupCard(page)).toHaveCount(1);
    await expect(outside).toHaveAttribute("aria-selected", "true");

    // E o ✕ continua fechando com um clique.
    await sheet.getByRole("button", { name: "Fechar PC", exact: true }).click();
    await expect(groupCard(page)).toHaveCount(0);
  });
});
