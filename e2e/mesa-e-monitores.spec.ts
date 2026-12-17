import { expect, test } from "./fixtures";
import {
  addPiece,
  filledMarkerNames,
  openGroupByMarker,
  openPanel,
  partsList,
  saveSetup,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

const MONITOR = { marker: "Adicionar monitor", card: "Monitor" };

/** Ultrawide curvo de 34" (`monitor_ultrawide_curved`). */
const ULTRAWIDE_MONITOR = { ...MONITOR, options: { "Formato do monitor": "Ultrawide curvo" } };

/** Ultrawide curvo de 38": dois cabem lado a lado na mesa de 140 cm, não na de 120 cm. */
const WIDE_MONITOR = { ...MONITOR, options: { "Formato do monitor": "Ultrawide curvo", "Tamanho do monitor": '38"' } };

const SECOND_HIDDEN_DESK = "O segundo monitor não cabe nesta mesa e saiu da cena.";
const SECOND_HIDDEN_CARD = "Não cabe ao lado do Monitor 1 nesta mesa e não aparece na cena.";

const DESKS = [
  "140 × 70 cm",
  "160 × 70 cm",
  "120 × 60 cm com gaveteiro",
  "Em L (160 cm, braço à esquerda)",
] as const;

test.describe("mesa e monitores", () => {
  test("troca o modelo da mesa e as peças continuam na cena", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);
    const markers = await filledMarkerNames(page);
    expect(markers.some((name) => name.startsWith("Monitor: "))).toBe(true);

    // A mesa fica no painel da cena (a aba "Cena" da gaveta, no celular).
    const desk = (await openPanel(page, "Cena")).getByRole("region", { name: "Mesa", exact: true });
    const model = desk.getByRole("group", { name: "Modelo da mesa" });
    for (const label of DESKS) {
      await model.getByRole("radio", { name: label, exact: true }).check();
      await expect(model.getByRole("radio", { name: label, exact: true })).toBeChecked();
      await expect.poll(() => filledMarkerNames(page)).toEqual(markers);
      await waitForSceneDrawn(page);
    }

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    await waitForSceneDrawn(page);
    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    const reopened = (await openPanel(page, "Cena")).getByRole("group", { name: "Modelo da mesa" });
    await expect(reopened.getByRole("radio", { name: DESKS.at(-1), exact: true })).toBeChecked();
    await expect.poll(() => filledMarkerNames(page)).toEqual(markers);
  });

  test("adiciona um segundo monitor e põe um em retrato", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    const name = await addPiece(page, MONITOR);

    const panel = setupPanel(page);
    await panel.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    const second = panel.getByRole("region", { name: "Monitor 2", exact: true });
    await expect(second.getByRole("button", { name: "Remover segundo monitor" })).toBeFocused();
    await expect(panel.getByRole("region", { name: "Monitor 1", exact: true })).toBeVisible();
    await expect(second.getByRole("paragraph").first()).toHaveText(name);

    const orientation = second.getByRole("group", { name: "Orientação do monitor 2" });
    await expect(orientation.getByRole("radio", { name: "Paisagem" })).toBeChecked();
    await orientation.getByRole("radio", { name: "Retrato" }).check();
    await expect(orientation.getByRole("radio", { name: "Retrato" })).toBeChecked();
    const first = panel.getByRole("group", { name: "Orientação do monitor 1" });
    await expect(first.getByRole("radio", { name: "Paisagem" })).toBeChecked();
    await expect
      .poll(async () => (await filledMarkerNames(page)).find((marker) => marker.startsWith("Monitor: ")))
      .toContain(name.split(" ").slice(0, 2).join(" "));
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const parts = (await partsList(page)).join("\n");
    expect(parts).toContain("(retrato)");
    expect(parts.match(/Monitor plano de 27"/g)).toHaveLength(2);

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    await openGroupByMarker(page, /^Monitor: /);
    await expect(
      setupPanel(page).getByRole("group", { name: "Orientação do monitor 2" }).getByRole("radio", { name: "Retrato" }),
    ).toBeChecked();
    await expect(
      setupPanel(page).getByRole("group", { name: "Orientação do monitor 1" }).getByRole("radio", { name: "Paisagem" }),
    ).toBeChecked();

    await setupPanel(page).getByRole("button", { name: "Remover segundo monitor" }).click();
    await expect(setupPanel(page).getByRole("button", { name: "Adicionar segundo monitor" })).toBeFocused();
  });

  test("ultrawide não vai para retrato", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    await addPiece(page, ULTRAWIDE_MONITOR);
    const orientation = setupPanel(page).getByRole("group", { name: "Orientação do monitor" });
    const portrait = orientation.getByRole("radio", { name: "Retrato" });
    await expect(orientation.getByRole("radio", { name: "Paisagem" })).toBeChecked();
    await expect(portrait).toHaveAttribute("aria-disabled", "true");
    await expect(portrait).toHaveAccessibleDescription("Monitor ultrawide não fica em retrato.");
    await portrait.click({ force: true });
    await expect(portrait).not.toBeChecked();
    await expect(orientation.getByRole("radio", { name: "Paisagem" })).toBeChecked();
  });

  test("o par que não cabe na mesa nova sai da cena, com aviso, e sai do 2×", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    const panel = setupPanel(page);
    const desk = (await openPanel(page, "Cena")).getByRole("region", { name: "Mesa", exact: true });
    const deskModel = (label: string) =>
      desk.getByRole("group", { name: "Modelo da mesa" }).getByRole("radio", { name: label, exact: true });

    await deskModel("140 × 70 cm").check();
    await expect(deskModel("140 × 70 cm")).toBeChecked();
    await expect(desk.getByRole("status")).toHaveText("");
    const monitorMarker = async () =>
      (await filledMarkerNames(page)).find((marker) => marker.startsWith("Monitor: ")) ?? "";
    await addPiece(page, WIDE_MONITOR);
    await panel.getByRole("button", { name: "Adicionar segundo monitor" }).click();
    await expect(panel.getByRole("region", { name: "Monitor 2", exact: true })).toBeVisible();
    await expect.poll(monitorMarker).toBe('Monitor: 2× Monitor ultrawide curvo de 38" preto');

    await openPanel(page, "Cena");
    await deskModel("120 × 60 cm").check();
    await expect(deskModel("120 × 60 cm")).toBeChecked();
    await expect(desk.getByRole("status")).toHaveText(SECOND_HIDDEN_DESK);
    await expect.poll(monitorMarker).toBe('Monitor: Monitor ultrawide curvo de 38" preto');
    await waitForSceneDrawn(page);

    await openGroupByMarker(page, /^Monitor: /);
    await expect(panel.getByRole("region", { name: "Monitor 2", exact: true })).toContainText(SECOND_HIDDEN_CARD);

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
