import { expect, test } from "./fixtures";
import { partsList, pngSize, waitForSceneDrawn } from "./helpers";

test.describe("link compartilhado", () => {
  test("um link da rodada 1 (/s/Vitrine001) continua abrindo com cena e peças", async ({ page }) => {
    const response = await page.goto("/s/Vitrine001");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const parts = await partsList(page);
    expect(parts.length).toBeGreaterThan(0);
    await expect(page.getByRole("link", { name: "Montar o meu" })).toHaveAttribute(
      "href",
      "/?base=Vitrine001",
    );
    await waitForSceneDrawn(page);
  });

  test("\"Baixar card (story)\" baixa um PNG de 1080 × 1920", async ({ page }, testInfo) => {
    await page.goto("/s/Vitrine002");
    await waitForSceneDrawn(page);
    const card = page.getByRole("region", { name: "Card para redes sociais" });

    const downloading = page.waitForEvent("download");
    await card.getByRole("button", { name: "Baixar card (story)" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    expect(await pngSize(file)).toEqual({ width: 1080, height: 1920 });
  });
});
