import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addDecoration,
  gotoEditor,
  openGroup,
  openMoreOptions,
  rowButton,
  saveSetup,
  waitForSceneDrawn,
} from "./helpers";

const HEADSET = "Headset preto";
const PLACE = `Onde fica de ${HEADSET}`;

/** As linhas dos headsets na Decoração, na ordem da lista. */
function headsetRows(card: Locator): Locator {
  return rowButton(card, HEADSET);
}

/**
 * O "Onde fica" da linha aberta (uma de cada vez), em "Mais opções" dela.
 * Abre o "Mais opções" antes.
 */
async function openPlace(card: Locator): Promise<Locator> {
  const row = card.getByRole("region", { name: new RegExp(`^${HEADSET}\\b`) });
  await openMoreOptions(row);
  return row.getByRole("radiogroup", { name: PLACE, exact: true });
}

/** Abre a linha `index` dos headsets (a de antes fecha) e devolve o "Onde fica" dela. */
async function placeOf(card: Locator, index: number): Promise<Locator> {
  const trigger = headsetRows(card).nth(index);
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  return openPlace(card);
}

/** Põe um headset pela lista "Adicionar decoração"; a linha dele entra aberta, no fim dos extras. */
async function addHeadset(page: Page): Promise<Locator> {
  const card = await addDecoration(page, "Headset");
  return openPlace(card);
}

test.describe("vários extras por superfície", () => {
  test("4 na mesa e 4 na prateleira, a prateleira cheia bloqueada com o motivo, e o link mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const card = await addDecoration(page, "Prateleira");
    await expect(rowButton(card, "Prateleira")).toHaveAttribute("aria-expanded", "true");

    // O headset entra na mesa; do quinto em diante, cada um vai para a prateleira pelo "Onde fica".
    for (let index = 0; index < 8; index += 1) {
      const place = await addHeadset(page);
      await expect(headsetRows(card)).toHaveCount(index + 1);
      await expect(headsetRows(card).nth(index)).toHaveAttribute("aria-expanded", "true");
      if (index < 4) {
        await expect(place.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
      } else {
        await place.getByRole("radio", { name: "Prateleira", exact: true }).click();
        await expect(place.getByRole("radio", { name: "Prateleira", exact: true })).toBeChecked();
      }
    }
    await expect(card.getByRole("button", { name: /Não aparece na cena/ })).toHaveCount(0);

    // A prateleira está cheia: no extra novo, o último da lista, a opção fica bloqueada
    // (focável) e diz por quê. Os de antes na lista passariam na frente dele.
    const place = await addHeadset(page);
    await expect(headsetRows(card)).toHaveCount(9);
    const shelf = place.getByRole("radio", { name: "Prateleira", exact: true });
    await expect(shelf).toHaveAttribute("aria-disabled", "true");
    await expect(shelf).toHaveAccessibleDescription("A prateleira está cheia.");
    await shelf.click({ force: true });
    await expect(shelf).not.toBeChecked();
    await expect(place.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
    await card.getByRole("button", { name: `Remover ${HEADSET}`, exact: true }).click();
    await expect(headsetRows(card)).toHaveCount(8);
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const copy = await openGroup(viewer, "Decoração");
    await expect(headsetRows(copy)).toHaveCount(8);
    for (let index = 0; index < 8; index += 1) {
      const copied = await placeOf(copy, index);
      await expect(
        copied.getByRole("radio", { name: index < 4 ? "Mesa" : "Prateleira", exact: true }),
      ).toBeChecked();
    }
    await viewer.close();
  });

  test("no celular, sem a prateleira a opção dela fica bloqueada com o motivo e o extra fica na mesa", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const place = await addHeadset(page);
    const card = await openGroup(page, "Decoração");
    await expect(headsetRows(card)).toHaveCount(1);
    const shelf = place.getByRole("radio", { name: "Prateleira", exact: true });
    await expect(shelf).toHaveAttribute("aria-disabled", "true");
    await expect(shelf).toHaveAccessibleDescription("Ponha a prateleira em Decoração.");
    // O motivo curto fica à mostra; com o foco na opção, a frase inteira.
    await expect(card.getByText("Não cabe", { exact: true }).filter({ visible: true })).toHaveCount(1);
    await shelf.focus();
    await expect(
    card.getByText("Ponha a prateleira em Decoração.", { exact: true }).filter({ visible: true }),
  ).toHaveCount(1);
    await expect(place.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
  });
});
