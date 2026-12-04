import { expect, test } from "./fixtures";
import { LIGHTING_KEY, QUALITY_KEY, sceneCanvas, sceneOverlays, waitForSceneDrawn } from "./helpers";

// Sem animação de entrada das peças: a captura sai do estado final.
test.use({ reducedMotion: "reduce" });

test.describe("regressão visual da cena", () => {
  test("Vitrine002 de dia, vista 3/4, qualidade Baixa", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "uma referência só, no computador");
    test.skip(
      process.platform !== "win32",
      "referência gerada no Windows; rode --update-snapshots uma vez na sua plataforma",
    );
    await page.addInitScript(
      ([lightingKey, qualityKey]) => {
        window.localStorage.setItem(lightingKey!, "day");
        window.localStorage.setItem(qualityKey!, "low");
      },
      [LIGHTING_KEY, QUALITY_KEY],
    );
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
});
