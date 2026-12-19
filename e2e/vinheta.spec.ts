import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  QUALITY_KEY,
  THEME_KEY,
  gotoEditor,
  groupCard,
  openGroup,
  openSetupParts,
  sceneRegion,
  stageVignette,
} from "./helpers";

type Theme = "claro" | "escuro";
type VignetteId = "vinheta-do-palco" | "vinheta-do-carregamento";

/** Maior salto entre pixels vizinhos que ainda é degradê (a divisa antiga saltava dezenas de níveis). */
const MAX_STEP = 4;
/** Quanto os cantos da janela ficam, no mínimo, mais escuros que o centro do holofote (sobre branco). */
const MIN_CORNER_DROP = 40;

const ONLY_VIGNETTE_STYLE = "e2e-so-a-vinheta";

/** O tema escolhido, como se o botão do cabeçalho já tivesse sido usado. */
function useTheme(page: Page, theme: Theme) {
  return page.addInitScript(([key, value]) => window.localStorage.setItem(key!, value!), [THEME_KEY, theme]);
}

/** Média: a qualidade que anima os painéis (na Baixa, as transições somem). */
function useMediumQuality(page: Page) {
  return page.addInitScript(([key]) => window.localStorage.setItem(key!, "medium"), [QUALITY_KEY]);
}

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

/**
 * Esconde tudo menos a vinheta e pinta a página de branco: na captura, só o
 * degradê dela, com o máximo de contraste (a cor da vinheta sobre o branco).
 */
async function showOnlyVignette(page: Page, testId: VignetteId): Promise<() => Promise<void>> {
  const css = `
    html, html body { background: #fff !important; }
    html body::before { display: none !important; }
    body * { visibility: hidden !important; }
    [data-testid="${testId}"] { visibility: visible !important; }
  `;
  await page.evaluate(
    ([id, text]) => {
      const style = document.createElement("style");
      style.id = id!;
      style.textContent = text!;
      document.head.append(style);
    },
    [ONLY_VIGNETTE_STYLE, css],
  );
  return async () => {
    await page.evaluate((id) => document.getElementById(id)?.remove(), ONLY_VIGNETTE_STYLE);
  };
}

interface VignetteScan {
  /** Maior diferença num canal entre dois pixels vizinhos (na linha ou na coluna). */
  step: number;
  /** Onde ele está, em pixels da caixa da vinheta. */
  stepAt: string;
  /** O pixel mais claro (o centro do holofote, sobre o branco). */
  brightest: number;
  /** Os quatro cantos da caixa, 2 px para dentro. */
  corners: number[];
}

/** Captura a caixa da vinheta (com só ela à mostra) e mede os saltos e os cantos. */
async function scanVignette(page: Page, testId: VignetteId): Promise<VignetteScan> {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} sem caixa`);
  const png = await page.screenshot({
    clip: {
      x: Math.ceil(box.x),
      y: Math.ceil(box.y),
      width: Math.floor(box.width) - 1,
      height: Math.floor(box.height) - 1,
    },
    animations: "allow",
  });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const { width, height } = bitmap;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("sem contexto 2D");
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    const at = (x: number, y: number) => (y * width + x) * 4;
    const difference = (a: number, b: number) =>
      Math.max(
        Math.abs(data[a]! - data[b]!),
        Math.abs(data[a + 1]! - data[b + 1]!),
        Math.abs(data[a + 2]! - data[b + 2]!),
      );
    const luma = (i: number) => 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    let step = 0;
    let stepAt = "";
    let brightest = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const here = at(x, y);
        brightest = Math.max(brightest, luma(here));
        if (x + 1 < width) {
          const right = difference(here, at(x + 1, y));
          if (right > step) [step, stepAt] = [right, `${x}→${x + 1}, ${y}`];
        }
        if (y + 1 < height) {
          const below = difference(here, at(x, y + 1));
          if (below > step) [step, stepAt] = [below, `${x}, ${y}→${y + 1}`];
        }
      }
    }
    const corners = [
      [2, 2],
      [width - 3, 2],
      [2, height - 3],
      [width - 3, height - 3],
    ].map(([x, y]) => luma(at(x!, y!)));
    return { step, stepAt, brightest, corners };
  }, png.toString("base64"));
}

/**
 * Sem divisa: nenhum salto entre pixels vizinhos e os cantos da janela mais
 * escuros que o holofote (a vinheta chega até a borda, também sob o vidro).
 */
async function expectSeamlessVignette(page: Page, testId: VignetteId, where: string) {
  const restore = await showOnlyVignette(page, testId);
  try {
    const scan = await scanVignette(page, testId);
    expect(scan.step, `salto de ${scan.step} níveis em ${scan.stepAt} (${where})`).toBeLessThanOrEqual(MAX_STEP);
    expect(scan.brightest, `o holofote não clareia (${where})`).toBeGreaterThan(250);
    for (const corner of scan.corners) {
      expect(scan.brightest - corner, `um canto sem vinheta (${where}): ${scan.corners.join(", ")}`).toBeGreaterThan(
        MIN_CORNER_DROP,
      );
    }
  } finally {
    await restore();
  }
}

/** A vinheta cobre a região da cena inteira (não só o espaço livre). */
async function expectCoversStage(page: Page, testId: VignetteId) {
  const [vignette, stage] = await Promise.all([page.getByTestId(testId).boundingBox(), sceneRegion(page).boundingBox()]);
  expect(vignette).not.toBeNull();
  expect(stage).not.toBeNull();
  for (const key of ["x", "y", "width", "height"] as const) {
    expect(Math.abs(vignette![key] - stage![key]), `a vinheta não cobre o palco em ${key}`).toBeLessThanOrEqual(1);
  }
}

/** As faixas cobertas que o holofote desconta, como a vinheta as resolve, em px. */
function vignetteInsets(page: Page, testId: VignetteId): Promise<number[]> {
  return page.getByTestId(testId).evaluate((element) => {
    const style = getComputedStyle(element);
    return ["--vignette-left", "--vignette-right", "--vignette-bottom"].map((name) =>
      Number.parseFloat(style.getPropertyValue(name)),
    );
  });
}

/** Espera o holofote parar de deslizar (as transições das faixas terminarem). */
async function waitForVignetteAtRest(page: Page, testId: VignetteId) {
  await expect
    .poll(() => page.getByTestId(testId).evaluate((element) => element.getAnimations().length))
    .toBe(0);
}

/** Atributo que a vinheta ganha quando as transições dela são congeladas (com quantas eram). */
const FROZEN = "data-e2e-congelada";

/**
 * Fecha o cartão aberto e congela no meio as transições do holofote, para a
 * captura pegar o deslize (com a vinheta parada, a página pode ser mascarada).
 * O congelamento vem do `transitionrun`, na própria página: com o WebGL por
 * software, os quadros demoram e a transição terminaria antes de um teste de
 * fora chegar.
 */
async function closeCardAndFreezeHalfway(page: Page) {
  await stageVignette(page).evaluate((element, attribute) => {
    element.addEventListener(
      "transitionrun",
      () => {
        const running = element.getAnimations();
        for (const animation of running) {
          animation.pause();
          animation.currentTime = Number(animation.effect?.getComputedTiming().duration ?? 0) / 2;
        }
        element.setAttribute(attribute, String(running.length));
      },
      { once: true },
    );
  }, FROZEN);
  await groupCard(page).getByRole("button", { name: /^Fechar / }).click();
  await expect(stageVignette(page)).toHaveAttribute(FROZEN, /^[1-9]/);
}

async function finishVignetteTransitions(page: Page) {
  await stageVignette(page).evaluate((element, attribute) => {
    for (const animation of element.getAnimations()) animation.finish();
    element.removeAttribute(attribute);
  }, FROZEN);
}

for (const theme of ["claro", "escuro"] as const) {
  test.describe(`vinheta do palco, tema ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
      await useMediumQuality(page);
    });

    test("no editor, sem divisa com o cartão fechado, aberto e no meio da animação", async ({ page }) => {
      await gotoEditor(page);
      await expect(stageVignette(page)).toBeVisible({ timeout: 45_000 });
      await expectCoversStage(page, "vinheta-do-palco");
      await waitForVignetteAtRest(page, "vinheta-do-palco");
      await expectSeamlessVignette(page, "vinheta-do-palco", "cartão fechado");

      await openGroup(page, "PC");
      await waitForVignetteAtRest(page, "vinheta-do-palco");
      // O holofote se afastou do cartão (computador) ou da folha (celular).
      expect(Math.max(...(await vignetteInsets(page, "vinheta-do-palco")))).toBeGreaterThan(100);
      await expectCoversStage(page, "vinheta-do-palco");
      await expectSeamlessVignette(page, "vinheta-do-palco", "cartão aberto");

      await closeCardAndFreezeHalfway(page);
      try {
        await expectSeamlessVignette(page, "vinheta-do-palco", "no meio da animação");
      } finally {
        await finishVignetteTransitions(page);
      }
      await expect(groupCard(page)).toHaveCount(0);
    });

    test("no /s, sem divisa com o painel (ou a gaveta) aberto", async ({ page }) => {
      await page.goto("/s/Vitrine002");
      await expect(stageVignette(page)).toBeVisible({ timeout: 45_000 });
      await openSetupParts(page);
      await waitForVignetteAtRest(page, "vinheta-do-palco");
      expect(Math.max(...(await vignetteInsets(page, "vinheta-do-palco")))).toBeGreaterThan(100);
      await expectCoversStage(page, "vinheta-do-palco");
      await expectSeamlessVignette(page, "vinheta-do-palco", "/s");
    });

    test("no carregamento do /s, a vinheta também vai até a borda, sem divisa", async ({ page }) => {
      const release = await holdModels(page);
      try {
        await page.goto("/s/Vitrine002");
        const loading = page.getByTestId("vinheta-do-carregamento");
        await expect(loading).toBeVisible({ timeout: 45_000 });
        await expectCoversStage(page, "vinheta-do-carregamento");
        await expectSeamlessVignette(page, "vinheta-do-carregamento", "carregamento");
      } finally {
        release();
      }
    });
  });
}

test.describe("vinheta do palco com a interface cobrindo quase tudo", () => {
  test("o holofote vai para o canto livre e a vinheta continua até a borda, sem divisa (nem com o espaço livre zerado)", async ({
    page,
  }) => {
    await useMediumQuality(page);
    await gotoEditor(page);
    const vignette = stageVignette(page);
    await expect(vignette).toBeVisible({ timeout: 45_000 });
    const box = await vignette.boundingBox();
    if (!box) throw new Error("vinheta sem caixa");
    // Celular deitado com a folha aberta e além: sobra uma faixa de 60 × 40 px no canto de cima, à direita, ou nada.
    for (const free of [{ width: 60, height: 40 }, { width: 0, height: 0 }]) {
      await vignette.evaluate(
        (element, [left, bottom]) => {
          element.style.setProperty("--stage-inset-left", `${left}px`);
          element.style.setProperty("--stage-inset-right", "0px");
          element.style.setProperty("--stage-inset-bottom", `${bottom}px`);
        },
        [box.width - free.width, box.height - free.height],
      );
      await waitForVignetteAtRest(page, "vinheta-do-palco");
      const restore = await showOnlyVignette(page, "vinheta-do-palco");
      try {
        const scan = await scanVignette(page, "vinheta-do-palco");
        const where = `espaço livre de ${free.width} × ${free.height}`;
        expect(scan.step, `salto de ${scan.step} níveis em ${scan.stepAt} (${where})`).toBeLessThanOrEqual(MAX_STEP);
        expect(scan.brightest, `o holofote não clareia (${where})`).toBeGreaterThan(250);
        // O canto de baixo, à esquerda, o mais longe do holofote, fica com a cor cheia.
        expect(scan.brightest - scan.corners[2]!, `o canto de baixo sem vinheta (${where})`).toBeGreaterThan(
          MIN_CORNER_DROP,
        );
      } finally {
        await restore();
      }
    }
  });
});
