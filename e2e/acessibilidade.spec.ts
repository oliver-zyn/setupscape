import { expect, test } from "./fixtures";
import { sceneRegion, setupPanel, waitForSceneDrawn } from "./helpers";

const MAX_TABS = 30;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test.describe("acessibilidade básica", () => {
  test("o editor chega por teclado ao primeiro marcador e abre o painel com Enter", async ({ page }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const firstMarker = sceneRegion(page).getByRole("button", { name: /^Adicionar / }).first();
    await expect(firstMarker).toBeVisible();

    let reached = false;
    for (let presses = 0; presses < MAX_TABS && !reached; presses += 1) {
      await page.keyboard.press("Tab");
      reached = await firstMarker.evaluate((element) => element === document.activeElement);
    }
    expect(reached, `o primeiro marcador não recebeu foco em ${MAX_TABS} Tabs`).toBe(true);
    await expect(firstMarker).toBeFocused();

    const group = ((await firstMarker.getAttribute("aria-label")) ?? (await firstMarker.innerText()))
      .replace(/^Adicionar /, "")
      .trim();
    await page.keyboard.press("Enter");
    const status = setupPanel(page).getByRole("status").first();
    await expect(status).toHaveText(new RegExp(`Painel mostrando: ${escapeRegExp(group)}`, "i"));
  });
});
