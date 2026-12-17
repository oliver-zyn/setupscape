import type { Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addPiece, gotoEditor, groupCard, openMoreOptions, partsList, piece, saveSetup, waitForSceneDrawn } from "./helpers";

/** Ultrawide curvo de 34" (`monitor_ultrawide_curved`). */
const ULTRAWIDE_CURVED = {
  group: "Monitor",
  add: "Adicionar monitor",
  piece: "Monitor",
  options: { "Formato do monitor": "Ultrawide curvo" },
} as const;

/** Gabinete torre média panorâmico (`case_panoramic`). */
const PANORAMIC_CASE = {
  group: "PC",
  add: "Adicionar PC",
  piece: "Gabinete",
  options: { "Tamanho e estilo do gabinete": "Panorâmico" },
} as const;

/** O próximo pedido do GLB de um modelo do manifesto (o arquivo tem o nome do id). */
function modelRequest(page: Page, id: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${id}.glb`), {
    timeout: 60_000,
  });
}

test.describe("famílias de monitor e gabinete", () => {
  test("ultrawide curvo e gabinete panorâmico chegam à cena e ao link salvo", async ({ page, context }) => {
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    const monitorModel = modelRequest(page, "monitor_ultrawide_curved");
    await addPiece(page, ULTRAWIDE_CURVED);
    await monitorModel;
    // O ultrawide só fica deitado: a orientação, que não se aplica, nem aparece.
    const monitor = piece(groupCard(page), "Monitor");
    await openMoreOptions(monitor);
    await expect(monitor.getByRole("radiogroup", { name: "Suporte do monitor" })).toBeVisible();
    await expect(monitor.getByRole("radiogroup", { name: "Orientação do monitor" })).toHaveCount(0);

    const caseModel = modelRequest(page, "case_panoramic");
    await addPiece(page, PANORAMIC_CASE);
    await caseModel;
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória da página: a cena pede os
    // mesmos modelos de família e a lista traz as duas peças.
    const viewer = await context.newPage();
    const models = Promise.all([
      modelRequest(viewer, "monitor_ultrawide_curved"),
      modelRequest(viewer, "case_panoramic"),
    ]);
    await viewer.goto(page.url());
    await models;
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    expect(parts).toContain('Monitor ultrawide curvo de 34" preto');
    expect(parts).toContain("Gabinete panorâmico preto");
    await viewer.close();
  });
});
