import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addPiece, openGroupByMarker, saveSetup, setupPanel, waitForSceneDrawn } from "./helpers";

/** O teclado padrão: completo (`keyboard_full`). */
const KEYBOARD = { marker: "Adicionar teclado e mouse", card: "Teclado" };

function formatGroup(page: Page) {
  return setupPanel(page)
    .getByRole("region", { name: "Teclado", exact: true })
    .getByRole("group", { name: "Formato do teclado", exact: true });
}

test.describe("formato do teclado", () => {
  test("o teclado entra completo, vira 60%, e o link salvo guarda o formato", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await addPiece(page, KEYBOARD);

    const formats = formatGroup(page);
    const full = formats.getByRole("radio", { name: "Completo", exact: true });
    const ninetySix = formats.getByRole("radio", { name: "96%", exact: true });
    const sixty = formats.getByRole("radio", { name: "60%", exact: true });
    await expect(full).toBeChecked();
    await expect(formats.getByRole("radio")).toHaveCount(6);

    // As setas passam de uma pílula para a outra, como num grupo de rádios.
    await full.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(ninetySix).toBeFocused();
    await expect(ninetySix).toBeChecked();
    await expect(full).not.toBeChecked();
    await sixty.check();
    await expect(sixty).toBeChecked();
    await expect(setupPanel(page).getByRole("region", { name: "Teclado", exact: true })).toContainText("Teclado 60% preto");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    await waitForSceneDrawn(page);
    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);

    await openGroupByMarker(page, /^Teclado e mouse: /);
    const reopened = formatGroup(page);
    await expect(reopened.getByRole("radio", { name: "60%", exact: true })).toBeChecked();
    await expect(reopened.getByRole("radio", { name: "Completo", exact: true })).not.toBeChecked();

    // Voltar para o completo.
    await reopened.getByRole("radio", { name: "Completo", exact: true }).check();
    await expect(reopened.getByRole("radio", { name: "60%", exact: true })).not.toBeChecked();
  });
});
