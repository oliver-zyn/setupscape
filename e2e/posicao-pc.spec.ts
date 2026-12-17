import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addPiece,
  chooseOption,
  gotoEditor,
  groupCard,
  openGroup,
  openMoreOptions,
  optionRadio,
  piece,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

/** Torre média com frente de malha (`case_mid_mesh`). */
const PC_CASE = {
  group: "PC",
  add: "Adicionar PC",
  piece: "Gabinete",
  options: { "Tamanho e estilo do gabinete": "Malha" },
} as const;

/** Ultrawide curvo de 34": largo demais para o gabinete caber ao lado na mesa de 120 cm. */
const ULTRAWIDE = {
  group: "Monitor",
  add: "Adicionar monitor",
  piece: "Monitor",
  options: { "Formato do monitor": "Ultrawide curvo" },
} as const;

const RIGHT_BLOCKED = "Não cabe à direita: encosta no monitor ou no braço.";
/** O aviso da escolha gravada (à esquerda) que deixou de caber. */
const LEFT_REFUSED =
  "O gabinete não cabe na mesa, à esquerda, nesta cena (encosta no monitor ou no braço) e está no chão até voltar a caber.";

/** O gabinete no cartão do PC, com o "Mais opções" (onde fica a posição) aberto. */
async function pcCaseDetails(page: Page): Promise<Locator> {
  const pcCase = piece(await openGroup(page, "PC"), "Gabinete");
  await openMoreOptions(pcCase);
  return pcCase;
}

function positionGroup(pcCase: Locator): Locator {
  return pcCase.getByRole("radiogroup", { name: "Posição do gabinete", exact: true });
}

function drawerGroup(card: Locator): Locator {
  return card.getByRole("radiogroup", { name: "Lado do gaveteiro", exact: true });
}

/** No grupo Mesa: a mesa com gaveteiro e, em "Mais opções", o gaveteiro à direita. */
async function drawersOnRight(page: Page): Promise<void> {
  const desk = await openGroup(page, "Mesa");
  await expect(desk.getByRole("button", { name: /^Mais opções/ })).toHaveCount(0);
  await chooseOption(desk, "Tipo de mesa", "Gaveteiro");
  await openMoreOptions(desk);
  await expect(optionRadio(desk, "Lado do gaveteiro", "Esquerda")).toBeChecked();
  await chooseOption(desk, "Lado do gaveteiro", "Direita");
}

test.describe("posição do gabinete e lado do gaveteiro", () => {
  test("gaveteiro à direita e gabinete na mesa, à esquerda, chegam ao link salvo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await drawersOnRight(page);
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const pcCase = await pcCaseDetails(page);
    const position = positionGroup(pcCase);
    // Sem escolha, o gabinete fica no automático: na mesa, à direita, que cabe.
    await expect(position.getByRole("radio", { name: "Na mesa, à direita", exact: true })).toBeChecked();
    const left = position.getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    await expect(left).not.toHaveAttribute("aria-disabled", "true");
    await left.click();
    await expect(left).toBeChecked();
    // Pelo teclado: as setas andam entre as opções do grupo.
    await page.keyboard.press("ArrowLeft");
    await expect(position.getByRole("radio", { name: "Na mesa, à direita", exact: true })).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(left).toBeChecked();
    await expect(pcCase.getByRole("status")).toHaveText("");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const desk = await openGroup(viewer, "Mesa");
    await openMoreOptions(desk);
    await expect(drawerGroup(desk).getByRole("radio", { name: "Direita", exact: true })).toBeChecked();
    const reopened = await pcCaseDetails(viewer);
    await expect(positionGroup(reopened).getByRole("radio", { name: "Na mesa, à esquerda", exact: true })).toBeChecked();
    await viewer.close();
  });

  test("a posição que não cabe fica bloqueada com o motivo, e a escolhida que deixa de caber avisa", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const pcCase = await pcCaseDetails(page);
    const position = positionGroup(pcCase);
    const left = position.getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    const right = position.getByRole("radio", { name: "Na mesa, à direita", exact: true });
    const floor = position.getByRole("radio", { name: "No chão", exact: true });
    await left.click();
    await expect(left).toBeChecked();

    await addPiece(page, ULTRAWIDE);
    await waitForSceneDrawn(page);
    const reopened = await pcCaseDetails(page);
    // O gabinete vai para o automático (o chão), e o aviso diz onde ele está e que a escolha volta
    // quando couber. A escolha gravada continua marcada, bloqueada; o chão fica livre para escolher.
    await expect(reopened.getByRole("status")).toContainText("está no chão até voltar a caber");
    await expect(left).toBeChecked();
    await expect(floor).not.toBeChecked();
    // A escolhida nunca fica bloqueada (o aviso diz por que não cabe); a outra posição na mesa fica.
    await expect(reopened.getByRole("status")).toContainText(LEFT_REFUSED);
    await expect(left).not.toHaveAttribute("aria-disabled", "true");
    await expect(right).toHaveAttribute("aria-disabled", "true");
    // O motivo curto fica à mostra; a opção bloqueada é descrita pela frase inteira dela.
    await expect(reopened.getByRole("paragraph").filter({ hasText: /^Não cabe nesta mesa$/ })).toBeVisible();
    await expect(right).toHaveAccessibleDescription(RIGHT_BLOCKED);
    // Com o foco na opção bloqueada, a frase inteira aparece no lugar do motivo curto.
    await right.focus();
    await expect(reopened.getByRole("paragraph").filter({ hasText: RIGHT_BLOCKED })).toBeVisible();
    // Bloqueada continua focável; clicar não muda nada.
    await right.click({ force: true });
    await expect(left).toBeChecked();
    await expect(right).not.toBeChecked();

    // O chão sempre cabe.
    await expect(floor).not.toHaveAttribute("aria-disabled", "true");

    // Sem o ultrawide, a escolha gravada volta a caber: o gabinete volta para a esquerda, sem aviso.
    const monitors = await openGroup(page, "Monitor");
    await piece(monitors, "Monitor").getByRole("button", { name: "Remover monitor", exact: true }).click();
    await waitForSceneDrawn(page);
    const fits = await pcCaseDetails(page);
    await expect(left).toBeChecked();
    await expect(fits.getByRole("status")).toHaveText("");
    await expect(left).not.toHaveAttribute("aria-disabled", "true");
    await expect(right).not.toHaveAttribute("aria-disabled", "true");
  });

  test("com a escolha que não cabe, o chão escolhido tira o aviso e fica gravado", async ({ page, isMobile }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const position = positionGroup(await pcCaseDetails(page));
    const left = position.getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    const floor = position.getByRole("radio", { name: "No chão", exact: true });
    await left.click();
    await expect(left).toBeChecked();

    await addPiece(page, ULTRAWIDE);
    await waitForSceneDrawn(page);
    const refused = await pcCaseDetails(page);
    await expect(refused.getByRole("status")).toContainText("está no chão até voltar a caber");
    await floor.click();
    await expect(floor).toBeChecked();
    await expect(left).not.toBeChecked();
    await expect(refused.getByRole("status")).toHaveText("");

    // Sem o ultrawide, o gabinete fica no chão: a escolha agora é ele.
    const monitors = await openGroup(page, "Monitor");
    await piece(monitors, "Monitor").getByRole("button", { name: "Remover monitor", exact: true }).click();
    await waitForSceneDrawn(page);
    await pcCaseDetails(page);
    await expect(floor).toBeChecked();
  });

  test("no celular, a posição e o lado do gaveteiro ficam na folha", async ({ page, isMobile }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(180_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await drawersOnRight(page);

    await addPiece(page, PC_CASE);
    const pcCase = piece(groupCard(page), "Gabinete");
    await openMoreOptions(pcCase);
    const left = positionGroup(pcCase).getByRole("radio", { name: "Na mesa, à esquerda", exact: true });
    await left.scrollIntoViewIfNeeded();
    await expect(left).toBeVisible();
    await left.tap();
    await expect(left).toBeChecked();
    await waitForSceneDrawn(page);
  });
});
