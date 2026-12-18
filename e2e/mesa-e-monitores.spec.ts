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
  partsList,
  piece,
  pieceName,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

/** Ultrawide curvo de 34" (`monitor_ultrawide_curved`). */
const ULTRAWIDE_MONITOR = { ...MONITOR, options: { "Formato do monitor": "Ultrawide curvo" } };

/** Ultrawide curvo de 38": dois cabem lado a lado na mesa de 140 cm, não na de 120 cm. */
const WIDE_MONITOR = {
  ...MONITOR,
  options: { "Formato do monitor": "Ultrawide curvo", "Tamanho do monitor": "38 polegadas" },
};

const SECOND_HIDDEN_DESK = "O segundo monitor não cabe nesta mesa e saiu da cena.";
const SECOND_HIDDEN_CARD = "O segundo monitor não cabe ao lado do principal nesta mesa e não aparece na cena.";

/** Os tipos de mesa, depois da reta de 120 cm da cena nova, com o nome por extenso de cada um. */
const DESKS = [
  { label: "Reta 140", full: "Reta, 140 × 70 cm" },
  { label: "Reta 160", full: "Reta, 160 × 70 cm" },
  { label: "Gaveteiro", full: "Com gaveteiro, 120 × 60 cm" },
  { label: "2 gaveteiros", full: "Com dois gaveteiros, 160 × 70 cm" },
  { label: "Em L", full: "Em L, 160 cm, braço à esquerda" },
] as const;

function deskType(card: Locator, label: string): Locator {
  return optionRadio(card, "Tipo de mesa", label);
}

/** O nome do monitor (só um) no cartão do grupo Monitor. */
async function monitorName(page: Page): Promise<string> {
  const card = await openGroup(page, "Monitor");
  return (await pieceName(piece(card, "Monitor")).innerText()).trim();
}

test.describe("mesa e monitores", () => {
  test("troca o tipo da mesa e as peças continuam na cena", async ({ page }) => {
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const name = await addPiece(page, MONITOR);

    // A mesa tem o grupo dela, o primeiro da doca.
    const desk = await openGroup(page, "Mesa");
    await expect(deskType(desk, "Reta 120")).toBeChecked();
    for (const { label, full } of DESKS) {
      await deskType(desk, label).click();
      await expect(deskType(desk, label)).toBeChecked();
      await expect(desk).toContainText(full);
      await expect(desk.getByRole("status")).toHaveText("");
      await waitForSceneDrawn(page);
    }
    expect(await monitorName(page)).toBe(name);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    await waitForSceneDrawn(page);
    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    await expect(deskType(await openGroup(page, "Mesa"), "Em L")).toBeChecked();
    expect(await monitorName(page)).toBe(name);
  });

  test("adiciona um segundo monitor e põe um em retrato", async ({ page }) => {
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const name = await addPiece(page, MONITOR);

    const card = groupCard(page);
    await card.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const second = piece(card, "Segundo monitor");
    await expect(second.getByRole("button", { name: "Remover segundo monitor" })).toBeFocused();
    await expect(optionRadio(card, "Qual monitor", "Segundo")).toBeChecked();
    await expect(pieceName(second)).toHaveText(name);

    await openMoreOptions(second);
    await expect(optionRadio(second, "Orientação do segundo monitor", "Paisagem")).toBeChecked();
    await chooseOption(second, "Orientação do segundo monitor", "Retrato");
    await chooseOption(card, "Qual monitor", "Principal");
    const first = piece(card, "Monitor principal");
    await expect(pieceName(first)).toHaveText(name);
    await openMoreOptions(first);
    await expect(optionRadio(first, "Orientação do monitor principal", "Paisagem")).toBeChecked();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const parts = (await partsList(page)).join("\n");
    expect(parts).toContain("(retrato)");
    expect(parts.match(/Monitor plano de 27"/g)).toHaveLength(2);

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    const reopened = await openGroup(page, "Monitor");
    const reopenedFirst = piece(reopened, "Monitor principal");
    await openMoreOptions(reopenedFirst);
    await expect(optionRadio(reopenedFirst, "Orientação do monitor principal", "Paisagem")).toBeChecked();
    await chooseOption(reopened, "Qual monitor", "Segundo");
    const reopenedSecond = piece(reopened, "Segundo monitor");
    await openMoreOptions(reopenedSecond);
    await expect(optionRadio(reopenedSecond, "Orientação do segundo monitor", "Retrato")).toBeChecked();

    await reopenedSecond.getByRole("button", { name: "Remover segundo monitor" }).click();
    await expect(reopened.getByRole("button", { name: "Adicionar segundo monitor" })).toBeFocused();
    await expect(piece(reopened, "Monitor")).toBeVisible();
  });

  test("ultrawide não tem retrato: a orientação só aparece no monitor plano", async ({ page }) => {
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, ULTRAWIDE_MONITOR);
    const monitor = piece(groupCard(page), "Monitor");
    await openMoreOptions(monitor);
    await expect(monitor.getByRole("radiogroup", { name: "Suporte do monitor" })).toBeVisible();
    await expect(monitor.getByRole("radiogroup", { name: "Orientação do monitor" })).toHaveCount(0);

    // De volta ao plano, a orientação volta, em paisagem.
    await chooseOption(monitor, "Formato do monitor", "Plano");
    await expect(optionRadio(monitor, "Orientação do monitor", "Paisagem")).toBeChecked();
    await expect(optionRadio(monitor, "Orientação do monitor", "Retrato")).not.toBeChecked();
  });

  test("o par que não cabe na mesa nova sai da cena, com aviso, e sai do 2×", async ({ page }) => {
    test.setTimeout(150_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const desk = await openGroup(page, "Mesa");
    await chooseOption(desk, "Tipo de mesa", "Reta 140");
    await expect(desk.getByRole("status")).toHaveText("");

    await addPiece(page, WIDE_MONITOR);
    const card = groupCard(page);
    await card.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const second = piece(card, "Segundo monitor");
    await expect(second).toBeVisible();
    // Na mesa de 140 cm, os dois cabem: nenhum aviso.
    await expect(second).not.toContainText(SECOND_HIDDEN_CARD);

    const smaller = await openGroup(page, "Mesa");
    await chooseOption(smaller, "Tipo de mesa", "Reta 120");
    await expect(smaller.getByRole("status")).toHaveText(SECOND_HIDDEN_DESK);
    await waitForSceneDrawn(page);

    const monitors = await openGroup(page, "Monitor");
    await chooseOption(monitors, "Qual monitor", "Segundo");
    await expect(piece(monitors, "Segundo monitor").getByRole("status")).toContainText(SECOND_HIDDEN_CARD);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const parts = (await partsList(page)).join("\n");
    expect(parts).toContain('Monitor ultrawide curvo de 38" preto (não coube na mesa)');
    expect(parts).not.toContain("2×");
  });

  test("a vitrine com dois monitores abre com os dois", async ({ page }) => {
    const response = await page.goto("/s/Vitrine002");
    // O global-setup grava a vitrine (npm run seed:vitrines); sem ela, o teste falha aqui.
    expect(
      response?.status(),
      "/s/Vitrine002 não abriu: o servidor precisa usar o DATA_DIR em que o global-setup gravou as vitrines",
    ).toBe(200);
    await waitForSceneDrawn(page);
    const parts = (await partsList(page)).join("\n");
    expect(parts).toContain('2× Monitor plano de 27" branco');
    expect(parts).not.toContain("(retrato)");
  });
});
