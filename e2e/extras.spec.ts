import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openGroupByMarker, openPanel, partPicker, saveSetup, setupPanel, waitForSceneDrawn } from "./helpers";

/** O cartão "Extras" do painel de peças. */
function extrasCard(page: Page): Locator {
  return setupPanel(page).getByRole("region", { name: "Extras", exact: true });
}

function shelfSwitch(page: Page): Locator {
  return page
    .getByRole("group", { name: "Prateleira", exact: true })
    .getByRole("switch", { name: "Prateleira na parede", exact: true });
}

/** Abre "Adicionar extra" pelo cartão, na aba Headset. */
async function openHeadsets(page: Page): Promise<Locator> {
  await extrasCard(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
  const picker = partPicker(page, "Adicionar extra");
  await picker.getByRole("tab", { name: "Headset", exact: true }).click();
  await expect(picker.getByRole("tabpanel", { name: "Headset", exact: true }).getByRole("list").first()).toBeVisible();
  return picker;
}

/** O resultado `index` da lista (num grupo de variantes, a primeira opção). */
async function chooseResult(picker: Locator, index: number): Promise<void> {
  const result = picker.getByRole("list").first().getByRole("button").nth(index);
  const expanded = await result.getAttribute("aria-expanded");
  if (expanded === null) {
    await result.click();
  } else {
    if (expanded === "false") await result.click();
    await picker.getByRole("list", { name: /^Opções de / }).getByRole("button").first().click();
  }
  await expect(picker).toBeHidden();
}

test.describe("vários extras por superfície", () => {
  test("4 na mesa e 4 na prateleira, a prateleira cheia bloqueada com o motivo, e o link mantém tudo", async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, "o celular tem o caso próprio abaixo");
    test.setTimeout(240_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Cena");
    await shelfSwitch(page).check();
    await expect(shelfSwitch(page)).toBeChecked();
    await openPanel(page, "Peças");
    await openGroupByMarker(page, "Adicionar extra");

    for (let index = 0; index < 8; index += 1) {
      const picker = await openHeadsets(page);
      const place = picker.getByRole("group", { name: "Onde fica" });
      await place.getByRole("radio", { name: index < 4 ? "Mesa" : "Prateleira", exact: true }).check();
      await chooseResult(picker, index);
      await expect(extrasCard(page).getByRole("button", { name: /^Remover/ })).toHaveCount(index + 1);
    }
    await expect(extrasCard(page).getByRole("status").filter({ hasText: /não aparece/ })).toHaveCount(0);

    // A prateleira está cheia: a opção fica bloqueada (focável) e diz por quê.
    const picker = await openHeadsets(page);
    const shelf = picker.getByRole("group", { name: "Onde fica" }).getByRole("radio", { name: "Prateleira", exact: true });
    await expect(shelf).toHaveAttribute("aria-disabled", "true");
    await expect(shelf).toHaveAccessibleDescription("Prateleira: A prateleira está cheia.");
    await expect(shelf).not.toBeChecked();
    await picker.getByRole("searchbox").focus();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);

    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    await openPanel(viewer, "Peças");
    await openGroupByMarker(viewer, /^Adicionar extra/);
    await expect(extrasCard(viewer).getByRole("button", { name: /^Remover/ })).toHaveCount(8);
    const places = extrasCard(viewer).getByRole("group", { name: /^Onde fica/ });
    await expect(places).toHaveCount(8);
    for (let index = 0; index < 8; index += 1) {
      await expect(
        places.nth(index).getByRole("radio", { name: index < 4 ? "Mesa" : "Prateleira", exact: true }),
      ).toBeChecked();
    }
    await viewer.close();
  });

  test("no celular, a prateleira desligada fica bloqueada com o motivo e o extra vai para a mesa", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Peças");
    await openGroupByMarker(page, "Adicionar extra");
    const picker = await openHeadsets(page);
    const place = picker.getByRole("group", { name: "Onde fica" });
    const shelf = place.getByRole("radio", { name: "Prateleira", exact: true });
    await expect(shelf).toHaveAttribute("aria-disabled", "true");
    await expect(place.getByText("Prateleira: Ligue a prateleira na seção Quarto.")).toBeVisible();
    await expect(place.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
    await chooseResult(picker, 0);
    const card = extrasCard(page);
    await expect(card.getByRole("button", { name: /^Remover/ })).toHaveCount(1);
    await expect(card.getByRole("group", { name: /^Onde fica/ }).getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
  });
});
