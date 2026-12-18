import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { assembleScene } from "@/lib/scene/assembly";
import { itemBox } from "@/lib/scene/framing-subject";
import type { Scene } from "@/lib/scene/schema";
import { expect, test } from "./fixtures";
import {
  addDecoration,
  addPiece,
  chooseOption,
  gotoEditor,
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

const FULL = "Com dois gaveteiros, 160 × 70 cm";

/** A cena gravada de um setup, lida do arquivo do repositório de desenvolvimento (em DATA_DIR). */
async function savedScene(slug: string): Promise<Scene> {
  const file = path.resolve(process.env.DATA_DIR ?? ".data", "setups.json");
  const { setups } = JSON.parse(await readFile(file, "utf8")) as { setups: { slug: string; cena: Scene }[] };
  const found = setups.find((setup) => setup.slug === slug);
  expect(found, `o setup ${slug} gravado`).toBeDefined();
  return found!.cena;
}

async function modelManifest(): Promise<ModelManifest> {
  const file = path.resolve("public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(await readFile(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
}

test.describe("mesa com dois gaveteiros", () => {
  test("escolher pelo teclado, pôr o gabinete no chão e a planta, salvar e abrir o link", async ({ page, context }) => {
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);

    // Pelo teclado: da mesa com gaveteiro, a seta passa para a de dois.
    const desk = await openGroup(page, "Mesa");
    await chooseOption(desk, "Tipo de mesa", "Gaveteiro");
    await expect(desk.getByRole("button", { name: /^Mais opções/ })).toHaveCount(1);
    const twin = optionRadio(desk, "Tipo de mesa", "2 gaveteiros");
    await optionRadio(desk, "Tipo de mesa", "Gaveteiro").focus();
    await page.keyboard.press("ArrowRight");
    await expect(twin).toBeChecked();
    await expect(twin).toBeFocused();
    await expect(desk).toContainText(FULL);
    // Simétrica: sem o lado do gaveteiro.
    await expect(desk.getByRole("button", { name: /^Mais opções/ })).toHaveCount(0);
    await expect(desk.getByRole("radiogroup", { name: "Lado do gaveteiro" })).toHaveCount(0);
    await waitForSceneDrawn(page);

    await addPiece(page, PC_CASE);
    const pcCase = piece(await openGroup(page, "PC"), "Gabinete");
    await openMoreOptions(pcCase);
    await chooseOption(pcCase, "Posição do gabinete", "No chão");
    await addDecoration(page, "Planta");
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const slug = new URL(page.url()).pathname.split("/").pop()!;

    // A cena gravada: a mesa nova, sem o campo do gaveteiro; o gabinete ao lado dela e a planta logo depois.
    const scene = await savedScene(slug);
    expect(scene.mesa.modelo).toBe("desk_160_drawers");
    expect(Object.hasOwn(scene.mesa, "gaveteiro")).toBe(false);
    const { items } = assembleScene(scene, await modelManifest());
    const pc = itemBox(items.find((item) => item.slot === "pc")!);
    const plant = itemBox(items.find((item) => item.slot === "extra")!);
    expect(pc.min[1]).toBe(0);
    expect(pc.min[0]).toBeCloseTo(0.78, 6);
    expect(plant.min[0] - pc.max[0]).toBeCloseTo(0.01, 6);

    // O link aberto em outra aba monta a mesma mesa.
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const reopened = await openGroup(viewer, "Mesa");
    await expect(optionRadio(reopened, "Tipo de mesa", "2 gaveteiros")).toBeChecked();
    await expect(reopened).toContainText(FULL);
    await viewer.close();
  });
});
