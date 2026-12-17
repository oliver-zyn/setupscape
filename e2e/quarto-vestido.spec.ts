import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addDecoration,
  decorationAdder,
  gotoEditor,
  openGroup,
  openRow,
  optionRadio,
  partsList,
  rowButton,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

/** O próximo pedido de um GLB. */
function modelRequest(page: Page, file: string): Promise<Request> {
  return page.waitForRequest((request) => new URL(request.url()).pathname.endsWith(`/${file}`), { timeout: 60_000 });
}

/** Escolhe a cor `swatch` na linha aberta (`colors` é o nome dito do grupo, "Cor do tapete felpudo"). */
async function chooseColor(card: Locator, colors: string, swatch: string): Promise<void> {
  const radio = optionRadio(card, colors, swatch);
  await radio.click();
  await expect(radio).toBeChecked();
}

/** Põe a decoração e confere que a linha dela entrou, aberta, com o nome `name`. */
async function addNamed(page: Page, type: string, name: string): Promise<Locator> {
  const card = await addDecoration(page, type);
  await expect(rowButton(card, name)).toHaveAttribute("aria-expanded", "true");
  // As peças do quarto dizem o nome em minúsculas ("Remover tapete felpudo"); os extras, como na linha.
  await expect(card.getByRole("button", { name: new RegExp(`^Remover ${name}$`, "i") })).toBeVisible();
  return card;
}

test.describe("quarto vestido", () => {
  test("tapete, banquinho e painel ripado com cores, apanhador e projetor; o link mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(300_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    let card = await addNamed(page, "Tapete felpudo", "Tapete felpudo");
    await chooseColor(card, "Cor do tapete felpudo", "Vermelho");
    // Pelo teclado: o foco no botão de pôr e a barra de espaço.
    const stool = decorationAdder(card).getByRole("button", { name: "Banquinho", exact: true });
    await stool.focus();
    await page.keyboard.press("Space");
    await expect(rowButton(card, "Banquinho")).toHaveAttribute("aria-expanded", "true");
    await chooseColor(card, "Cor do banquinho", "Azul");
    card = await addNamed(page, "Painel ripado", "Painel ripado");
    await chooseColor(card, "Cor do painel ripado", "Preto");
    // Os três cabem na cena: nenhuma linha diz que não aparece.
    await expect(card.getByText("não aparece.", { exact: false })).toHaveCount(0);
    await expect(card.getByRole("button", { name: /Não aparece na cena/ })).toHaveCount(0);
    // Já na cena, saem da lista de pôr.
    for (const name of ["Tapete felpudo", "Banquinho", "Painel ripado"]) {
      await expect(decorationAdder(card).getByRole("button", { name, exact: true })).toHaveCount(0);
    }

    await waitForSceneDrawn(page);
    await addNamed(page, "Apanhador de sonhos", "Apanhador de sonhos de madeira");
    await addNamed(page, "Projetor de estrelas", "Projetor de estrelas preto");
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
      "Apanhador de sonhos de madeira",
      "Projetor de estrelas preto",
    ]) {
      expect(parts).toContain(name);
    }

    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const copy = await openGroup(viewer, "Decoração");
    for (const name of [
      "Tapete felpudo",
      "Banquinho",
      "Painel ripado",
      "Apanhador de sonhos de madeira",
      "Projetor de estrelas preto",
    ]) {
      await expect(rowButton(copy, name)).toHaveCount(1);
    }
    await openRow(copy, "Tapete felpudo");
    await expect(optionRadio(copy, "Cor do tapete felpudo", "Vermelho")).toBeChecked();
    await viewer.close();
  });

  test("no celular, a decoração do quarto fica na folha da Decoração", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    const model = modelRequest(page, "rug_fluffy.glb");
    const card = await addNamed(page, "Tapete felpudo", "Tapete felpudo");
    await model;
    const colors = card.getByRole("radiogroup", { name: "Cor do tapete felpudo", exact: true });
    await colors.scrollIntoViewIfNeeded();
    await expect(colors).toBeVisible();

    const remove = card.getByRole("button", { name: "Remover tapete felpudo", exact: true });
    await remove.scrollIntoViewIfNeeded();
    await remove.tap();
    await expect(rowButton(card, "Tapete felpudo")).toHaveCount(0);
    await expect(colors).toHaveCount(0);
    await expect(decorationAdder(card).getByRole("button", { name: "Tapete felpudo", exact: true })).toBeVisible();
    await waitForSceneDrawn(page);
  });
});
