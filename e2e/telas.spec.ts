import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openGroupByMarker, pickProduct, saveSetup, setupPanel, waitForSceneDrawn } from "./helpers";

/** Monitor 27" 16:9 plano do catálogo (`monitor_27_flat`): vai para retrato. */
const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GN950",
};

/** O grupo de rádio do papel de parede de um monitor ("Tela do monitor", "Tela do monitor 2"). */
function screenGroup(page: Page, name: string): Locator {
  return setupPanel(page).getByRole("group", { name, exact: true });
}

test.describe("papel de parede nas telas", () => {
  test("floresta no monitor 1, galáxia no 2 em retrato, e o link salvo mantém os dois", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);

    // Pelo teclado: Tab entra no escolhido (Padrão) e a seta passa para Floresta.
    const single = screenGroup(page, "Tela do monitor");
    const standard = single.getByRole("radio", { name: "Padrão", exact: true });
    await expect(standard).toBeChecked();
    await standard.focus();
    await page.keyboard.press("ArrowRight");
    await expect(single.getByRole("radio", { name: "Floresta", exact: true })).toBeChecked();

    // O segundo monitor começa como cópia do primeiro (com a floresta); vira retrato com a galáxia.
    const panel = setupPanel(page);
    await panel.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const second = screenGroup(page, "Tela do monitor 2");
    await expect(second.getByRole("radio", { name: "Floresta", exact: true })).toBeChecked();
    await panel
      .getByRole("group", { name: "Orientação do monitor 2" })
      .getByRole("radio", { name: "Retrato" })
      .check();
    await second.getByRole("radio", { name: "Galáxia", exact: true }).check();
    await expect(second.getByRole("radio", { name: "Galáxia", exact: true })).toBeChecked();
    await expect(
      screenGroup(page, "Tela do monitor 1").getByRole("radio", { name: "Floresta", exact: true }),
    ).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova: "Montar o meu" leva as duas telas para o editor.
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openGroupByMarker(viewer, /^Monitor: /);
    await expect(
      screenGroup(viewer, "Tela do monitor 1").getByRole("radio", { name: "Floresta", exact: true }),
    ).toBeChecked();
    await expect(
      screenGroup(viewer, "Tela do monitor 2").getByRole("radio", { name: "Galáxia", exact: true }),
    ).toBeChecked();
    await expect(
      setupPanel(viewer)
        .getByRole("group", { name: "Orientação do monitor 2" })
        .getByRole("radio", { name: "Retrato" }),
    ).toBeChecked();
    await viewer.close();
  });

  test("no celular, a tela fica na gaveta e volta ao padrão", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);

    const group = screenGroup(page, "Tela do monitor");
    await expect(group.getByRole("radio", { name: "Padrão", exact: true })).toBeChecked();
    await group.getByRole("radio", { name: "Jogo", exact: true }).check();
    await expect(group.getByRole("radio", { name: "Jogo", exact: true })).toBeChecked();
    await waitForSceneDrawn(page);
    await group.getByRole("radio", { name: "Padrão", exact: true }).check();
    await expect(group.getByRole("radio", { name: "Padrão", exact: true })).toBeChecked();
  });
});
