import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  openGroupByMarker,
  openPanel,
  partPicker,
  partsList,
  saveSetup,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

type DecorSwitch = "Tapete felpudo" | "Banquinho sob a mesa" | "Painel ripado";

/** O grupo "Decoração", na seção QUARTO do painel da cena. */
function decorGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Decoração", exact: true });
}

function decorSwitch(page: Page, name: DecorSwitch): Locator {
  return decorGroup(page).getByRole("switch", { name, exact: true });
}

function colorGroup(page: Page, legend: string): Locator {
  return decorGroup(page).getByRole("group", { name: legend, exact: true });
}

/** O cartão "Extras" do painel de peças. */
function extrasCard(page: Page): Locator {
  return setupPanel(page).getByRole("region", { name: "Extras", exact: true });
}

/** O próximo pedido de um GLB. */
function modelRequest(page: Page, file: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${file}`), { timeout: 60_000 });
}

/** Põe o extra `name` da aba `tab` e confere que ele entrou na lista do cartão. */
async function addExtra(page: Page, tab: string, name: string): Promise<void> {
  await extrasCard(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
  const picker = partPicker(page, "Adicionar extra");
  await picker.getByRole("tab", { name: tab, exact: true }).click();
  await expect(picker.getByRole("tabpanel", { name: tab }).getByRole("list").first()).toBeVisible();
  await picker.getByRole("searchbox").fill(name);
  const result = picker.getByRole("list").first().getByRole("button", { name }).first();
  await expect(result).toBeVisible();
  const expanded = await result.getAttribute("aria-expanded");
  await result.click();
  if (expanded !== null) {
    await picker.getByRole("list", { name: /^Opções de / }).getByRole("button", { name }).click();
  }
  await expect(picker).toBeHidden();
  await expect(extrasCard(page).getByRole("button", { name: `Remover ${name}`, exact: true })).toBeVisible();
}

/** Liga a peça da decoração e escolhe a cor `swatch`. */
async function turnOn(page: Page, name: DecorSwitch, legend: string, swatch: string): Promise<void> {
  await decorSwitch(page, name).check();
  await expect(decorSwitch(page, name)).toBeChecked();
  const colors = colorGroup(page, legend);
  await colors.getByRole("button", { name: swatch, exact: true }).click();
  await expect(colors.getByRole("button", { name: swatch, exact: true })).toHaveAttribute("aria-pressed", "true");
}

test.describe("quarto vestido", () => {
  test("tapete, banquinho e painel ripado com cores, apanhador e projetor; o link mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(300_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    await turnOn(page, "Tapete felpudo", "Cor do tapete felpudo", "Rosa");
    // Pelo teclado: o foco no interruptor e a barra de espaço.
    await decorSwitch(page, "Banquinho sob a mesa").focus();
    await page.keyboard.press("Space");
    await expect(decorSwitch(page, "Banquinho sob a mesa")).toBeChecked();
    await colorGroup(page, "Cor do banquinho").getByRole("button", { name: "Azul", exact: true }).click();
    await turnOn(page, "Painel ripado", "Cor do painel ripado", "Preto");
    await expect(page.getByText("não aparece.", { exact: false })).toHaveCount(0);

    await openPanel(page, "Peças");
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^Adicionar extra/);
    await addExtra(page, "Apanhador de sonhos", "Apanhador de sonhos lilás");
    await addExtra(page, "Projetor de estrelas", "Projetor de estrelas branco");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    // O link numa aba nova, sem os modelos na memória: a cena pede os cinco modelos e a lista mostra as peças.
    const viewer = await context.newPage();
    const models = ["rug_fluffy.glb", "stool.glb", "slat_panel.glb", "dreamcatcher.glb", "star_projector.glb"].map(
      (file) => modelRequest(viewer, file),
    );
    await viewer.goto(page.url());
    await Promise.all(models);
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    for (const name of [
      "Tapete felpudo",
      "Banquinho",
      "Painel ripado",
      "Apanhador de sonhos lilás",
      "Projetor de estrelas branco",
    ]) {
      expect(parts).toContain(name);
    }

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Cena");
    for (const name of ["Tapete felpudo", "Banquinho sob a mesa", "Painel ripado"] as const) {
      await expect(decorSwitch(viewer, name)).toBeChecked();
    }
    await expect(colorGroup(viewer, "Cor do tapete felpudo").getByRole("button", { name: "Rosa", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await viewer.close();
  });

  test("no celular, a decoração fica na gaveta da cena", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");

    const rug = decorSwitch(page, "Tapete felpudo");
    await rug.scrollIntoViewIfNeeded();
    await expect(rug).toBeVisible();
    const model = modelRequest(page, "rug_fluffy.glb");
    await rug.tap();
    await expect(rug).toBeChecked();
    await model;
    const colors = colorGroup(page, "Cor do tapete felpudo");
    await colors.scrollIntoViewIfNeeded();
    await expect(colors).toBeVisible();

    await rug.scrollIntoViewIfNeeded();
    await rug.tap();
    await expect(rug).not.toBeChecked();
    await expect(colors).toHaveCount(0);
    await waitForSceneDrawn(page);
  });
});
