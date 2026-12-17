import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  cameraViewButton,
  chooseCameraView,
  chooseOption,
  gotoEditor,
  groupCard,
  openRow,
  optionRadio,
  partsList,
  rowButton,
  saveSetup,
  sceneRegion,
  waitForSceneDrawn,
} from "./helpers";

const PC = { group: "PC", add: "Adicionar PC", piece: "Gabinete" } as const;

/** Uma aba do cartão do PC: "Por dentro" é o modo do interior. */
function pcTab(page: Page, name: "Por fora" | "Por dentro"): Locator {
  return groupCard(page).getByRole("tablist", { name: "Partes do PC" }).getByRole("tab", { name, exact: true });
}

function interiorCanvas(page: Page): Locator {
  return page.getByRole("img", { name: /^Cena 3D, por dentro do PC/ });
}

/** O interior aberto: a aba "Por dentro" escolhida, a vista "Por dentro" na barra e a cena só com o PC. */
async function expectInside(page: Page): Promise<void> {
  await expect(pcTab(page, "Por dentro")).toHaveAttribute("aria-selected", "true");
  await expect(cameraViewButton(page, "Por dentro do PC")).toHaveAttribute("aria-pressed", "true");
  await expect(interiorCanvas(page)).toBeVisible();
  // Sem marcadores no modo do interior: a cena é só o PC.
  await expect(sceneRegion(page).getByRole("button")).toHaveCount(0);
}

/**
 * Fora do interior: a aba "Por fora", a vista `view` na barra e a cena de
 * volta ao quarto. Com peças na cena, os marcadores só aparecem com o
 * ponteiro numa peça (o caminho é a doca): não há o que conferir neles.
 */
async function expectOutside(page: Page, view: "Frente" | "3/4 (três quartos)"): Promise<void> {
  await expect(pcTab(page, "Por fora")).toHaveAttribute("aria-selected", "true");
  await expect(cameraViewButton(page, view)).toHaveAttribute("aria-pressed", "true");
  await expect(cameraViewButton(page, "Por dentro do PC")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("img", { name: /^Cena 3D: V troca a vista/ })).toBeVisible();
  await expect(interiorCanvas(page)).toHaveCount(0);
}

/** O resumo de uma linha do interior ("Placa de vídeo preta com 2 ventoinhas"), no botão dela. */
function row(page: Page, name: string): Locator {
  return rowButton(groupCard(page), name);
}

test.describe("PC por dentro", () => {
  test("entra pela aba, troca placa de vídeo, cooler e ventoinhas, sai e o link guarda o interior", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, PC);

    await expect(pcTab(page, "Por fora")).toHaveAttribute("aria-selected", "true");
    await pcTab(page, "Por dentro").click();
    await expectInside(page);
    await waitForSceneDrawn(page);

    // O PC novo já vem com o interior padrão.
    await expect(row(page, "Placa de vídeo")).toContainText("Placa de vídeo preta com 2 ventoinhas");
    await expect(row(page, "Cooler")).toContainText("Cooler de torre preto");
    await expect(row(page, "Memória")).toContainText("2× Pente de memória preto com RGB");

    // As setas giram a câmera com o palco em foco, sem sair do modo.
    await interiorCanvas(page).focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("+");
    await expectInside(page);

    const card = groupCard(page);
    await openRow(card, "Placa de vídeo");
    await chooseOption(card, "Tipo da placa de vídeo", "3 ventoinhas");
    await expect(row(page, "Placa de vídeo")).toContainText("Placa de vídeo preta com 3 ventoinhas");
    await chooseOption(card, "Montagem da placa de vídeo", "Na vertical");
    await expect(row(page, "Placa de vídeo")).toContainText("Placa de vídeo preta com 3 ventoinhas, na vertical");

    await openRow(card, "Cooler");
    await chooseOption(card, "Tipo do cooler", "Water cooler");
    await expect(row(page, "Cooler")).toContainText("Water cooler preto de 360 mm na frente");
    // A torre média clássica não tem radiador no teto: a opção fica bloqueada, com o motivo.
    const roof = optionRadio(card, "Onde fica o radiador", "Teto");
    await expect(roof).toHaveAttribute("aria-disabled", "true");
    await expect(roof).toHaveAccessibleDescription("Este gabinete não tem lugar para radiador no teto.");
    await expect(card.getByText("Sem lugar neste gabinete", { exact: true })).toBeVisible();

    // O radiador ocupa a frente: só sobram as ventoinhas de cima e de trás.
    await openRow(card, "Ventoinhas");
    const front = optionRadio(card, "Na frente (ventoinhas do gabinete)", "1");
    await expect(front).toHaveAttribute("aria-disabled", "true");
    await expect(front).toHaveAccessibleDescription("O radiador do water cooler ocupa a frente.");
    const before = (await row(page, "Ventoinhas").innerText()).trim();
    await chooseOption(card, "Atrás (ventoinhas do gabinete)", "0");
    await expect(row(page, "Ventoinhas")).not.toHaveText(before);
    await waitForSceneDrawn(page);

    // A aba "Por fora" sai: a vista de antes, os marcadores de volta e o foco num lugar que existe.
    await pcTab(page, "Por fora").click();
    await expectOutside(page, "3/4 (três quartos)");
    await expect(page.locator(":focus")).toHaveCount(1);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    const parts = (await partsList(viewer)).join("\n");
    for (const name of ["Placa de vídeo preta com 3 ventoinhas, na vertical", "Water cooler preto de 360 mm na frente"]) {
      expect(parts).toContain(name);
    }
    await viewer.close();
  });

  test("a barra da câmera entra no interior; V, outra vista e Esc saem", async ({ page, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    // Sem PC, não há "Por dentro".
    await expect(cameraViewButton(page, "Por dentro do PC")).toHaveCount(0);
    await addPiece(page, PC);

    // "Por dentro" na barra abre o PC na aba dele.
    await chooseCameraView(page, "Por dentro do PC");
    await expectInside(page);

    // V volta à vista de antes.
    await interiorCanvas(page).focus();
    await page.keyboard.press("v");
    await expectOutside(page, "3/4 (três quartos)");

    // Escolher outra vista também sai.
    await pcTab(page, "Por dentro").click();
    await expectInside(page);
    await chooseCameraView(page, "Frente");
    await expectOutside(page, "Frente");

    // O Esc também.
    await chooseCameraView(page, "Por dentro do PC");
    await expectInside(page);
    await interiorCanvas(page).focus();
    await page.keyboard.press("Escape");
    await expectOutside(page, "Frente");
  });

  test("no celular, entra pela folha, a barra da câmera cabe na tela e a troca de cooler funciona", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, PC);

    await pcTab(page, "Por dentro").tap();
    await expectInside(page);
    const inside = cameraViewButton(page, "Por dentro do PC");
    const box = await inside.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await waitForSceneDrawn(page);

    const card = groupCard(page);
    await openRow(card, "Cooler");
    await chooseOption(card, "Tipo do cooler", "Water cooler");
    await expect(row(page, "Cooler")).toContainText("Water cooler preto de 360 mm na frente");
    await openRow(card, "Placa de vídeo");
    await chooseOption(card, "Tipo da placa de vídeo", "Turbina");
    await expect(row(page, "Placa de vídeo")).toContainText("Placa de vídeo preta de turbina");

    await pcTab(page, "Por fora").tap();
    await expectOutside(page, "3/4 (três quartos)");
    await expect(groupCard(page)).toBeVisible();
  });
});
