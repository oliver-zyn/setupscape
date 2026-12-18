import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { itemBoxes } from "@/components/scene/markers";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS, ROOM } from "./anchors";
import { assembleScene, type AssembledItem, type AssembledScene } from "./assembly";
import { FLOOR_NEIGHBOR_GAP } from "./assembly-extras";
import { deskSolids, type SolidBox } from "./desk-solids";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import { itemBox } from "./framing-subject";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";

const EPS = 1e-9;
const DESK = "desk_160_drawers";

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function sceneOn(desk: DeskModelId, itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function assemble(desk: DeskModelId, ...itens: SceneItem[]): AssembledScene {
  return assembleScene(sceneOn(desk, itens), MANIFEST);
}

function drawn(assembled: AssembledScene, slot: string, tipo?: string): AssembledItem {
  const item = assembled.items.find((entry) => entry.slot === slot && (tipo === undefined || entry.key.includes(tipo)));
  if (!item) throw new Error(`${slot} ${tipo ?? ""} não foi desenhado`);
  return item;
}

function cross(a: SolidBox, b: SolidBox): boolean {
  return a.min.every((value, axis) => value < b.max[axis]! - EPS && b.min[axis]! < a.max[axis]! - EPS);
}

/** Cada gabinete que vai para o chão: os tamanhos e o panorâmico. */
const FLOOR_CASES: SceneItem[] = [
  { slot: "pc", tamanho: "compacto", posicao: "chao" },
  { slot: "pc", tamanho: "mini", posicao: "chao" },
  { slot: "pc", tamanho: "medio", posicao: "chao" },
  { slot: "pc", tamanho: "medio", estilo: "panoramico", posicao: "chao" },
  { slot: "pc", tamanho: "grande", posicao: "chao" },
];
const DESK_CASES: SceneItem[] = [
  { slot: "pc", tamanho: "grande", posicao: "mesa_direita" },
  { slot: "pc", tamanho: "grande", posicao: "mesa_esquerda" },
];
const CHAIRS: SceneItem[] = [
  { slot: "cadeira", tipo: "gamer" },
  { slot: "cadeira", tipo: "ergonomica" },
];
/** As plantas que ficam no chão. */
const FLOOR_PLANTS: SceneItem[] = [
  { slot: "extra", tipo: "planta", variante: "pequena" },
  { slot: "extra", tipo: "planta", variante: "media" },
];
const LAMP: SceneItem = { slot: "extra", tipo: "luminaria" };
const label = (item: SceneItem) => JSON.stringify(item);

describe("mesa com dois gaveteiros: a cadeira", () => {
  it.each(CHAIRS)("$tipo: passa entre os gaveteiros, sem atravessar a mesa, com o gabinete no chão ou não", (chair) => {
    for (const itens of [[chair], [chair, ...FLOOR_CASES.slice(-1)]]) {
      // As caixas dos marcadores: o encosto com a largura dos braços, maior que o real.
      const boxes = itemBoxes(drawn(assemble(DESK, ...itens), "cadeira"));
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) expect(deskSolids(DESK).filter((solid) => cross(box, solid))).toEqual([]);
    }
  });
});

describe("mesa com dois gaveteiros: a planta do chão", () => {
  it("com o gabinete na mesa ou sem gabinete, fica no lugar de sempre, o mesmo da Reta 160", () => {
    expect(DESK_ANCHORS[DESK].extras.floor.position).toEqual(DESK_ANCHORS.desk_160.extras.floor.position);
    for (const plant of FLOOR_PLANTS) {
      for (const itens of [[plant], ...DESK_CASES.map((pc) => [pc, plant])]) {
        const onDesk = drawn(assemble(DESK, ...itens), "extra", "planta");
        const reta = drawn(assemble("desk_160", ...itens), "extra", "planta");
        expect(onDesk.position, label(itens[0]!)).toEqual(reta.position);
      }
    }
  });

  it("a folga para o gabinete ao lado é a que a planta tem dele sob as outras mesas (18 a 25 cm)", () => {
    expect(FLOOR_NEIGHBOR_GAP).toBe(0.2);
    for (const desk of DESK_MODEL_IDS.filter((id) => id !== DESK)) {
      for (const plant of FLOOR_PLANTS) {
        const assembled = assemble(desk, FLOOR_CASES[2]!, plant);
        const gap = itemBox(drawn(assembled, "extra", "planta")).min[0] - itemBox(drawn(assembled, "pc")).max[0];
        expect(gap, `${desk} ${label(plant)}`).toBeGreaterThan(0.17);
        expect(gap, `${desk} ${label(plant)}`).toBeLessThan(0.25);
      }
    }
  });

  it.each(FLOOR_CASES)("gabinete $tamanho $estilo no chão: a planta vai para depois dele, à direita, a 20 cm", (pc) => {
    for (const plant of FLOOR_PLANTS) {
      const assembled = assemble(DESK, pc, plant);
      const pcBox = itemBox(drawn(assembled, "pc"));
      const placed = drawn(assembled, "extra", "planta");
      const plantBox = itemBox(placed);
      const usual = DESK_ANCHORS[DESK].extras.floor.position;
      expect(cross(pcBox, plantBox), label(plant)).toBe(false);
      expect(plantBox.min[0] - pcBox.max[0], label(plant)).toBeCloseTo(FLOOR_NEIGHBOR_GAP, 6);
      // Só anda para a direita, no mesmo z e no chão.
      expect(placed.position[0]).toBeGreaterThanOrEqual(usual[0]);
      expect(placed.position[1]).toBe(0);
      expect(placed.position[2]).toBe(usual[2]);
      // E não cruza a mesa, longe da parede da direita.
      expect(deskSolids(DESK).filter((solid) => cross(plantBox, solid))).toEqual([]);
      expect(plantBox.max[0]).toBeLessThan(ROOM.leftWallX + ROOM.width - 1);
    }
  });

  it("a planta não pula: anda com a largura do gabinete, e o 2º extra do chão fica do outro lado, como antes", () => {
    const xs = FLOOR_CASES.map((pc) => {
      const assembled = assemble(DESK, pc, FLOOR_PLANTS[0]!);
      return itemBox(drawn(assembled, "extra", "planta")).min[0] - itemBox(drawn(assembled, "pc")).max[0];
    });
    for (const gap of xs) expect(gap).toBeCloseTo(xs[0]!, 9);
    const two = assemble(DESK, FLOOR_CASES[4]!, FLOOR_PLANTS[0]!, FLOOR_PLANTS[1]!);
    const reta = assemble("desk_160", FLOOR_PLANTS[0]!, FLOOR_PLANTS[1]!);
    const second = (assembled: AssembledScene) => assembled.items.filter((item) => item.key.includes("planta"))[1]!;
    expect(second(two).position).toEqual(second(reta).position);
  });

  it.each(DESK_MODEL_IDS.filter((desk) => desk !== DESK))("%s: com o gabinete no chão, a planta continua no lugar de sempre", (desk) => {
    for (const pc of FLOOR_CASES) {
      const plant = drawn(assemble(desk, pc, FLOOR_PLANTS[1]!), "extra", "planta");
      expect(plant.position, label(pc)).toEqual(DESK_ANCHORS[desk].extras.floor.position);
    }
  });

  it.each(DESK_MODEL_IDS)("%s: o que está em cima da mesa não move a planta, antes ou depois dela na cena", (desk) => {
    // Sem o gabinete: com os dois 32", o da mesa não cabe e desce para o chão.
    const top: SceneItem[] = [
      { slot: "monitor", formato: "plano", tamanho: 32, orientacao: "paisagem", suporte: "braco" },
      { slot: "monitor", formato: "plano", tamanho: 32, orientacao: "paisagem", suporte: "braco" },
      { slot: "extra", tipo: "caixas_de_som" },
      LAMP,
      { slot: "extra", tipo: "luminaria" },
      { slot: "extra", tipo: "luminaria" },
    ];
    for (const itens of [[FLOOR_PLANTS[1]!, ...top], [...top, FLOOR_PLANTS[1]!]]) {
      const plant = drawn(assemble(desk, ...itens), "extra", "planta");
      expect(plant.position).toEqual(DESK_ANCHORS[desk].extras.floor.position);
    }
  });

  it.each(FLOOR_CASES)("gabinete $tamanho $estilo no chão: o marcador do chão mostra onde a planta vai entrar", (pc) => {
    // Com a luminária na mesa, o próximo extra vai para o chão.
    const marker = assemble(DESK, pc, LAMP).slotAnchors.extra.position;
    // O marcador guarda o lugar da planta padrão (a pequena); a média começa no mesmo ponto.
    const placed = drawn(assemble(DESK, pc, LAMP, FLOOR_PLANTS[0]!), "extra", "planta");
    expect(marker[0]).toBeGreaterThan(DESK_ANCHORS[DESK].extras.floor.position[0]);
    expect(marker).toEqual(placed.position);
    const medium = drawn(assemble(DESK, pc, LAMP, FLOOR_PLANTS[1]!), "extra", "planta");
    expect(itemBox(medium).min[0]).toBeCloseTo(itemBox(placed).min[0], 9);
  });

  it("sem gabinete no chão, o marcador do chão é o lugar de sempre", () => {
    expect(assemble(DESK, LAMP).slotAnchors.extra).toBe(DESK_ANCHORS[DESK].extras.floor);
    expect(assemble(DESK, DESK_CASES[0]!, LAMP).slotAnchors.extra).toBe(DESK_ANCHORS[DESK].extras.floor);
  });
});
