import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { pickProduct, sceneRegion, setupPanel, waitForSceneDrawn } from "./helpers";

/** Um teclado que o catálogo infere como completo. */
const KEYBOARD = {
  marker: "Adicionar teclado e mouse",
  card: "Teclado",
  chooser: "Escolher teclado",
  query: "Dark Mount",
};

function formatGroup(page: Page) {
  return setupPanel(page)
    .getByRole("region", { name: "Teclado", exact: true })
    .getByRole("radiogroup", { name: "Formato do teclado" });
}

test.describe("formato do teclado", () => {
  test("escolhe 60% num teclado completo, e o link salvo guarda o formato", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, KEYBOARD);

    const formats = formatGroup(page);
    const auto = formats.getByRole("radio", { name: "Auto: completo", exact: true });
    const sixty = formats.getByRole("radio", { name: "60%", exact: true });
    await expect(auto).toBeChecked();
    await expect(formats.getByRole("radio")).toHaveCount(7);

    // As setas passam de uma pílula para a outra, como num grupo de rádios.
    await auto.focus();
    await page.keyboard.press("ArrowRight");
    await expect(sixty).toBeFocused();
    await expect(sixty).toBeChecked();
    await expect(auto).not.toBeChecked();
    await waitForSceneDrawn(page);

    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    await waitForSceneDrawn(page);
    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);

    await sceneRegion(page).getByRole("button", { name: /^Teclado e mouse: / }).click();
    const reopened = formatGroup(page);
    await expect(reopened.getByRole("radio", { name: "60%", exact: true })).toBeChecked();
    await expect(reopened.getByRole("radio", { name: "Auto: completo", exact: true })).not.toBeChecked();

    // Voltar para o Auto tira o formato.
    await reopened.getByRole("radio", { name: "Auto: completo", exact: true }).check();
    await expect(reopened.getByRole("radio", { name: "60%", exact: true })).not.toBeChecked();
  });
});
