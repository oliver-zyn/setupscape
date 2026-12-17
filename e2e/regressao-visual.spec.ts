import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  canvasEdges,
  chooseCameraView,
  closeGroup,
  enterViewMode,
  exitViewMode,
  gotoEditor,
  hideEditorChrome,
  LIGHTING_KEY,
  openGroup,
  QUALITY_KEY,
  sceneCanvas,
  sceneOverlays,
  waitForSceneDrawn,
} from "./helpers";

// Sem animação de entrada das peças: a captura sai do estado final.
test.use({ reducedMotion: "reduce" });

/** Luz de dia e qualidade Baixa (sem efeitos): o quadro sai igual a cada execução. */
async function useDayAndLowQuality(page: Page) {
  await page.addInitScript(
    ([lightingKey, qualityKey]) => {
      window.localStorage.setItem(lightingKey!, "day");
      window.localStorage.setItem(qualityKey!, "low");
    },
    [LIGHTING_KEY, QUALITY_KEY],
  );
}

/**
 * O fundo da cena de dia como sai na tela (`LIGHTING_PRESETS.day.background`,
 * #f4f4f2; um teste de unidade da luz confere o hex): na qualidade Baixa, sem
 * compositor, o three.js limpa o canvas com essa cor em sRGB, sem tone
 * mapping. Um pixel só conta como fundo a poucos níveis dela em cada canal: o
 * rodapé e o chão claros, mesmo quase neutros sob a luz do dia, ficam longe.
 * Importar o preset aqui traria o three.js para o Node dos testes.
 */
const DAY_BACKGROUND = [0xf4, 0xf4, 0xf2];
const BACKGROUND_TOLERANCE = 3;

function looksLikeDayBackground(pixel: number[]): boolean {
  return DAY_BACKGROUND.every(
    (channel, index) => Math.abs((pixel[index] ?? 0) - channel) <= BACKGROUND_TOLERANCE,
  );
}

/** Pixels das bordas abertas do quarto (em cima, à direita e embaixo) com a cor do fundo. */
async function backgroundOnEdges(page: Page): Promise<number> {
  const { top, right, bottom } = await canvasEdges(page);
  return [...top, ...right, ...bottom].filter(looksLikeDayBackground).length;
}

test.describe("regressão visual da cena", () => {
  test("Vitrine002 de dia, vista 3/4, qualidade Baixa", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "uma referência só, no computador");
    test.skip(
      process.platform !== "win32",
      "referência gerada no Windows; rode --update-snapshots uma vez na sua plataforma",
    );
    await useDayAndLowQuality(page);
    await page.goto("/s/Vitrine002");
    await expect(
      page.getByRole("banner").getByRole("radio", { name: "3/4 (três quartos)", exact: true }),
    ).toBeChecked();
    await waitForSceneDrawn(page);
    // Tolerância em playwright.config.ts (expect.toHaveScreenshot).
    // O canvas é a janela inteira: o título e as ações da página ficam por cima dele.
    await expect(sceneCanvas(page)).toHaveScreenshot("vitrine002-dia-3-4-baixa.png", {
      mask: [
        ...sceneOverlays(page),
        page.getByRole("heading", { level: 1 }),
        page.getByRole("link", { name: "Montar o meu" }),
        page.getByRole("button", { name: /^(Copiar link|Link copiado|Baixar card)$/ }),
      ],
    });
  });

  test("as bordas da cena mostram o quarto, nunca o fundo", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "a cena larga do computador é a que via a quina");
    await useDayAndLowQuality(page);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const views = ["Frente", "3/4 (três quartos)"] as const;

    async function expectNoBackground(framing: string, view: string) {
      const showChrome = await hideEditorChrome(page);
      await expect
        .poll(() => backgroundOnEdges(page), {
          message: `o fundo da cena aparece na borda (${view}, ${framing})`,
        })
        .toBe(0);
      await showChrome();
    }

    // Antes, a frontal desta cena larga via o fundo na borda da direita, além da parede de fundo e do chão.
    // O canvas é a janela inteira: com o cartão aberto (setup deslocado para a direita), fechado e no modo de visualização.
    await openGroup(page, "Mesa");
    for (const view of views) {
      await chooseCameraView(page, view);
      await expectNoBackground("cartão aberto", view);
    }
    await closeGroup(page);
    for (const view of views) {
      await chooseCameraView(page, view);
      await expectNoBackground("cartão fechado", view);
    }
    for (const view of views) {
      await chooseCameraView(page, view);
      await enterViewMode(page);
      await expectNoBackground("modo de visualização", view);
      await exitViewMode(page);
    }
  });
});
