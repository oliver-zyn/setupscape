import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  LIGHTING_KEY,
  QUALITY_KEY,
  addPiece,
  cameraBar,
  cameraViewButton,
  chooseCameraView,
  closeGroup,
  decorationAdder,
  dockButton,
  gotoEditor,
  groupCard,
  lightingButton,
  openGroup,
  openGroupByMarker,
  waitForSceneDrawn,
} from "./helpers";

/** Os grupos que têm encaixe na cena (um marcador cada). */
const GROUPS = ["pc", "monitor", "perifericos", "cadeira", "extras"] as const;

/**
 * Onde a câmera projeta o encaixe vazio do grupo, em px da janela: o começo
 * da haste do marcador (o canvas ocupa a janela inteira). Com a cena vazia,
 * todos os marcadores ficam à mostra.
 */
function anchorOnScreen(page: Page, group: (typeof GROUPS)[number]): Promise<{ x: number; y: number }> {
  return page.getByTestId(`haste-${group}`).evaluate((element) => {
    const line = element.querySelector("line");
    return { x: Number(line?.getAttribute("x1")), y: Number(line?.getAttribute("y1")) };
  });
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found, "o elemento não está na tela").not.toBeNull();
  return found!;
}

/** A faixa do palco entre duas bordas, em px da janela. */
interface Strip {
  left: number;
  right: number;
}

/** O encaixe do monitor (o meio do fundo do tampo) no terço do meio da faixa livre. */
async function expectMonitorCentered(page: Page, strip: Strip) {
  const third = (strip.right - strip.left) / 3;
  await expect
    .poll(async () => (await anchorOnScreen(page, "monitor")).x, {
      message: `o encaixe do monitor no meio de ${strip.left} a ${strip.right}`,
    })
    .toBeGreaterThan(strip.left + third);
  expect((await anchorOnScreen(page, "monitor")).x).toBeLessThan(strip.right - third);
}

/** O que `V` e `L` acabaram de trocar, para o leitor de tela. */
function announcement(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /^(Vista|Luz): / });
}

test.describe("o cartão e a câmera no computador", () => {
  test.skip(({ isMobile }) => isMobile, "no celular, o grupo abre na folha");

  test.beforeEach(async ({ page }) => {
    // Na Média, a câmera anda; na Baixa, iria direto.
    await page.addInitScript((key) => window.localStorage.setItem(key, "medium"), QUALITY_KEY);
  });

  test("abrir o cartão leva o setup para a direita dele, e fechar o traz de volta ao centro", async ({ page }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const width = page.viewportSize()!.width;
    await expectMonitorCentered(page, { left: 0, right: width });
    const closed = await anchorOnScreen(page, "monitor");

    const card = await openGroup(page, "Mesa");
    const cardBox = await box(card);
    const free = { left: cardBox.x + cardBox.width, right: width };
    await expectMonitorCentered(page, free);
    expect((await anchorOnScreen(page, "monitor")).x).toBeGreaterThan(closed.x + 50);
    // Todos os encaixes caem no palco que sobra, nenhum atrás do cartão.
    for (const group of GROUPS) {
      const { x } = await anchorOnScreen(page, group);
      expect(x, group).toBeGreaterThan(free.left);
      expect(x, group).toBeLessThan(free.right);
    }

    await closeGroup(page);
    await expect
      .poll(async () => Math.abs((await anchorOnScreen(page, "monitor")).x - closed.x), {
        message: "o encaixe do monitor volta ao lugar de antes",
      })
      .toBeLessThanOrEqual(1);
  });

  test("a câmera anda até o lugar novo no passo do cartão, sem pular", async ({ page }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    // O canvas de teste desenha poucos quadros por segundo: o cartão (e a câmera, que lê o
    // mesmo token) passa a levar 3 s, para a ida ser vista quadro a quadro.
    await page.addStyleTag({ content: ":root { --dur-panel: 3000ms; }" });
    const start = (await anchorOnScreen(page, "monitor")).x;
    // Junta, a cada quadro, onde o encaixe do monitor está enquanto o cartão abre.
    const watching = page.getByTestId("haste-monitor").evaluate(
      (element) =>
        new Promise<number[]>((resolve) => {
          const xs: number[] = [];
          const began = performance.now();
          const sample = () => {
            xs.push(Number(element.querySelector("line")?.getAttribute("x1")));
            if (performance.now() - began < 4000) requestAnimationFrame(sample);
            else resolve(xs);
          };
          requestAnimationFrame(sample);
        }),
    );
    await dockButton(page, "Mesa").click();
    await expect(groupCard(page)).toBeVisible();
    const xs = await watching;
    const end = xs.at(-1)!;
    expect(end - start).toBeGreaterThan(100);
    // Passa por vários pontos no caminho, e nunca volta.
    expect(xs.filter((x) => x > start + 5 && x < end - 5).length).toBeGreaterThanOrEqual(1);
    for (let index = 1; index < xs.length; index += 1) {
      expect(xs[index]!).toBeGreaterThanOrEqual(xs[index - 1]! - 1);
    }
  });

  test("clicar numa peça da cena abre o grupo dela", async ({ page }) => {
    test.setTimeout(120_000);
    // A câmera vai direto: com o cartão fechado, o enquadramento é o mesmo das medidas.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    // Onde a cadeira e o monitor vão ficar, com o cartão fechado (a mesma câmera de depois).
    const chairAt = await anchorOnScreen(page, "cadeira");
    const monitorAt = await anchorOnScreen(page, "monitor");
    await addPiece(page, {
      group: "Cadeira",
      add: "Adicionar cadeira",
      piece: "Cadeira",
      options: { "Tipo de cadeira": "Ergonômica" },
    });
    await addPiece(page, { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" });
    await closeGroup(page);
    await waitForSceneDrawn(page);

    // O assento, acima do encaixe no chão.
    await page.mouse.click(chairAt.x, chairAt.y - 60);
    await expect(dockButton(page, "Cadeira")).toHaveAttribute("aria-expanded", "true");
    await expect(groupCard(page).getByRole("button", { name: "Remover cadeira", exact: true })).toBeVisible();
    await closeGroup(page);

    // A tela do monitor, acima do pé.
    await page.mouse.click(monitorAt.x, monitorAt.y - 100);
    await expect(dockButton(page, "Monitor")).toHaveAttribute("aria-expanded", "true");
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Monitor", exact: true })).toBeVisible();
  });
});

test.describe("a barra da câmera", () => {
  test("Frente e 3/4 sempre, Dia e Noite; V e L alternam com o anúncio", async ({ page }) => {
    await gotoEditor(page);
    const bar = cameraBar(page);
    await expect(bar.getByRole("group", { name: "Vista", exact: true })).toHaveAttribute("aria-keyshortcuts", "V");
    await expect(bar.getByRole("group", { name: "Luz", exact: true })).toHaveAttribute("aria-keyshortcuts", "L");
    const front = cameraViewButton(page, "Frente");
    const threeQuarters = cameraViewButton(page, "3/4 (três quartos)");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");
    await expect(front).toHaveAttribute("aria-pressed", "false");
    await expect(lightingButton(page, "Dia")).toHaveAttribute("aria-pressed", "true");
    // Sem PC na cena, não há por dentro.
    await expect(cameraViewButton(page, "Por dentro do PC")).toHaveCount(0);

    await chooseCameraView(page, "Frente");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "false");
    // O foco ficou na barra, que vale como palco para os atalhos.
    await page.keyboard.press("v");
    await expect(threeQuarters).toHaveAttribute("aria-pressed", "true");
    await expect(announcement(page)).toHaveText("Vista: três quartos");
    await page.keyboard.press("l");
    await expect(lightingButton(page, "Noite")).toHaveAttribute("aria-pressed", "true");
    await expect(lightingButton(page, "Dia")).toHaveAttribute("aria-pressed", "false");
    await expect(announcement(page)).toHaveText("Luz: Noite");
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), LIGHTING_KEY)).toBe("night");
  });

  test("com PC, \"Por dentro\" abre o interior na aba dele; Frente, 3/4, V e a aba Por fora saem", async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(120_000);
    await gotoEditor(page);
    await addPiece(page, { group: "PC", add: "Adicionar PC", piece: "Gabinete" });
    const inside = cameraViewButton(page, "Por dentro do PC");
    await expect(inside).toBeVisible();
    await closeGroup(page);

    // "Por dentro" abre o PC na aba Por dentro.
    await chooseCameraView(page, "Por dentro do PC");
    const card = groupCard(page);
    await expect(card.getByRole("heading", { level: 2, name: "PC", exact: true })).toBeVisible();
    await expect(card.getByRole("tab", { name: "Por dentro", exact: true })).toHaveAttribute("aria-selected", "true");

    // V sai do interior e volta à vista de antes.
    await inside.focus();
    await page.keyboard.press("v");
    await expect(cameraViewButton(page, "3/4 (três quartos)")).toHaveAttribute("aria-pressed", "true");
    await expect(inside).toHaveAttribute("aria-pressed", "false");
    await expect(card.getByRole("tab", { name: "Por fora", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(announcement(page)).toHaveText("Vista: três quartos");

    // Frente também sai.
    await chooseCameraView(page, "Por dentro do PC");
    await chooseCameraView(page, "Frente");
    await expect(inside).toHaveAttribute("aria-pressed", "false");
    await expect(card.getByRole("tab", { name: "Por fora", exact: true })).toHaveAttribute("aria-selected", "true");

    // As abas do cartão andam junto com a barra.
    await card.getByRole("tab", { name: "Por dentro", exact: true }).click();
    await expect(inside).toHaveAttribute("aria-pressed", "true");
    await card.getByRole("tab", { name: "Por fora", exact: true }).click();
    await expect(inside).toHaveAttribute("aria-pressed", "false");
    await expect(cameraViewButton(page, "Frente")).toHaveAttribute("aria-pressed", "true");

    if (!isMobile) {
      // No computador, Esc sai do interior antes de fechar o cartão.
      await card.getByRole("tab", { name: "Por dentro", exact: true }).click();
      await expect(inside).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await expect(inside).toHaveAttribute("aria-pressed", "false");
      await expect(card.getByRole("heading", { level: 2, name: "PC", exact: true })).toBeVisible();
    }
  });

  test("o marcador abre o grupo dele no cartão (no celular, na folha)", async ({ page }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    let card = await openGroupByMarker(page, "Adicionar periféricos", "Periféricos");
    await expect(dockButton(page, "Periféricos")).toHaveAttribute("aria-expanded", "true");
    await expect(card.getByRole("button", { name: "Adicionar teclado", exact: true })).toBeVisible();
    await closeGroup(page);

    card = await openGroupByMarker(page, "Adicionar decoração", "Decoração");
    await expect(dockButton(page, "Decoração")).toHaveAttribute("aria-expanded", "true");
    await expect(decorationAdder(card)).toBeVisible();
  });
});

test.describe("a folha e a câmera no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "a folha só existe na tela estreita");

  test("com a folha aberta, a câmera sobe o setup para cima dela, e volta quando ela fecha", async ({ page }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const closed = await anchorOnScreen(page, "monitor");
    const sheet = await openGroupByMarker(page, "Adicionar monitor", "Monitor");
    const sheetTop = (await box(sheet)).y;
    await expect.poll(async () => (await anchorOnScreen(page, "monitor")).y).toBeLessThan(sheetTop);
    expect((await anchorOnScreen(page, "monitor")).y).toBeLessThan(closed.y);

    await closeGroup(page);
    await expect
      .poll(async () => Math.abs((await anchorOnScreen(page, "monitor")).y - closed.y), {
        message: "o encaixe do monitor volta ao lugar de antes",
      })
      .toBeLessThanOrEqual(1);
  });
});
