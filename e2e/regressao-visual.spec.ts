import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  canvasEdges,
  LIGHTING_KEY,
  QUALITY_KEY,
  sceneCanvas,
  sceneOverlays,
  sceneRegion,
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
 * O fundo da cena de dia (`LIGHTING_PRESETS.day.background`) sai na tela como
 * um cinza-claro neutro. Nada do quarto tem essa cor: o chão e o rodapé são
 * quentes, a parede é escura e o vidro da janela, azulado.
 */
function looksLikeDayBackground([red = 0, green = 0, blue = 0]: number[]): boolean {
  return Math.min(red, green, blue) >= 200 && Math.max(red, green, blue) - Math.min(red, green, blue) <= 6;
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
    await expect(page.getByRole("button", { name: "3/4 (três quartos)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await waitForSceneDrawn(page);
    // Tolerância em playwright.config.ts (expect.toHaveScreenshot).
    await expect(sceneCanvas(page)).toHaveScreenshot("vitrine002-dia-3-4-baixa.png", {
      mask: sceneOverlays(page),
    });
  });

  test("as bordas da cena mostram o quarto, nunca o fundo", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "a cena larga do computador é a que via a quina");
    await useDayAndLowQuality(page);
    await page.goto("/");
    await waitForSceneDrawn(page);
    // Antes, a frontal desta cena larga via o fundo na borda da direita, além da parede de fundo e do chão.
    for (const view of ["Frente", "3/4 (três quartos)"]) {
      await sceneRegion(page).getByRole("button", { name: view, exact: true }).click();
      await expect(sceneRegion(page).getByRole("button", { name: view, exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect
        .poll(() => backgroundOnEdges(page), { message: `o fundo da cena aparece na borda (${view})` })
        .toBe(0);
    }
  });
});
