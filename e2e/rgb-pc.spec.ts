import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addPiece, openGroupByMarker, saveSetup, waitForSceneDrawn } from "./helpers";

/** Torre média com frente de vidro: as ventoinhas à mostra acendem no RGB. */
const PC_CASE = {
  marker: "Adicionar PC",
  card: "Gabinete",
  options: { "Estilo do gabinete": "Frente de vidro" },
};

/** O grupo "Cor do RGB", no cartão do gabinete. */
function rgbGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Cor do RGB", exact: true });
}

function rgbButton(page: Page, name: "Padrão" | "Seguir a luz do quarto" | "Vermelho"): Locator {
  return rgbGroup(page).getByRole("button", { name, exact: true });
}

test.describe("cor do RGB do PC", () => {
  test("vermelho chega ao link salvo e ao Montar o meu; seguir a luz do quarto e voltar ao padrão", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    // Sem gabinete, não há o que acender.
    await expect(rgbGroup(page)).toHaveCount(0);

    await addPiece(page, PC_CASE);
    await expect(rgbButton(page, "Padrão")).toHaveAttribute("aria-pressed", "true");
    await expect(rgbButton(page, "Seguir a luz do quarto")).toHaveAttribute("aria-pressed", "false");

    // Pelo teclado: o foco no botão e Enter.
    await rgbButton(page, "Seguir a luz do quarto").focus();
    await page.keyboard.press("Enter");
    await expect(rgbButton(page, "Seguir a luz do quarto")).toHaveAttribute("aria-pressed", "true");
    await expect(rgbButton(page, "Padrão")).toHaveAttribute("aria-pressed", "false");

    await rgbButton(page, "Vermelho").click();
    await expect(rgbButton(page, "Vermelho")).toHaveAttribute("aria-pressed", "true");
    await expect(rgbButton(page, "Seguir a luz do quarto")).toHaveAttribute("aria-pressed", "false");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openGroupByMarker(viewer, /^PC: /);
    await expect(rgbButton(viewer, "Vermelho")).toHaveAttribute("aria-pressed", "true");
    await expect(rgbButton(viewer, "Padrão")).toHaveAttribute("aria-pressed", "false");

    await rgbButton(viewer, "Seguir a luz do quarto").click();
    await expect(rgbButton(viewer, "Seguir a luz do quarto")).toHaveAttribute("aria-pressed", "true");
    await expect(rgbButton(viewer, "Vermelho")).toHaveAttribute("aria-pressed", "false");
    await rgbButton(viewer, "Padrão").click();
    await expect(rgbButton(viewer, "Padrão")).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(viewer);
    await viewer.close();
  });

  test("no celular, a cor do RGB fica no cartão do gabinete, na gaveta", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const red = rgbButton(page, "Vermelho");
    await red.scrollIntoViewIfNeeded();
    await expect(red).toBeVisible();
    await red.tap();
    await expect(red).toHaveAttribute("aria-pressed", "true");
    const follow = rgbButton(page, "Seguir a luz do quarto");
    await follow.scrollIntoViewIfNeeded();
    await follow.tap();
    await expect(follow).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(page);
  });
});
