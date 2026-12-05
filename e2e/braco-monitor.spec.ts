import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  openGroupByMarker,
  partsList,
  pickProduct,
  saveSetup,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

/** Monitor 27" 16:9 plano do catálogo (`monitor_27_flat`): vai para retrato. */
const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GN950",
};

/** O próximo pedido do GLB de um modelo do manifesto (o arquivo tem o nome do id). */
function modelRequest(page: Page, id: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${id}.glb`), {
    timeout: 60_000,
  });
}

/** O grupo de rádio do suporte, um só para todos os monitores. */
function standGroup(page: Page): Locator {
  return setupPanel(page).getByRole("group", { name: "Suporte do monitor", exact: true });
}

test.describe("braço articulado de monitor", () => {
  test("um monitor no braço simples, dois no duplo, e o link salvo mantém o braço", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);

    // Pelo teclado: Tab entra no escolhido (Pé) e a seta passa para Braço.
    const stand = standGroup(page);
    const foot = stand.getByRole("radio", { name: "Pé", exact: true });
    const arm = stand.getByRole("radio", { name: "Braço", exact: true });
    await expect(foot).toBeChecked();
    const single = modelRequest(page, "monitor_arm_single");
    await foot.focus();
    await page.keyboard.press("ArrowRight");
    await expect(arm).toBeChecked();
    await single;

    // O segundo monitor herda o braço; em retrato, os dois ficam no duplo.
    const double = modelRequest(page, "monitor_arm_double");
    const panel = setupPanel(page);
    await panel.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const orientation = panel
      .getByRole("region", { name: "Monitor 2", exact: true })
      .getByRole("group", { name: "Orientação do monitor 2" });
    await orientation.getByRole("radio", { name: "Retrato" }).check();
    await expect(orientation.getByRole("radio", { name: "Retrato" })).toBeChecked();
    await double;
    await expect(standGroup(page)).toHaveCount(1);
    await expect(standGroup(page).getByRole("radio", { name: "Braço", exact: true })).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede o duplo e a lista mostra o braço.
    const viewer = await context.newPage();
    const viewerDouble = modelRequest(viewer, "monitor_arm_double");
    await viewer.goto(page.url());
    await viewerDouble;
    await waitForSceneDrawn(viewer);
    expect((await partsList(viewer)).join("\n")).toContain("Braço articulado duplo");
    await viewer.close();

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^Monitor: /);
    await expect(standGroup(page).getByRole("radio", { name: "Braço", exact: true })).toBeChecked();
  });

  test("no celular, o suporte fica na gaveta e o braço chega à cena", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await pickProduct(page, MONITOR);

    const stand = standGroup(page);
    await expect(stand.getByRole("radio", { name: "Pé", exact: true })).toBeChecked();
    const single = modelRequest(page, "monitor_arm_single");
    await stand.getByRole("radio", { name: "Braço", exact: true }).check();
    await expect(stand.getByRole("radio", { name: "Braço", exact: true })).toBeChecked();
    await single;
    await waitForSceneDrawn(page);
  });
});
