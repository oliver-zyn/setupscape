import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addExtra, openGroupByMarker, openPanel, saveSetup, setupPanel, waitForSceneDrawn } from "./helpers";

/** O cartão "Extras" do painel de peças. */
function extrasCard(page: Page): Locator {
  return setupPanel(page).getByRole("region", { name: "Extras", exact: true });
}

/** Os "Onde fica" dos extras da lista, na ordem dela. */
function places(page: Page): Locator {
  return extrasCard(page).getByRole("group", { name: /^Onde fica/ });
}

function shelfSwitch(page: Page): Locator {
  return page
    .getByRole("group", { name: "Prateleira", exact: true })
    .getByRole("switch", { name: "Prateleira na parede", exact: true });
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

    // O headset entra na mesa; do quinto em diante, cada um vai para a prateleira pelo "Onde fica".
    for (let index = 0; index < 8; index += 1) {
      await addExtra(page, "Headset");
      await expect(extrasCard(page).getByRole("button", { name: /^Remover/ })).toHaveCount(index + 1);
      const place = places(page).nth(index);
      if (index < 4) {
        await expect(place.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
      } else {
        await place.getByRole("radio", { name: "Prateleira", exact: true }).check();
        await expect(place.getByRole("radio", { name: "Prateleira", exact: true })).toBeChecked();
      }
    }
    await expect(extrasCard(page).getByRole("status").filter({ hasText: /não aparece/ })).toHaveCount(0);

    // A prateleira está cheia: no extra novo, o último da lista, a opção fica bloqueada
    // (focável) e diz por quê. Os de antes na lista passariam na frente dele.
    await addExtra(page, "Headset");
    const removeButtons = extrasCard(page).getByRole("button", { name: /^Remover/ });
    await expect(removeButtons).toHaveCount(9);
    const shelf = places(page).nth(8).getByRole("radio", { name: "Prateleira", exact: true });
    await expect(shelf).toHaveAttribute("aria-disabled", "true");
    await expect(shelf).toHaveAccessibleDescription("Prateleira: A prateleira está cheia.");
    await shelf.click({ force: true });
    await expect(shelf).not.toBeChecked();
    await removeButtons.nth(8).click();
    await expect(removeButtons).toHaveCount(8);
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
    await expect(places(viewer)).toHaveCount(8);
    for (let index = 0; index < 8; index += 1) {
      await expect(
        places(viewer).nth(index).getByRole("radio", { name: index < 4 ? "Mesa" : "Prateleira", exact: true }),
      ).toBeChecked();
    }
    await viewer.close();
  });

  test("no celular, a prateleira desligada fica bloqueada com o motivo e o extra fica na mesa", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "caso do celular (390 px)");
    test.setTimeout(120_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await openPanel(page, "Peças");
    await openGroupByMarker(page, "Adicionar extra");
    await addExtra(page, "Headset");
    await expect(extrasCard(page).getByRole("button", { name: /^Remover/ })).toHaveCount(1);
    const place = places(page).first();
    const shelf = place.getByRole("radio", { name: "Prateleira", exact: true });
    await expect(shelf).toHaveAttribute("aria-disabled", "true");
    await expect(place.getByText("Prateleira: Ligue a prateleira na seção Quarto.")).toBeVisible();
    await expect(place.getByRole("radio", { name: "Mesa", exact: true })).toBeChecked();
  });
});
