import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPanel, partsList, pickProduct, saveSetup, waitForSceneDrawn } from "./helpers";

const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GR75Q",
};

/** O grupo "Fitas de LED", na seção QUARTO do painel da cena. */
function stripsGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Fitas de LED", exact: true });
}

function stripSwitch(page: Page, name: "Sob a mesa" | "Atrás do monitor"): Locator {
  return stripsGroup(page).getByRole("switch", { name, exact: true });
}

function stripColorGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Cor das fitas", exact: true });
}

/** O próximo pedido do GLB da fita. */
function stripModelRequest(page: Page): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/led_strip.glb"), {
    timeout: 60_000,
  });
}

test.describe("fitas de LED", () => {
  test("sob a mesa e atrás do monitor, com cor própria, e o link salvo mantém as fitas", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    // Sem monitor, a fita de trás dele fica bloqueada, com o motivo em texto: clicar não liga.
    await expect(stripSwitch(page, "Atrás do monitor")).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("Sem monitor na cena: escolha um monitor para acender a fita atrás dele.")).toBeVisible();
    // Bloqueado continua focável; a barra de espaço não muda nada.
    await stripSwitch(page, "Atrás do monitor").focus();
    await page.keyboard.press("Space");
    await expect(stripSwitch(page, "Atrás do monitor")).not.toBeChecked();
    await expect(stripColorGroup(page)).toHaveCount(0);

    await pickProduct(page, MONITOR);
    await openPanel(page, "Cena");
    await expect(stripSwitch(page, "Atrás do monitor")).not.toHaveAttribute("aria-disabled", "true");
    await expect(stripColorGroup(page)).toHaveCount(0);

    const model = stripModelRequest(page);
    await stripSwitch(page, "Sob a mesa").check();
    await expect(stripSwitch(page, "Sob a mesa")).toBeChecked();
    await model;
    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await stripSwitch(page, "Atrás do monitor").focus();
    await page.keyboard.press("Space");
    await expect(stripSwitch(page, "Atrás do monitor")).toBeChecked();

    const colors = stripColorGroup(page);
    await expect(colors.getByRole("button", { name: "Seguir a luz do quarto" })).toHaveAttribute("aria-pressed", "true");
    await colors.getByRole("button", { name: "Rosa", exact: true }).click();
    await expect(colors.getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute("aria-pressed", "true");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede a fita e a lista mostra a peça.
    const viewer = await context.newPage();
    const viewerModel = stripModelRequest(viewer);
    await viewer.goto(page.url());
    await viewerModel;
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Fita de LED");

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Cena");
    await expect(stripSwitch(viewer, "Sob a mesa")).toBeChecked();
    await expect(stripSwitch(viewer, "Atrás do monitor")).toBeChecked();
    await expect(stripColorGroup(viewer).getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await viewer.close();
  });

  test("no celular, as fitas ficam na gaveta da cena", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    const desk = stripSwitch(page, "Sob a mesa");
    await desk.scrollIntoViewIfNeeded();
    await expect(desk).toBeVisible();
    const model = stripModelRequest(page);
    await desk.tap();
    await expect(desk).toBeChecked();
    await model;
    const follow = stripColorGroup(page).getByRole("button", { name: "Seguir a luz do quarto" });
    await follow.scrollIntoViewIfNeeded();
    await expect(follow).toBeVisible();

    await desk.tap();
    await expect(desk).not.toBeChecked();
    await expect(stripColorGroup(page)).toHaveCount(0);
    await waitForSceneDrawn(page);
  });
});
