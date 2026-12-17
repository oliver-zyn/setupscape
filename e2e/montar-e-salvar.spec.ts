import { expect, test } from "./fixtures";
import {
  addPiece,
  chooseExtra,
  extraPicker,
  filledMarkerNames,
  partsList,
  pieceCard,
  pieceName,
  saveSetup,
  sceneRegion,
  setupPanel,
  waitForSceneDrawn,
} from "./helpers";

/** Peças dos dois fluxos: o marcador abre o grupo, "Adicionar" põe a peça e as opções a ajustam. */
const MONITOR = { marker: "Adicionar monitor", card: "Monitor" };
const KEYBOARD = {
  marker: "Adicionar teclado e mouse",
  card: "Teclado",
  options: { "Formato do teclado": "TKL" },
};
const CHAIR = { marker: "Adicionar cadeira", card: "Cadeira", options: { "Tipo da cadeira": "Ergonômica" } };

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

    const monitor = await addPiece(page, MONITOR);
    const keyboard = await addPiece(page, KEYBOARD);
    expect(keyboard).toBe("Teclado TKL preto");
    await expect(
      panel.getByRole("region", { name: "Teclado", exact: true }).getByRole("list", { name: "Características" }),
    ).toHaveText("TKL");
    const mouse = await addPiece(page, { card: "Mouse" });

    const matName = "Mousepad ou desk mat";
    const mat = await addPiece(page, { card: matName });
    const matCard = panel.getByRole("region", { name: matName, exact: true });
    await matCard.getByRole("group", { name: "Tamanho do tapete" }).getByRole("radio", { name: "90 × 40 cm" }).check();
    await expect(matCard.getByRole("radio", { name: "90 × 40 cm" })).toBeChecked();
    const matColors = matCard.getByRole("group", { name: "Cor do mousepad ou desk mat" });
    await matColors.getByRole("button", { name: "Preto", exact: true }).click();
    await expect(matColors.getByRole("button", { name: "Preto", exact: true })).toHaveAttribute("aria-pressed", "true");

    const chair = await addPiece(page, CHAIR);
    const pcCase = await addPiece(page, {
      marker: "Adicionar PC",
      card: "Gabinete",
      options: { "Estilo do gabinete": "Frente de malha" },
    });
    expect(pcCase).toBe("Gabinete torre média preto com frente de malha");
    // O PC novo já vem com a placa de vídeo de 2 ventoinhas, no grupo Interior.
    const gpu = (await pieceName(pieceCard(page, "Placa de vídeo")).innerText()).trim();

    // O marcador abre o grupo e, junto, a lista dos extras.
    await sceneRegion(page).getByRole("button", { name: "Adicionar extra", exact: true }).click();
    const extras = panel.getByRole("region", { name: "Extras", exact: true });
    await expect(extraPicker(page)).toBeVisible();
    await chooseExtra(page, "Planta", "Pequena");
    const plantName = "Planta pequena em vaso branco";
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
    expect(mat).toBe("Desk mat de 90 × 40 cm preto");
    expect(gpu).toBe("Placa de vídeo preta com 2 ventoinhas");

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
    const names: string[] = [];
    for (const piece of [MONITOR, KEYBOARD, CHAIR]) names.push(await addPiece(page, piece));
    const markersBefore = await filledMarkerNames(page);

    const title = `Teste e2e ${Date.now().toString(36)}`;
    await saveSetup(page, { title });
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const firstUrl = page.url();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(new RegExp(title));
    const parts = await partsList(page);
    for (const name of names) expect(parts.join("\n")).toContain(name);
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
