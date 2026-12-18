import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Locator } from "@playwright/test";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS } from "@/lib/scene/anchors";
import { assembleScene } from "@/lib/scene/assembly";
import { SECOND_MONITOR_TURN } from "@/lib/scene/assembly-monitors";
import { resolveDeskModel } from "@/lib/scene/desks";
import type { Scene } from "@/lib/scene/schema";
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

const MONITOR = { group: "Monitor", add: "Adicionar monitor", piece: "Monitor" } as const;

/** Torre média com frente de malha (`case_mid_mesh`). */
const PC_CASE = {
  group: "PC",
  add: "Adicionar PC",
  piece: "Gabinete",
  options: { "Tamanho e estilo do gabinete": "Malha" },
} as const;

const SIDE = "Lado do segundo monitor";
const CASE_BLOCKED =
  "Com o segundo monitor à esquerda, o gabinete, na mesa à esquerda, ficaria sem lugar. Mude a posição do gabinete antes.";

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

/** Adiciona um monitor e o segundo, e devolve a peça do segundo (a aba "Segundo" fica escolhida). */
async function addPair(card: Locator): Promise<Locator> {
  await card.getByRole("button", { name: "Adicionar segundo monitor" }).click();
  const second = piece(card, "Segundo monitor");
  await expect(second).toBeVisible();
  return second;
}

test.describe("o lado do segundo monitor", () => {
  test("escolher a esquerda pelo teclado, salvar e abrir o link: o segundo fica à esquerda, virado para a cadeira", async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    await addPiece(page, MONITOR);
    const card = groupCard(page);
    // Com um monitor só, não há lado para escolher.
    await expect(card.getByRole("radiogroup", { name: SIDE })).toHaveCount(0);

    const second = await addPair(card);
    const left = optionRadio(second, SIDE, "Esquerda");
    const right = optionRadio(second, SIDE, "Direita");
    // Sem escolha, à direita, como antes; a esquerda cabe.
    await expect(right).toBeChecked();
    await expect(left).not.toHaveAttribute("aria-disabled", "true");
    // Pelo teclado: a seta passa para a esquerda.
    await right.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(left).toBeChecked();
    // A aba "Principal" não tem a opção.
    await chooseOption(card, "Qual monitor", "Principal");
    await expect(card.getByRole("radiogroup", { name: SIDE })).toHaveCount(0);
    await waitForSceneDrawn(page);

    await saveSetup(page);
    await page.waitForURL(/\/s\/[A-Za-z0-9]+$/);
    const slug = new URL(page.url()).pathname.split("/").pop()!;

    // A pose da cena gravada: o principal reto, o segundo à esquerda dele, girado +20° para a cadeira.
    const scene = await savedScene(slug);
    expect(scene.itens.filter((item) => item.slot === "monitor").map((item) => item.lado)).toEqual([
      undefined,
      "esquerda",
    ]);
    const manifest = await modelManifest();
    const pose = (cena: Scene) => assembleScene(cena, manifest).items.filter((item) => item.slot === "monitor");
    const [main, other] = pose(scene);
    expect(other!.position[0]).toBeLessThan(main!.position[0]);
    expect(other!.rotationY).toBeCloseTo(SECOND_MONITOR_TURN, 9);
    expect(main!.rotationY).toBe(0);
    // É o espelho da direita (o padrão) em volta do encaixe do monitor: na 120, o par anda o mesmo, para o outro lado.
    const socket = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)].monitor.position[0];
    const mirrored = pose({
      ...scene,
      itens: scene.itens.map((item) => (item.slot === "monitor" ? { ...item, lado: undefined } : item)),
    });
    for (const [drawn, onRight] of [main, other].map((item, index) => [item!, mirrored[index]!] as const)) {
      expect(drawn.position[0] - socket).toBeCloseTo(socket - onRight.position[0], 9);
      expect(drawn.position.slice(1)).toEqual(onRight.position.slice(1));
      expect(drawn.rotationY).toBeCloseTo(-onRight.rotationY, 9);
    }

    // O link aberto em outra aba monta o mesmo setup, com a esquerda escolhida.
    const viewer = await context.newPage();
    await viewer.goto(page.url());
    await waitForSceneDrawn(viewer);
    await viewer.getByRole("link", { name: "Montar o meu" }).click();
    await viewer.waitForURL(/\/\?base=/);
    await waitForSceneDrawn(viewer);
    const reopened = await openGroup(viewer, "Monitor");
    await chooseOption(reopened, "Qual monitor", "Segundo");
    await expect(optionRadio(piece(reopened, "Segundo monitor"), SIDE, "Esquerda")).toBeChecked();
    await viewer.close();
  });

  test("com o gabinete na mesa, à esquerda, a esquerda fica desativada, com a razão", async ({ page, isMobile }) => {
    test.skip(isMobile, "o caso de cima cobre o celular");
    test.setTimeout(240_000);
    await gotoEditor(page);
    await waitForSceneDrawn(page);
    const desk = await openGroup(page, "Mesa");
    await chooseOption(desk, "Tipo de mesa", "Reta 160");

    await addPiece(page, PC_CASE);
    const pcCase = piece(groupCard(page), "Gabinete");
    await openMoreOptions(pcCase);
    await chooseOption(pcCase, "Posição do gabinete", "Na mesa, à esquerda");

    await addPiece(page, MONITOR);
    const second = await addPair(groupCard(page));
    const left = optionRadio(second, SIDE, "Esquerda");
    await expect(optionRadio(second, SIDE, "Direita")).toBeChecked();
    // Bloqueada, focável, com a frase inteira na descrição e o motivo curto à mostra.
    await expect(left).toHaveAttribute("aria-disabled", "true");
    await expect(left).toHaveAccessibleDescription(CASE_BLOCKED);
    await expect(second.getByRole("paragraph").filter({ hasText: /^O gabinete ficaria sem lugar$/ })).toBeVisible();
    await left.focus();
    await expect(second.getByRole("paragraph").filter({ hasText: CASE_BLOCKED })).toBeVisible();
    // Clicar não muda nada: o site nunca tira o gabinete do lugar escolhido.
    await left.click({ force: true });
    await expect(left).not.toBeChecked();

    // Com o gabinete no chão, a esquerda fica livre.
    const pc = piece(await openGroup(page, "PC"), "Gabinete");
    await openMoreOptions(pc);
    await chooseOption(pc, "Posição do gabinete", "No chão");
    const monitors = await openGroup(page, "Monitor");
    await chooseOption(monitors, "Qual monitor", "Segundo");
    const freed = optionRadio(piece(monitors, "Segundo monitor"), SIDE, "Esquerda");
    await expect(freed).not.toHaveAttribute("aria-disabled", "true");
    await freed.click();
    await expect(freed).toBeChecked();
  });
});
