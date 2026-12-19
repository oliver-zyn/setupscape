import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addDecoration,
  addPiece,
  chooseOption,
  closeGroup,
  gotoEditor,
  groupCard,
  openGroup,
  partsList,
  piece,
  pieceName,
  rowButton,
  saveSetup,
  sceneRegion,
  waitForSceneDrawn,
  type GroupLabel,
} from "./helpers";

/** Peças dos dois fluxos: a doca abre o grupo, o botão de pôr põe a peça e as opções a ajustam. */
const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;
const KEYBOARD = {
  group: "Periféricos",
  add: "Adicionar teclado",
  piece: "Teclado",
  options: { "Formato do teclado": "TKL" },
} as const;
const CHAIR = {
  group: "Cadeira",
  add: "Adicionar cadeira",
  piece: "Cadeira",
  options: { "Tipo de cadeira": "Ergonômica" },
} as const;

/** Os nomes das peças no cartão de um grupo, na ordem dele (abre o grupo pela doca). */
async function groupPieceNames(page: Page, group: GroupLabel): Promise<string[]> {
  const card = await openGroup(page, group);
  const names: string[] = [];
  for (const region of await card.getByRole("region").all()) {
    names.push((await pieceName(region).innerText()).trim());
  }
  return names;
}

test.describe("montar um setup do zero", () => {
  test("escolhe as peças pelo marcador e pelos cartões e a cena desenha", async ({ page }) => {
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    // O botão do cabeçalho abre o popover; quem fica desabilitado sem peça é o "Criar link".
    const dialog = page.getByRole("dialog", { name: "Salvar e compartilhar" });
    const save = dialog.getByRole("button", { name: "Criar link" });
    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    await expect(dialog.getByLabel("Título (opcional)")).toBeFocused();
    await expect(save).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Salvar e compartilhar" })).toBeFocused();

    // Na cena vazia, o marcador abre o grupo dele.
    await sceneRegion(page).getByRole("button", { name: "Adicionar monitor", exact: true }).click();
    await expect(groupCard(page).getByRole("heading", { level: 2, name: "Monitor", exact: true })).toBeVisible();
    const monitor = await addPiece(page, MONITOR);
    const keyboard = await addPiece(page, KEYBOARD);
    expect(keyboard).toBe("Teclado TKL preto");
    const mouse = await addPiece(page, { group: "Periféricos", add: "Adicionar mouse", piece: "Mouse" });

    const mat = await addPiece(page, {
      group: "Periféricos",
      add: "Adicionar tapete de mesa",
      piece: "Tapete de mesa",
      options: { "Tamanho do tapete": "90 por 40 centímetros", "Cor do tapete": "Preto" },
    });

    const chair = await addPiece(page, CHAIR);
    const pcCase = await addPiece(page, {
      group: "PC",
      add: "Adicionar PC",
      piece: "Gabinete",
      options: { "Tamanho e estilo do gabinete": "Malha" },
    });
    expect(pcCase).toBe("Gabinete torre média preto com frente de malha");
    // O PC novo já vem com a placa de vídeo de 2 ventoinhas, na aba "Por dentro".
    const pcCard = groupCard(page);
    await pcCard.getByRole("tab", { name: "Por dentro", exact: true }).click();
    await expect(rowButton(pcCard, "Placa de vídeo")).toContainText("Placa de vídeo preta com 2 ventoinhas");
    await pcCard.getByRole("tab", { name: "Por fora", exact: true }).click();
    await expect(piece(pcCard, "Gabinete")).toBeVisible();

    // A decoração entra pela lista do grupo; a linha dela abre com o tipo.
    const decor = await addDecoration(page, "Planta");
    await chooseOption(decor, "Tipo de Planta pequena em vaso branco", "Pequena");
    const plantName = "Planta pequena em vaso branco";
    await expect(rowButton(decor, plantName)).toBeVisible();
    await closeGroup(page);

    // Cada grupo mostra as peças dele pelo nome.
    expect(await groupPieceNames(page, "Monitor")).toEqual([monitor]);
    expect(await groupPieceNames(page, "Periféricos")).toEqual([keyboard, mouse, mat]);
    expect(await groupPieceNames(page, "Cadeira")).toEqual([chair]);
    expect(await groupPieceNames(page, "PC")).toEqual([pcCase]);
    expect(mat).toBe("Desk mat de 90 × 40 cm preto");

    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    await expect(save).toBeEnabled();
    await waitForSceneDrawn(page);
  });
});

test.describe("salvar e abrir o link", () => {
  test("salva sem conta, com título, abre o /s e o \"Montar o meu\" traz as mesmas peças", async ({ page, context }) => {
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const names: string[] = [];
    for (const added of [MONITOR, KEYBOARD, CHAIR]) names.push(await addPiece(page, added));
    const groups: GroupLabel[] = ["Monitor", "Periféricos", "Cadeira"];
    const before: string[][] = [];
    for (const group of groups) before.push(await groupPieceNames(page, group));

    // Sem conta: o cabeçalho não tem "Entrar", e o diálogo avisa que o link é permanente.
    await expect(page.getByRole("banner").getByText(/Entrar|Meus setups/)).toHaveCount(0);
    const title = `Teste e2e ${Date.now().toString(36)}`;
    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    const dialog = page.getByRole("dialog", { name: "Salvar e compartilhar" });
    await expect(dialog.getByText("O link não expira. Guarde-o: quem tiver o link vê o setup.")).toBeVisible();
    await dialog.getByLabel("Título (opcional)").fill(title);
    await dialog.getByRole("button", { name: "Criar link" }).click();
    await page.waitForURL(/\/s\/[A-Za-z0-9]{10}$/);
    const firstUrl = page.url();
    expect(await context.cookies(), "o site não grava cookie").toEqual([]);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(new RegExp(title));
    const parts = await partsList(page);
    for (const name of names) expect(parts.join("\n")).toContain(name);
    await waitForSceneDrawn(page);

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    const after: string[][] = [];
    for (const group of groups) after.push(await groupPieceNames(page, group));
    expect(after).toEqual(before);

    // Salvar a cópia sem mudar nada gera outro link com a mesma lista de peças.
    await saveSetup(page);
    await page.waitForURL((url) => /\/s\/[A-Za-z0-9]+$/.test(url.pathname) && url.href !== firstUrl);
    expect(await partsList(page)).toEqual(parts);
  });
});
