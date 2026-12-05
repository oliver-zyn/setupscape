import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  QUALITY_KEY,
  drawerHandle,
  partPicker,
  pickProduct,
  sceneRegion,
  scenePanel,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

/** Os grupos que têm encaixe na cena (um marcador cada). */
const GROUPS = ["pc", "monitor", "perifericos", "cadeira", "extras"] as const;

/**
 * Onde a câmera projeta o encaixe vazio do grupo, em px da janela: o começo
 * da haste do marcador (o canvas ocupa a janela inteira).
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

test.describe("o seletor de peça e a câmera no computador", () => {
  test.skip(({ isMobile }) => isMobile, "no celular, o seletor ocupa a gaveta");

  test.beforeEach(async ({ page }) => {
    // Na Média, a câmera anda; na Baixa, iria direto.
    await page.addInitScript((key) => window.localStorage.setItem(key, "medium"), QUALITY_KEY);
  });

  test("abrir o seletor leva a mesa para o palco que sobra, e fechar a traz de volta", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const panelRight = (await box(setupPanel(page))).x + (await box(setupPanel(page))).width;
    const sceneLeft = (await box(scenePanel(page))).x;
    await expectMonitorCentered(page, { left: panelRight, right: sceneLeft });
    const closed = await anchorOnScreen(page, "monitor");

    await sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true }).click();
    const picker = partPicker(page, "Escolher monitor");
    await expect(picker.getByRole("searchbox")).toBeFocused();
    const pickerBox = await box(picker);
    const free = { left: pickerBox.x + pickerBox.width, right: sceneLeft };
    expect(free.right - free.left).toBeGreaterThan(300);
    await expectMonitorCentered(page, free);
    // Todos os encaixes caem no palco que sobra, nenhum atrás da coluna ou do painel da cena.
    for (const group of GROUPS) {
      const { x } = await anchorOnScreen(page, group);
      expect(x, group).toBeGreaterThan(free.left);
      expect(x, group).toBeLessThan(free.right);
    }

    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect
      .poll(async () => Math.abs((await anchorOnScreen(page, "monitor")).x - closed.x), {
        message: "o encaixe do monitor volta ao lugar de antes",
      })
      .toBeLessThanOrEqual(1);
  });

  test("a câmera anda até o palco que sobra no passo da coluna, sem pular", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    // O canvas de teste desenha poucos quadros por segundo: a coluna (e a câmera, que lê o
    // mesmo token) passa a levar 3 s, para a ida ser vista quadro a quadro.
    await page.addStyleTag({ content: ":root { --dur-base: 3000ms; }" });
    const start = (await anchorOnScreen(page, "monitor")).x;
    // Junta, a cada quadro, onde o encaixe do monitor está enquanto a coluna abre.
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
    await setupPanel(page).getByRole("button", { name: "Monitor", exact: true }).click();
    await expect(partPicker(page, "Escolher monitor")).toBeVisible();
    const xs = await watching;
    const end = xs.at(-1)!;
    expect(end - start).toBeGreaterThan(100);
    // Passa por vários pontos no caminho, e nunca volta.
    expect(xs.filter((x) => x > start + 5 && x < end - 5).length).toBeGreaterThanOrEqual(1);
    for (let index = 1; index < xs.length; index += 1) {
      expect(xs[index]!).toBeGreaterThanOrEqual(xs[index - 1]! - 1);
    }
  });

  test("o marcador abre o grupo e o seletor da primeira peça; Esc devolve o foco a ele", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const marker = sceneRegion(page).getByRole("button", { name: "Adicionar teclado e mouse", exact: true });
    await marker.click();
    await expect(setupPanel(page).getByRole("button", { name: "Teclado e mouse", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const picker = partPicker(page, "Escolher teclado");
    await expect(picker.getByRole("searchbox")).toBeFocused();
    const card = setupPanel(page).getByRole("region", { name: "Teclado", exact: true });
    await expect(card.getByRole("button", { name: "Escolher teclado" })).toHaveAttribute("aria-expanded", "true");

    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(marker).toBeFocused();
  });

  test("clicar numa peça da cena abre o grupo e o seletor dela", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    // Onde a cadeira e o monitor vão ficar, com o seletor fechado (a mesma câmera de depois).
    const chairAt = await anchorOnScreen(page, "cadeira");
    const monitorAt = await anchorOnScreen(page, "monitor");
    // O dos extras continua vazio até o fim: serve para ver a câmera voltar.
    const extrasAt = await anchorOnScreen(page, "extras");
    await pickProduct(page, {
      marker: "Adicionar cadeira",
      card: "Cadeira",
      chooser: "Escolher cadeira",
      query: "Embrace",
    });
    await pickProduct(page, {
      marker: "Adicionar monitor",
      card: "Monitor",
      chooser: "Escolher monitor",
      query: "27GR75Q",
    });
    await setupPanel(page).getByRole("button", { name: "Fechar grupo" }).click();
    await waitForSceneDrawn(page);
    // O seletor fechou: a câmera volta ao enquadramento em que os encaixes foram medidos.
    await expect
      .poll(async () => Math.abs((await anchorOnScreen(page, "extras")).x - extrasAt.x), {
        message: "a câmera volta ao lugar de antes",
      })
      .toBeLessThanOrEqual(1);

    // O assento, acima do encaixe no chão.
    await page.mouse.click(chairAt.x, chairAt.y - 60);
    await expect(setupPanel(page).getByRole("button", { name: "Cadeira", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const chairPicker = partPicker(page, "Trocar cadeira");
    await expect(chairPicker.getByRole("searchbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(chairPicker).toHaveCount(0);
    // Sem quem abriu na página (a peça 3D), o foco vai ao botão do cartão.
    await expect(
      setupPanel(page).getByRole("region", { name: "Cadeira", exact: true }).getByRole("button", { name: /^Trocar / }),
    ).toBeFocused();

    // A tela do monitor, acima do pé.
    await page.mouse.click(monitorAt.x, monitorAt.y - 100);
    await expect(setupPanel(page).getByRole("button", { name: "Monitor", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(partPicker(page, "Trocar monitor")).toBeVisible();
  });
});

test.describe("o seletor de peça no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "a gaveta só existe na tela estreita");

  test("tocar num marcador abre a gaveta com o seletor do grupo; Fechar mostra o grupo", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const closedAnchor = await anchorOnScreen(page, "monitor");
    await sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true }).tap();
    await expect(drawerHandle(page)).toHaveAccessibleName("Recolher painel");
    const picker = partPicker(page, "Escolher monitor");
    await expect(picker).toBeVisible();
    // Aberto da cena no celular, o foco fica no título: o teclado virtual não sobe sobre a cena.
    await expect(picker.getByRole("heading", { name: "Escolher monitor" })).toBeFocused();
    await expect(picker.getByRole("searchbox")).not.toBeFocused();
    // A gaveta tem a mesma altura com o seletor dentro: o encaixe fica acima dela.
    const drawerTop = (await box(drawerHandle(page))).y;
    await expect.poll(async () => (await anchorOnScreen(page, "monitor")).y).toBeLessThan(drawerTop);
    expect((await anchorOnScreen(page, "monitor")).y).toBeLessThan(closedAnchor.y);

    await picker.getByRole("button", { name: "Fechar", exact: true }).tap();
    await expect(picker).toHaveCount(0);
    await expect(setupPanel(page).getByRole("region", { name: "Monitor", exact: true })).toBeVisible();
  });
});
