import { expect, test } from "./fixtures";
import { extraPicker, sceneRegion, setupPanel, waitForSceneDrawn } from "./helpers";

const MAX_TABS = 30;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test.describe("acessibilidade básica", () => {
  test("o editor chega por teclado ao primeiro marcador e abre o grupo com Enter, sem tirar o foco dele", async ({
    page,
  }) => {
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
    // O grupo abre no painel com "Adicionar" e as opções; o foco continua no marcador.
    const status = setupPanel(page).getByRole("status").first();
    await expect(status).toHaveText(new RegExp(`Painel mostrando: ${escapeRegExp(group)}`, "i"));
    await expect(firstMarker).toBeFocused();
  });

  test("o marcador dos extras abre \"Adicionar extra\" com o foco no primeiro tipo, e o Esc devolve o foco a ele", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForSceneDrawn(page);
    const marker = sceneRegion(page).getByRole("button", { name: "Adicionar extra", exact: true });
    await marker.focus();
    await page.keyboard.press("Enter");
    const picker = extraPicker(page);
    await expect(picker.getByRole("list", { name: "Tipos de extra" }).getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(marker).toBeFocused();
  });
});
