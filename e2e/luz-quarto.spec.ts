import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPanel, pickProduct, saveSetup, waitForSceneDrawn } from "./helpers";

/** Uma peça qualquer: o link só é criado com pelo menos uma. */
const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GR75Q",
};

/** O grupo "Cor da luz do quarto", na seção QUARTO do painel da cena. */
function roomLightGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Cor da luz do quarto", exact: true });
}

function intensitySlider(page: Page): Locator {
  return page.getByRole("slider", { name: "Intensidade", exact: true });
}

test.describe("luz colorida do quarto", () => {
  test("roxo e intensidade pelo teclado, e o link salvo mantém a escolha", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);
    await openPanel(page, "Cena");

    const group = roomLightGroup(page);
    await expect(group.getByRole("button", { name: "Sem luz colorida" })).toHaveAttribute("aria-pressed", "true");
    await expect(intensitySlider(page)).toHaveCount(0);

    await group.getByRole("button", { name: "Roxo", exact: true }).click();
    await expect(group.getByRole("button", { name: "Roxo", exact: true })).toHaveAttribute("aria-pressed", "true");
    const slider = intensitySlider(page);
    await expect(slider).toHaveAttribute("aria-valuetext", "70%");

    // Pelo teclado: duas setas para a direita, de 5 em 5.
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue("80");
    await expect(slider).toHaveAttribute("aria-valuetext", "80%");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova: a cena abre e, em "Montar o meu", o painel mostra o roxo a 80%.
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Cena");
    await expect(roomLightGroup(viewer).getByRole("button", { name: "Roxo", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(intensitySlider(viewer)).toHaveValue("80");
    await viewer.close();
  });

  test("no celular, a cor da luz do quarto fica na gaveta da cena", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    const roxo = roomLightGroup(page).getByRole("button", { name: "Roxo", exact: true });
    await roxo.scrollIntoViewIfNeeded();
    await roxo.tap();
    await expect(roxo).toHaveAttribute("aria-pressed", "true");
    const slider = intensitySlider(page);
    await slider.scrollIntoViewIfNeeded();
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute("aria-valuetext", "70%");

    await roomLightGroup(page).getByRole("button", { name: "Sem luz colorida" }).tap();
    await expect(slider).toHaveCount(0);
    await waitForSceneDrawn(page);
  });
});
