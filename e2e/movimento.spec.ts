import { test as unguarded, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { QUALITY_KEY, cameraBar, gotoEditor, groupDock, sceneCanvas, stageVignette, waitForSceneDrawn } from "./helpers";

/** Segura os GLBs até a função devolvida ser chamada: o carregamento fica na tela. */
async function holdModels(page: Page): Promise<() => void> {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/models/*.glb", async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

function useQuality(page: Page, quality: "medium" | "low") {
  return page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key!, value!),
    [QUALITY_KEY, quality],
  );
}

function loadingStatus(page: Page) {
  return page.getByRole("status").filter({ hasText: "Carregando a cena" });
}

/** Animações sem fim rodando na página: o pulso do filete do carregamento. */
function runningPulses(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            animation.effect?.getComputedTiming().iterations === Infinity,
        ).length,
  );
}

/**
 * Durações das transições da interface do editor em volta da doca: a caixa
 * da doca com a barra da câmera (que apaga no modo de visualização) e a da
 * barra (que, no celular, sobe junto com a folha do grupo).
 */
async function interfaceDurations(page: Page): Promise<string[]> {
  const bottom = await groupDock(page).evaluate(
    (dock) => getComputedStyle(dock.parentElement!.parentElement!).transitionDuration,
  );
  const camera = await cameraBar(page).evaluate(
    (bar) => getComputedStyle(bar.parentElement!).transitionDuration,
  );
  return [bottom, camera].flatMap((durations) => durations.split(", "));
}

async function allZero(page: Page): Promise<boolean> {
  return (await interfaceDurations(page)).every((duration) => duration === "0s");
}

/**
 * A cena monta, desenha com os modelos ainda chegando e continua escondida:
 * o carregamento fica até o primeiro quadro completo.
 */
async function expectLoadingWithSceneHidden(page: Page) {
  await expect(loadingStatus(page)).toHaveCount(1);
  await expect(sceneCanvas(page)).toBeAttached({ timeout: 45_000 });
  await expect(sceneCanvas(page)).toBeHidden();
  await expect(stageVignette(page)).toBeHidden();
}

async function expectSceneRevealed(page: Page) {
  await expect(loadingStatus(page)).toHaveCount(0, { timeout: 45_000 });
  await waitForSceneDrawn(page);
  await expect(stageVignette(page)).toBeVisible();
}

test.describe("carregamento da cena e movimento", () => {
  test("o wordmark pulsa com um status enquanto a cena carrega, e os dois saem quando ela aparece", async ({
    page,
  }) => {
    await useQuality(page, "medium");
    const release = await holdModels(page);
    await gotoEditor(page);
    await expectLoadingWithSceneHidden(page);
    await expect.poll(() => runningPulses(page), { message: "o filete não pulsa" }).toBeGreaterThan(0);
    // Na Média, a doca e a barra da câmera animam (a prova de que as checagens abaixo medem algo).
    expect(await allZero(page)).toBe(false);

    release();
    await expectSceneRevealed(page);
    await expect.poll(() => runningPulses(page)).toBe(0);
  });

  test("o link do setup também carrega com o wordmark, sem a cena pela metade", async ({ page }) => {
    const release = await holdModels(page);
    await page.goto("/s/Vitrine002");
    await expectLoadingWithSceneHidden(page);
    release();
    await expectSceneRevealed(page);
  });

  test("com menos movimento, o pulso fica parado e a interface troca sem transição", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await useQuality(page, "medium");
    const release = await holdModels(page);
    await gotoEditor(page);
    await expectLoadingWithSceneHidden(page);
    await expect.poll(() => runningPulses(page)).toBe(0);
    expect(await allZero(page)).toBe(true);

    release();
    await expectSceneRevealed(page);
  });

  test("na qualidade Baixa, o pulso fica parado e a interface troca sem transição", async ({ page }) => {
    await useQuality(page, "low");
    const release = await holdModels(page);
    await gotoEditor(page);
    await expectLoadingWithSceneHidden(page);
    // A Baixa zera os tokens de movimento no <html> (como tira o vidro), depois da hidratação.
    await expect
      .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--dur-panel")))
      .toBe("0ms");
    await expect.poll(() => runningPulses(page)).toBe(0);
    await expect.poll(() => allZero(page)).toBe(true);

    release();
    await expectSceneRevealed(page);
  });

  test("com um modelo preso na rede, a cena aparece depois da paciência, com o que já tem", async ({ page }) => {
    test.setTimeout(90_000);
    await useQuality(page, "medium");
    await holdModels(page); // nunca solta
    await gotoEditor(page);
    await expectLoadingWithSceneHidden(page);
    await expectSceneRevealed(page);
  });

});

// Sem a guarda do console: o erro de rede dos modelos é o que o teste provoca.
unguarded("com os modelos falhando, a cena aparece com os substitutos e não fica no carregamento", async ({
  page,
}) => {
  unguarded.setTimeout(90_000);
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key!, value!),
    [QUALITY_KEY, "medium"],
  );
  await page.route("**/models/*.glb", (route) => route.abort());
  await gotoEditor(page);
  await expectSceneRevealed(page);
});
