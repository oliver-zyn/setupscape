import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addPiece, openGroupByMarker, openPanel, saveSetup, waitForSceneDrawn } from "./helpers";

/** Torre média com frente de malha (`case_mid_mesh`). */
const PC_CASE = {
  marker: "Adicionar PC",
  card: "Gabinete",
  options: { "Estilo do gabinete": "Frente de malha" },
};

/** Ultrawide curvo de 34": largo demais para o gabinete caber ao lado na mesa de 120 cm. */
const ULTRAWIDE = {
  marker: "Adicionar monitor",
  card: "Monitor",
  options: { "Formato do monitor": "Ultrawide curvo" },
};

function positionGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Posição do gabinete", exact: true });
}

function drawerGroup(page: Page): Locator {
  return page.getByRole("group", { name: "Lado do gaveteiro", exact: true });
}

/** Na seção MESA do painel da cena: a mesa com gaveteiro e o gaveteiro à direita. */
async function drawersOnRight(page: Page): Promise<void> {
  const panel = await openPanel(page, "Cena");
  await expect(drawerGroup(page)).toHaveCount(0);
  const desk = panel.getByRole("group", { name: "Modelo da mesa" });
  await desk.getByRole("radio", { name: "120 × 60 cm com gaveteiro", exact: true }).check();
  const right = drawerGroup(page).getByRole("radio", { name: "Direita", exact: true });
  await expect(drawerGroup(page).getByRole("radio", { name: "Esquerda", exact: true })).toBeChecked();
  await right.check();
  await expect(right).toBeChecked();
}

test.describe("posição do gabinete e lado do gaveteiro", () => {
  test("gaveteiro à direita e gabinete na mesa, à esquerda, chegam ao link salvo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await drawersOnRight(page);
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const position = positionGroup(page);
    await expect(position.getByRole("radio", { name: "Automático", exact: true })).toBeChecked();
    const left = position.getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    await expect(left).not.toHaveAttribute("aria-disabled", "true");
    await left.check();
    await expect(left).toBeChecked();
    // Pelo teclado: as setas andam entre as opções do grupo.
    await page.keyboard.press("ArrowLeft");
    await expect(position.getByRole("radio", { name: "Na mesa, à direita", exact: true })).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(left).toBeChecked();
    await expect(position.getByRole("status")).toHaveText("");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Cena");
    await expect(drawerGroup(viewer).getByRole("radio", { name: "Direita", exact: true })).toBeChecked();
    await openGroupByMarker(viewer, /^PC: /);
    await expect(positionGroup(viewer).getByRole("radio", { name: "Na mesa, à esquerda", exact: true })).toBeChecked();
    await viewer.close();
  });

  test("a posição que não cabe fica bloqueada com o motivo, e a escolhida que deixa de caber avisa", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const position = positionGroup(page);
    const left = position.getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    await left.check();
    await expect(left).toBeChecked();

    await addPiece(page, ULTRAWIDE);
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^PC: /);
    // A escolha gravada continua marcada, e o aviso diz que o gabinete foi para o automático.
    await expect(left).toBeChecked();
    await expect(position.getByRole("status")).toContainText("ficou no automático");
    const right = position.getByRole("radio", { name: "Na mesa, à direita", exact: true });
    await expect(right).toHaveAttribute("aria-disabled", "true");
    await expect(position.getByText("Não cabe à direita: encosta no monitor ou no braço.")).toBeVisible();
    // Cada opção bloqueada é descrita só pelo motivo dela.
    await expect(right).toHaveAccessibleDescription("Não cabe à direita: encosta no monitor ou no braço.");
    // Bloqueada continua focável; clicar não muda nada.
    await right.click({ force: true });
    await expect(left).toBeChecked();
    await expect(right).not.toBeChecked();

    // Automático e chão sempre cabem.
    await position.getByRole("radio", { name: "Automático", exact: true }).check();
    await expect(position.getByRole("status")).toHaveText("");
    await expect(left).toHaveAttribute("aria-disabled", "true");
    await expect(position.getByText("Não cabe à esquerda: encosta no monitor ou no braço.")).toBeVisible();
    await expect(left).toHaveAccessibleDescription("Não cabe à esquerda: encosta no monitor ou no braço.");
    await expect(right).toHaveAccessibleDescription("Não cabe à direita: encosta no monitor ou no braço.");
  });

  test("no celular, a posição e o lado do gaveteiro ficam na gaveta", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await drawersOnRight(page);

    await addPiece(page, PC_CASE);
    const left = positionGroup(page).getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    await left.scrollIntoViewIfNeeded();
    await expect(left).toBeVisible();
    await left.check();
    await expect(left).toBeChecked();
    await waitForSceneDrawn(page);
  });
});
