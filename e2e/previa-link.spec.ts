import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { saveSetup, waitForSceneDrawn } from "./helpers";

/** Um pedaço da imagem resumido: cores distintas (4 bits por canal) e luminância média. */
interface RegionStats {
  width: number;
  height: number;
  distinct: number;
  meanLuma: number;
}

/**
 * Abre a imagem do link num `<img>` da página e resume o retângulo dado
 * (a decodificação do PNG é do próprio navegador).
 */
async function ogRegion(
  page: Page,
  slug: string,
  region: { x: number; y: number; width: number; height: number },
): Promise<RegionStats> {
  return page.evaluate(
    async ({ url, region }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("sem canvas 2D");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(region.x, region.y, region.width, region.height);
      const colors = new Set<number>();
      let luma = 0;
      for (let index = 0; index < data.length; index += 4) {
        const [r, g, b] = [data[index] ?? 0, data[index + 1] ?? 0, data[index + 2] ?? 0];
        colors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
        luma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      return {
        width: image.naturalWidth,
        height: image.naturalHeight,
        distinct: colors.size,
        meanLuma: luma / (data.length / 4),
      };
    },
    { url: `/s/${slug}/opengraph-image`, region },
  );
}

/** O alto do lugar da cena (à esquerda), acima do título grande da versão só com texto. */
const SCENE_TOP = { x: 40, y: 40, width: 640, height: 260 };

test.describe("prévia do link (Open Graph)", () => {
  test("salvar manda a cena: a imagem do link novo mostra a cena à esquerda", async ({ page }) => {
    await page.goto("/?base=Vitrine002");
    await waitForSceneDrawn(page);
    await saveSetup(page, { title: "Prévia com a cena" });
    await page.waitForURL(/\/s\/[A-Za-z0-9]{10}$/, { timeout: 60_000 });
    const slug = new URL(page.url()).pathname.split("/").pop() ?? "";

    const stats = await ogRegion(page, slug, SCENE_TOP);
    expect({ width: stats.width, height: stats.height }).toEqual({ width: 1200, height: 630 });
    expect(stats.distinct, "a cena tem muitas cores").toBeGreaterThan(60);
  });

  test("setup sem imagem guardada (vitrine) e link que não existe saem no visual escuro, só com texto", async ({
    page,
  }) => {
    // Uma página leve da mesma origem, só para decodificar as imagens no navegador.
    await page.goto("/s/Vitrine002/opengraph-image");
    for (const slug of ["Vitrine002", "Zz9zZ9zZ9z"]) {
      const stats = await ogRegion(page, slug, SCENE_TOP);
      expect({ width: stats.width, height: stats.height }, slug).toEqual({ width: 1200, height: 630 });
      expect(stats.distinct, `${slug}: fundo liso`).toBeLessThan(30);
      expect(stats.meanLuma, `${slug}: fundo escuro`).toBeLessThan(40);
    }
  });
});
