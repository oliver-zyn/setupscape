import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { decorationAdder, dockButton, gotoEditor, groupCard, sceneRegion, waitForSceneDrawn } from "./helpers";

const MAX_TABS = 30;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Aperta Tab até `target` ter o foco (no máximo `MAX_TABS` vezes); diz se chegou. */
async function tabTo(page: Page, target: Locator): Promise<boolean> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return true;
    await page.keyboard.press("Tab");
  }
  return target.evaluate((element) => element === document.activeElement);
}

test.describe("acessibilidade básica", () => {
  test("o editor chega por teclado ao primeiro marcador e abre o grupo com Enter", async ({ page, isMobile }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const firstMarker = sceneRegion(page).getByRole("button", { name: /^Adicionar / }).first();
    await expect(firstMarker).toBeVisible();

    expect(await tabTo(page, firstMarker), `o primeiro marcador não recebeu foco em ${MAX_TABS} Tabs`).toBe(true);
    await expect(firstMarker).toBeFocused();

    const group = ((await firstMarker.getAttribute("aria-label")) ?? (await firstMarker.innerText()))
      .replace(/^Adicionar /, "")
      .trim();
    await page.keyboard.press("Enter");
    // O grupo abre no cartão, com o título dele.
    const title = groupCard(page).getByRole("heading", { level: 2, name: new RegExp(`^${escapeRegExp(group)}$`, "i") });
    await expect(title).toBeVisible();
    if (isMobile) {
      // No celular, a folha cobre metade da tela: o foco vai para o título dela.
      await expect(title).toBeFocused();
    } else {
      // No computador, o cartão fica ao lado: o foco continua no marcador.
      await expect(firstMarker).toBeFocused();
    }
  });

  test("o marcador da decoração abre o cartão; Tab chega à lista de pôr e o Esc fecha, com o foco na doca", async ({
    page,
  }) => {
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const marker = sceneRegion(page).getByRole("button", { name: "Adicionar decoração", exact: true });
    await marker.focus();
    await page.keyboard.press("Enter");
    const card = groupCard(page);
    await expect(card.getByRole("heading", { level: 2, name: "Decoração", exact: true })).toBeVisible();

    const firstType = decorationAdder(card).getByRole("button").first();
    expect(await tabTo(page, firstType), `a lista de pôr não recebeu foco em ${MAX_TABS} Tabs`).toBe(true);
    await expect(firstType).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(groupCard(page)).toHaveCount(0);
    await expect(dockButton(page, "Decoração")).toHaveAttribute("aria-expanded", "false");
    await expect(dockButton(page, "Decoração")).toBeFocused();
  });
});
