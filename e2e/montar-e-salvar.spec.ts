import { expect, test } from "./fixtures";
import {
  filledMarkerNames,
  partsList,
  pickProduct,
  saveSetup,
  sceneRegion,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

/** Peças dos dois fluxos, escolhidas pelo marcador e pela busca do painel. */
const MONITOR = {
  marker: "Adicionar monitor",
  card: "Monitor",
  chooser: "Escolher monitor",
  query: "27GR75Q",
};
const KEYBOARD = {
  marker: "Adicionar teclado e mouse",
  card: "Teclado",
  chooser: "Escolher teclado",
  query: "K70 CORE TKL",
};
const CHAIR = {
  marker: "Adicionar cadeira",
  card: "Cadeira",
  chooser: "Escolher cadeira",
  query: "Embrace",
};

test.describe("montar um setup do zero", () => {
  test("escolhe as peças pelos marcadores e pelo painel e a cena desenha", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    const panel = setupPanel(page);
    // O botão do cabeçalho abre o popover; quem fica desabilitado sem peça é o "Criar link".
    const dialog = page.getByRole("dialog", { name: "Salvar e compartilhar" });
    const save = dialog.getByRole("button", { name: "Criar link" });
    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    await expect(dialog.getByLabel("Título (opcional)")).toBeFocused();
    await expect(save).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Salvar e compartilhar" })).toBeFocused();

    const monitor = await pickProduct(page, MONITOR);
    const keyboard = await pickProduct(page, KEYBOARD);
    await expect(
      panel.getByRole("region", { name: "Teclado", exact: true }).getByRole("listitem"),
    ).toContainText(["formato TKL"]);
    const mouse = await pickProduct(page, { card: "Mouse", chooser: "Escolher mouse", query: "Superlight" });

    const matName = "Mousepad ou desk mat";
    const mat = await pickProduct(page, {
      card: matName,
      chooser: "Escolher mousepad ou desk mat",
      query: "Desk mat",
    });
    const matCard = panel.getByRole("region", { name: matName, exact: true });
    await matCard.getByRole("group", { name: "Tamanho do tapete" }).getByRole("radio", { name: "90 × 40 cm" }).check();
    await expect(matCard.getByRole("radio", { name: "90 × 40 cm" })).toBeChecked();
    const matColors = matCard.getByRole("group", { name: "Cor do mousepad ou desk mat" });
    await matColors.getByRole("button", { name: "Preto", exact: true }).click();
    await expect(matColors.getByRole("button", { name: "Preto", exact: true })).toHaveAttribute("aria-pressed", "true");

    const chair = await pickProduct(page, CHAIR);
    const pcCase = await pickProduct(page, {
      marker: "Adicionar PC",
      card: "Gabinete",
      chooser: "Escolher gabinete",
      query: "O11 Air",
    });
    const gpu = await pickProduct(page, {
      card: "Placa de vídeo",
      chooser: "Escolher placa de vídeo",
      query: "RTX 4070",
    });

    await sceneRegion(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
    const extras = panel.getByRole("region", { name: "Extras", exact: true });
    await extras.getByRole("button", { name: "Adicionar extra", exact: true }).click();
    const extraSearch = extras.getByRole("region", { name: "Adicionar extra" });
    await extraSearch.getByRole("tab", { name: "Planta" }).click();
    const plant = extraSearch.getByRole("tabpanel", { name: "Planta" }).getByRole("list").getByRole("button").first();
    await expect(plant).toBeVisible();
    const plantName = (await plant.innerText()).split("\n")[0]!.trim();
    await plant.click();
    await expect(extras).toContainText(plantName);

    // Cada grupo cheio virou marcador com o nome das peças.
    const markers = await filledMarkerNames(page);
    const byGroup = (group: string) => markers.find((name) => name.startsWith(`${group}: `)) ?? "";
    expect(markers).toHaveLength(4);
    expect(byGroup("Monitor")).toContain(monitor.split(" ").slice(0, 2).join(" "));
    expect(byGroup("Teclado e mouse")).toContain(keyboard.split(" ").slice(0, 2).join(" "));
    expect(byGroup("Teclado e mouse")).toContain(mouse.split(" ").slice(0, 2).join(" "));
    expect(byGroup("Cadeira")).toContain(chair.split(" ").slice(0, 2).join(" "));
    expect(byGroup("PC")).toContain(pcCase.split(" ").slice(0, 2).join(" "));
    // O marcador de extras continua oferecendo mais um e cita o que já está na cena.
    await expect(
      sceneRegion(page).getByRole("button", { name: `Adicionar extra (Extras: ${plantName})`, exact: true }),
    ).toBeVisible();
    expect(mat).toMatch(/^Desk mat/);
    expect(gpu).toMatch(/4070/);

    await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
    await expect(save).toBeEnabled();
    await waitForSceneDrawn(page);
  });
});

test.describe("salvar e abrir o link", () => {
  test("salva com título, abre o /s e o \"Montar o meu\" traz as mesmas peças", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/");
    await waitForSceneDrawn(page);
    for (const piece of [MONITOR, KEYBOARD, CHAIR]) await pickProduct(page, piece);
    const markersBefore = await filledMarkerNames(page);

    const title = `Teste e2e ${Date.now().toString(36)}`;
    await saveSetup(page, { title });
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const firstUrl = page.url();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(new RegExp(title));
    const parts = await partsList(page);
    for (const piece of [MONITOR, KEYBOARD, CHAIR]) expect(parts.join("\n")).toContain(piece.query);
    await expect(page.getByText(/Este link expira em/)).toBeVisible();
    await waitForSceneDrawn(page);

    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(page);
    await expect.poll(() => filledMarkerNames(page)).toEqual(markersBefore);

    // Salvar a cópia sem mudar nada gera outro link com a mesma lista de peças.
    await saveSetup(page);
    await page.waitForURL((url) => /\/s\/[A-Za-z0-9]+$/.test(url.pathname) && url.href !== firstUrl);
    expect(await partsList(page)).toEqual(parts);
  });
});
