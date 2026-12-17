import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  chooseOption,
  optionRadio,
  partsList,
  pieceCard,
  pieceName,
  saveSetup,
  scenePanel,
  sceneRegion,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

const PC_CASE = { marker: "Adicionar PC", card: "Gabinete" };
const OPEN = "Ver por dentro";
const EXIT = "Sair do interior";

function openButton(page: Page): Locator {
  return pieceCard(page, "Interior").getByRole("button", { name: OPEN, exact: true });
}

function exitButton(page: Page): Locator {
  return page.getByRole("group", { name: OPEN, exact: true }).getByRole("button", { name: EXIT, exact: true });
}

/** O nome da peça num cartão do interior ("Placa de vídeo", "Cooler", "Ventoinhas"). */
async function nameIn(page: Page, card: string): Promise<string> {
  return (await pieceName(pieceCard(page, card)).innerText()).trim();
}

test.describe("Ver por dentro", () => {
  test("entra, troca placa de vídeo, cooler e ventoinhas, sai e o link guarda o interior", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await addPiece(page, PC_CASE);

    // O PC novo já vem com o interior padrão.
    expect(await nameIn(page, "Placa de vídeo")).toBe("Placa de vídeo preta com 2 ventoinhas");
    expect(await nameIn(page, "Cooler")).toBe("Cooler de torre preto");
    expect(await nameIn(page, "Memória")).toBe("2× Pente de memória preto com RGB");

    await expect(openButton(page)).toHaveAttribute("aria-pressed", "false");
    await openButton(page).click();
    await expect(openButton(page)).toHaveAttribute("aria-pressed", "true");
    await expect(exitButton(page)).toBeVisible();
    // Sem marcadores no modo do interior: a cena é só o PC.
    await expect(sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true })).toHaveCount(0);
    await expect(page.getByRole("img", { name: /^Cena 3D, por dentro do PC/ })).toBeVisible();
    await waitForSceneDrawn(page);

    // As setas giram a câmera com o palco em foco, sem sair do modo.
    await page.getByRole("img", { name: /^Cena 3D, por dentro do PC/ }).focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("+");
    await expect(exitButton(page)).toBeVisible();

    const gpu = pieceCard(page, "Placa de vídeo");
    await chooseOption(gpu, "Tipo da placa de vídeo", "3 ventoinhas");
    await expect(pieceName(gpu)).toHaveText("Placa de vídeo preta com 3 ventoinhas");
    await chooseOption(gpu, "Montagem da placa de vídeo", "Na vertical");
    await expect(pieceName(gpu)).toHaveText("Placa de vídeo preta com 3 ventoinhas, na vertical");

    const cooler = pieceCard(page, "Cooler");
    await chooseOption(cooler, "Tipo do cooler", "Water cooler");
    await expect(pieceName(cooler)).toHaveText("Water cooler preto de 360 mm na frente");
    // A torre média clássica não tem radiador no teto: a opção fica bloqueada, com o motivo.
    await expect(optionRadio(cooler, "Lugar do radiador", "Teto")).toHaveAttribute("aria-disabled", "true");
    await expect(cooler).toContainText("Este gabinete não tem lugar para radiador no teto.");

    // O radiador ocupa a frente: só sobram as ventoinhas de cima e de trás.
    const fans = pieceCard(page, "Ventoinhas");
    await expect(optionRadio(fans, "Frente (ventoinhas do gabinete)", "1")).toHaveAttribute("aria-disabled", "true");
    await expect(fans).toContainText("O radiador do water cooler ocupa a frente.");
    const before = await nameIn(page, "Ventoinhas");
    await chooseOption(fans, "Traseira (ventoinhas do gabinete)", "0");
    await expect(pieceName(fans)).not.toHaveText(before);
    await waitForSceneDrawn(page);

    // Sair devolve os marcadores e o foco a um lugar que existe.
    await exitButton(page).click();
    await expect(exitButton(page)).toHaveCount(0);
    await expect(openButton(page)).toHaveAttribute("aria-pressed", "false");
    await expect(sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true })).toBeVisible();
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

  test("V sai do interior para a mesma vista; escolher outra vista também sai", async ({ page, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await addPiece(page, PC_CASE);
    await openButton(page).click();
    await expect(exitButton(page)).toBeVisible();
    await page.getByRole("img", { name: /^Cena 3D, por dentro do PC/ }).focus();
    await page.keyboard.press("v");
    await expect(exitButton(page)).toHaveCount(0);
    await expect(page.getByRole("img", { name: /^Cena 3D: V troca a vista/ })).toBeVisible();
    const views = scenePanel(page).getByRole("group", { name: "Vista", exact: true });
    await expect(views.getByRole("radio", { name: "3/4 (três quartos)", exact: true })).toBeChecked();

    await openButton(page).click();
    await expect(exitButton(page)).toBeVisible();
    await views.getByRole("radio", { name: "Frente", exact: true }).check();
    await expect(exitButton(page)).toHaveCount(0);
  });

  test("no celular, entra pela gaveta, o botão de sair cabe na tela e a troca de cooler funciona", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await addPiece(page, PC_CASE);

    await openButton(page).click();
    const exit = exitButton(page);
    await expect(exit).toBeVisible();
    const box = await exit.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await waitForSceneDrawn(page);

    const cooler = pieceCard(page, "Cooler");
    await chooseOption(cooler, "Tipo do cooler", "Water cooler");
    await expect(pieceName(cooler)).toHaveText("Water cooler preto de 360 mm na frente");
    await chooseOption(pieceCard(page, "Placa de vídeo"), "Tipo da placa de vídeo", "Turbina");
    await expect(pieceName(pieceCard(page, "Placa de vídeo"))).toHaveText("Placa de vídeo preta de turbina");

    await exit.click();
    await expect(exitButton(page)).toHaveCount(0);
    await expect(setupPanel(page)).toBeVisible();
  });
});
