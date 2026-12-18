import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { itemBoxes, type Box3D } from "@/components/scene/markers";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS, ROOM, type Vec3 } from "./anchors";
import {
  assembleScene,
  MONITOR_GAP,
  PC_MONITOR_GAP,
  SECOND_MONITOR_TURN,
  sizeOf,
  type AssembledItem,
  type AssembledScene,
} from "./assembly";
import { footprint, MOUSEPAD_CASE_GAP, MOUSEPAD_MAX_WIDTH, overlaps } from "./assembly-peripherals";
import {
  DESK_LAYOUTS,
  DESK_MODEL_IDS,
  DESK_TOP_Y,
  deskSocket,
  mainTopRect,
  onDesk,
  type DeskModelId,
  type TopRect,
} from "./desks";
import {
  axisSolid,
  monitorSolids,
  panelSolid,
  solidCorners,
  solidsCross,
  standSolid,
  type Solid,
} from "@/test/monitor-solids";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";

const EPS = 1e-9;
const ROOT = process.cwd();

function loadManifest(): ModelManifest {
  const file = path.join(ROOT, "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadManifest();

/** Uma opção da cena com um nome para as mensagens dos testes. */
interface Option {
  id: string;
  item: SceneItem;
}

const option = (id: string, item: SceneItem): Option => ({ id, item });

/** Monitores pelo tamanho: o plano escala sobre o de 27"; o ultrawide é o plano de 34". */
const MONITORS = {
  '24"': { formato: "plano", tamanho: 24 },
  '27"': { formato: "plano", tamanho: 27 },
  '32"': { formato: "plano", tamanho: 32 },
  ultrawide: { formato: "ultrawide_plano", tamanho: 34 },
} as const;
type MonitorSize = keyof typeof MONITORS;
const MONITOR_SIZES = Object.keys(MONITORS) as MonitorSize[];

const KEYBOARDS = (["60", "65", "75", "tkl", "full"] as const).map((formato) =>
  option(`teclado-${formato}`, { slot: "teclado", formato }),
);
const MATS = (["25x21", "80x30", "90x40", "120x60"] as const).map((tamanho) =>
  option(`tapete-${tamanho}`, { slot: "tapete", tamanho }),
);
const MOUSE = option("mouse", { slot: "mouse" });
const CHAIRS = [option("cadeira-gamer", { slot: "cadeira", tipo: "gamer" }), option("cadeira-ergonomica", { slot: "cadeira", tipo: "ergonomica" })];
const LAMP = option("luminaria", { slot: "extra", tipo: "luminaria" });
const HEADSET = option("headset", { slot: "extra", tipo: "headset" });
const PLANT = option("planta", { slot: "extra", tipo: "planta" });
const POSTER = option("poster", { slot: "extra", tipo: "poster" });

const pcItem: SceneItem = { slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 3 } };
/** Um monitor em paisagem, ou dois iguais lado a lado (o segundo à direita, sem o campo, ou à esquerda). */
const monitorItem = (size: MonitorSize, quantidade: 1 | 2, lado: "direita" | "esquerda" = "direita"): SceneItem[] =>
  Array.from({ length: quantidade }, (_, index) => ({
    slot: "monitor",
    ...MONITORS[size],
    orientacao: "paisagem",
    ...(index === 1 && lado === "esquerda" ? { lado } : {}),
  }));

function sceneOn(desk: string, itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function assemble(desk: string, ...itens: SceneItem[]): AssembledScene {
  return assembleScene(sceneOn(desk, itens), MANIFEST);
}

function drawn(assembled: AssembledScene, key: string): AssembledItem {
  const item = assembled.items.find((candidate) => candidate.key === key);
  if (!item) {
    throw new Error(`${key} não foi desenhado`);
  }
  return item;
}

/**
 * De docs/MODELOS_3D.md, por mesa: face interna das pernas da direita (x, relativa à
 * origem), até onde vai o espaço livre do gabinete no chão, e onde começa o
 * vão da cadeira (z relativo; na `desk_120_drawers`, à frente do gaveteiro).
 * Na `desk_160_drawers`, o espaço do gabinete fica ao lado da mesa, de
 * `besideX` (1 cm à direita do gaveteiro) até a largura do mais largo.
 */
const CONTRACT: Readonly<Record<DeskModelId, { legInnerX: number; chairFromZ: number; besideX?: number }>> = {
  desk_120: { legInnerX: 0.525, chairFromZ: 0 },
  desk_120_drawers: { legInnerX: 0.525, chairFromZ: 0.23 },
  desk_140: { legInnerX: 0.625, chairFromZ: 0 },
  desk_160: { legInnerX: 0.725, chairFromZ: 0 },
  desk_160_drawers: { legInnerX: 0.39, chairFromZ: 0, besideX: 0.78 },
  desk_l: { legInnerX: 0.725, chairFromZ: 0 },
};

/** O gabinete mais largo (o panorâmico). */
const WIDEST_CASE = 0.28;

/** Espaço livre do gabinete no chão, no sistema do site. */
function pcFloorSpace(id: DeskModelId): Box3D {
  const desk = DESK_LAYOUTS[id];
  const [x, , z] = desk.pcFloor;
  const { legInnerX, besideX } = CONTRACT[id];
  const [minX, maxX] = besideX === undefined ? [x - 0.125, legInnerX] : [besideX, besideX + WIDEST_CASE];
  return {
    min: onDesk(desk, [minX, 0, -desk.top.depth / 2]),
    max: onDesk(desk, [maxX, 0.47, z + 0.25]),
  };
}

function inside(inner: TopRect, outer: TopRect): boolean {
  return (
    inner.minX >= outer.minX - EPS &&
    inner.maxX <= outer.maxX + EPS &&
    inner.minZ >= outer.minZ - EPS &&
    inner.maxZ <= outer.maxZ + EPS
  );
}

function boxInside(inner: Box3D, outer: Box3D): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (inner.min[axis] ?? 0) >= (outer.min[axis] ?? 0) - EPS &&
      (inner.max[axis] ?? 0) <= (outer.max[axis] ?? 0) + EPS,
  );
}

function boxesCross(a: Box3D, b: Box3D): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (a.min[axis] ?? 0) < (b.max[axis] ?? 0) - EPS && (b.min[axis] ?? 0) < (a.max[axis] ?? 0) - EPS,
  );
}

/**
 * As partes de cada peça para os cruzamentos: as caixas dos marcadores
 * (giradas, a cadeira em duas); o monitor girado (o segundo, virado para a
 * cadeira), em painel, base e pescoço girados com ele, porque a caixa
 * alinhada aos eixos dele cobre ar vazio.
 */
function solidsOf(item: AssembledItem): Solid[] {
  if (item.slot === "monitor" && item.rotationY !== 0) return monitorSolids(item);
  return itemBoxes(item).map((box) => axisSolid(item.key, box.min, box.max));
}

/** As peças da cena que se atravessam. */
function collisionsOf(items: readonly AssembledItem[]): string[] {
  const solids = items.map((item) => ({ key: item.key, solids: solidsOf(item) }));
  return solids.flatMap((a, index) =>
    solids
      .slice(index + 1)
      .filter((b) => a.solids.some((solidA) => b.solids.some((solidB) => solidsCross(solidA, solidB))))
      .map((b) => `${a.key} atravessa ${b.key}`),
  );
}

/** Plano da parede da direita (o quarto acaba ali). */
const RIGHT_WALL_X = ROOM.leftWallX + ROOM.width;

/** Os cantos de uma parte do monitor no plano do tampo; sem a parte (caixa genérica), nenhum. */
function cornersOf(solid: Solid | null): [number, number][] {
  return solid ? solidCorners(solid) : [];
}

/** Com dois monitores, cada um: a base do pé no tampo e o painel entre as paredes, à frente da de trás. */
function pairMonitorProblems(item: AssembledItem, top: TopRect): string[] {
  const problems: string[] = [];
  const stand = cornersOf(standSolid(item));
  const panel = cornersOf(panelSolid(item));
  if (stand.length === 0 || panel.length === 0) return [`${item.key} sem o modelo da família`];
  if (stand.some(([x, z]) => x < top.minX - EPS || x > top.maxX + EPS || z < top.minZ - EPS || z > top.maxZ + EPS)) {
    problems.push(`${item.key}: o pé sai do tampo`);
  }
  if (panel.some(([x, z]) => x < ROOM.leftWallX - EPS || x > RIGHT_WALL_X + EPS || z < ROOM.backWallZ - EPS)) {
    problems.push(`${item.key}: a tela passa da parede`);
  }
  return problems;
}

/** Tudo o que está errado numa cena montada sobre a mesa `id`. */
function problemsOf(id: DeskModelId, assembled: AssembledScene): string[] {
  const top = mainTopRect(DESK_LAYOUTS[id]);
  // O braço da L é relativo à origem dela, que fica em (0, 0, 0) (desks.test.ts).
  const { arm } = DESK_LAYOUTS[id];
  const mat = assembled.items.find((item) => item.slot === "tapete");
  const matTop = mat ? DESK_TOP_Y + sizeOf(mat.body)[1] : null;
  const problems = collisionsOf(assembled.items);
  const monitors = assembled.items.filter((item) => item.slot === "monitor");
  // Um ou dois monitores iguais, com a folga entre eles.
  const monitorWidth = monitors[0] ? sizeOf(monitors[0].body)[0] : 0;
  const monitorSpan = monitors.length * monitorWidth + Math.max(monitors.length - 1, 0) * MONITOR_GAP;
  for (const item of assembled.items) {
    const [, y] = item.position;
    const area = footprint(item);
    if (y === 0 || item.key === "extra-poster-1") {
      continue;
    }
    // Nada flutua: no tampo, ou sobre o tapete se cruza o contorno dele.
    const onMat = mat !== undefined && item !== mat && overlaps(area, footprint(mat));
    const expectedY = onMat ? matTop : DESK_TOP_Y;
    if (Math.abs(y - (expectedY ?? DESK_TOP_Y)) > EPS) {
      problems.push(`${item.key} em y = ${y}, devia estar em ${expectedY}`);
    }
    if (item.slot === "extra") {
      if (!inside(area, arm ?? top)) problems.push(`${item.key} fora do ${arm ? "braço" : "tampo"}`);
    } else if (item.slot === "monitor" && monitors.length > 1) {
      problems.push(...pairMonitorProblems(item, top));
    } else if (item.slot === "monitor" && monitorSpan > top.maxX - top.minX) {
      const [x] = item.position;
      if (x < top.minX || x > top.maxX) problems.push(`${item.key}: o pé sai do tampo`);
    } else if (!inside(area, top)) {
      problems.push(`${item.key} fora do tampo principal`);
    }
  }
  const pc = assembled.items.find((item) => item.slot === "pc");
  if (pc && pc.position[1] === 0) {
    const [box] = itemBoxes(pc);
    if (!box || !boxInside(box, pcFloorSpace(id))) problems.push("gabinete fora do espaço livre do chão");
  }
  const chair = assembled.items.find((item) => item.slot === "cadeira");
  if (chair) problems.push(...chairProblems(id, chair));
  return problems;
}

/** A cadeira fica no vão das pernas: a ±0,35 m do encaixe, à frente do começo do vão. */
function chairProblems(id: DeskModelId, chair: AssembledItem): string[] {
  const desk = DESK_LAYOUTS[id];
  const [socketX] = deskSocket(desk, "chair");
  const boxes = itemBoxes(chair);
  const minX = Math.min(...boxes.map((box) => box.min[0]));
  const maxX = Math.max(...boxes.map((box) => box.max[0]));
  const minZ = Math.min(...boxes.map((box) => box.min[2]));
  const problems: string[] = [];
  if (minX < socketX - 0.35 - EPS || maxX > socketX + 0.35 + EPS) problems.push("cadeira fora do vão em x");
  if (minZ < desk.origin[2] + CONTRACT[id].chairFromZ - EPS) problems.push("cadeira antes do começo do vão");
  const { arm } = desk;
  if (arm && minX < arm.maxX) problems.push("cadeira bate no braço da L");
  return problems;
}

/**
 * Cada combinação: monitores (nenhum, um ou dois de cada tamanho, com o
 * segundo à direita ou à esquerda) × gabinete × teclado × tapete × extras.
 */
function combinations(): { label: string; itens: SceneItem[] }[] {
  const monitorSets: { label: string; itens: SceneItem[] }[] = [
    { label: "sem monitor", itens: [] },
    ...MONITOR_SIZES.flatMap((size) => [
      { label: `1× ${size}`, itens: monitorItem(size, 1) },
      { label: `2× ${size}`, itens: monitorItem(size, 2) },
      { label: `2× ${size}, o segundo à esquerda`, itens: monitorItem(size, 2, "esquerda") },
    ]),
  ];
  const extraSets = [
    { label: "luminária, planta e pôster", itens: [LAMP, PLANT, POSTER].map((item) => item.item), chair: CHAIRS[0] },
    { label: "headset", itens: [HEADSET.item], chair: CHAIRS[1] },
  ];
  return monitorSets.flatMap((monitors) =>
    [true, false].flatMap((withPc) =>
      KEYBOARDS.flatMap((keyboard) =>
        [null, ...MATS].flatMap((mat) =>
          extraSets.map((extras) => ({
            label: [monitors.label, withPc ? "PC" : "sem PC", keyboard.id, mat?.id ?? "sem tapete", extras.label].join(", "),
            itens: [
              ...(withPc ? [pcItem] : []),
              ...monitors.itens,
              keyboard.item,
              MOUSE.item,
              ...(mat ? [mat.item] : []),
              ...(extras.chair ? [extras.chair.item] : []),
              ...extras.itens,
            ],
          })),
        ),
      ),
    ),
  );
}

const COMBINATIONS = combinations();

/** O segundo monitor está desenhado à esquerda do principal. */
function secondDrawnLeft(monitors: readonly AssembledItem[]): boolean {
  const main = monitors.find((item) => item.key === "monitor-0");
  const second = monitors.find((item) => item.key === "monitor-1");
  return main !== undefined && second !== undefined && second.position[0] < main.position[0];
}

describe("assembleScene em cada mesa: todas as combinações", () => {
  it("cobre 13 conjuntos de monitores × gabinete × 5 teclados × 5 tapetes × 2 conjuntos de extras", () => {
    expect(COMBINATIONS).toHaveLength(13 * 2 * 5 * 5 * 2);
  });

  it.each(DESK_MODEL_IDS)(
    "%s: nada se cruza, nada flutua, tudo no tampo (o extra da L no braço), gabinete e cadeira no lugar",
    (id) => {
      const problems = COMBINATIONS.flatMap(({ label, itens }) =>
        problemsOf(id, assemble(id, ...itens)).map((problem) => `${label}: ${problem}`),
      );
      expect(problems.slice(0, 10)).toEqual([]);
    },
  );

  it.each(DESK_MODEL_IDS)("%s: o gabinete vai para o chão só quando não cabe à direita dos monitores", (id) => {
    const [pcX] = DESK_ANCHORS[id].pc.position;
    for (const { label, itens } of COMBINATIONS.filter((combo) => combo.itens.includes(pcItem))) {
      const assembled = assemble(id, ...itens);
      const monitors = assembled.items.filter((item) => item.slot === "monitor");
      const right = Math.max(...monitors.map((item) => footprint(item).maxX));
      const fits = monitors.length === 0 || right + PC_MONITOR_GAP <= pcX - 0.21 / 2 + EPS;
      // Com o segundo à esquerda, o 1º extra de cima da mesa (todo conjunto de
      // extras tem um) fica à direita, no lugar do gabinete, como fica à
      // esquerda com o segundo à direita; na L, ele fica no braço da mesa.
      const leadRight = id !== "desk_l" && secondDrawnLeft(monitors);
      const expected = fits && !leadRight ? DESK_ANCHORS[id].pc : DESK_ANCHORS[id].pcFloor;
      // Na mesa, um desk mat sob o canto do gabinete o sobe a espessura dele.
      const [x, , z] = drawn(assembled, "pc").position;
      expect([x, z], label).toEqual([expected.position[0], expected.position[2]]);
      expect(assembled.slotAnchors.pc, label).toBe(expected);
    }
  });
});

describe("assembleScene: encaixes da mesa escolhida", () => {
  it.each(DESK_MODEL_IDS)("%s: a cena vazia aponta os encaixes da mesa", (id) => {
    const { slotAnchors } = assemble(id);
    const anchors = DESK_ANCHORS[id];
    expect(slotAnchors.monitor).toBe(anchors.monitor);
    expect(slotAnchors.pc).toBe(anchors.pc);
    expect(slotAnchors.cadeira).toBe(anchors.cadeira);
    expect(slotAnchors.extra).toBe(anchors.extras.desk);
    expect(slotAnchors.teclado.position).toEqual(deskSocket(DESK_LAYOUTS[id], "keyboard"));
    expect(slotAnchors.tapete.position).toEqual(deskSocket(DESK_LAYOUTS[id], "deskmat"));
  });

  it.each(DESK_MODEL_IDS)("%s: cadeira, planta e pôster nos lugares da mesa", (id) => {
    const assembled = assemble(
      id,
      (CHAIRS[0] ?? MOUSE).item,
      PLANT.item,
      POSTER.item,
    );
    expect(drawn(assembled, "cadeira").position).toEqual(DESK_ANCHORS[id].cadeira.position);
    expect(drawn(assembled, "cadeira").rotationY).toBe(Math.PI);
    expect(drawn(assembled, "extra-planta-1").position).toEqual(DESK_ANCHORS[id].extras.floor.position);
    expect(drawn(assembled, "extra-poster-1").position[2]).toBeCloseTo(ROOM.backWallZ + 0.01, 9);
  });

  it("mesa desconhecida ou sem modelo monta igual à desk_120", () => {
    const itens = COMBINATIONS[COMBINATIONS.length - 1]?.itens ?? [];
    const reference = assemble("desk_120", ...itens);
    expect(assemble("desk_l_160", ...itens)).toEqual(reference);
    expect(assemble("desk_l_160", ...itens)).not.toEqual(assemble("desk_160", ...itens));
  });

  it("a gaveteiro monta igual à desk_120 (o gaveteiro fica embaixo do tampo)", () => {
    for (const { itens } of COMBINATIONS.slice(0, 40)) {
      expect(assemble("desk_120_drawers", ...itens)).toEqual(assemble("desk_120", ...itens));
    }
  });
});

describe("assembleScene: monitores em cada mesa", () => {
  it.each(DESK_MODEL_IDS)(
    "%s: dois ultrawide são mais largos que o tampo: o par anda para a esquerda só até o pé do segundo encostar na borda direita",
    (id) => {
      const top = mainTopRect(DESK_LAYOUTS[id]);
      const assembled = assemble(id, ...monitorItem("ultrawide", 2), pcItem);
      const [left, right] = [drawn(assembled, "monitor-0"), drawn(assembled, "monitor-1")];
      const width = sizeOf(left.body)[0];
      expect(2 * width + MONITOR_GAP).toBeGreaterThan(top.maxX - top.minX);
      expect(left.position[0]).toBeLessThan(DESK_ANCHORS[id].monitor.position[0] - 0.1);
      expect(Math.max(...cornersOf(standSolid(right)).map(([x]) => x))).toBeCloseTo(top.maxX, 9);
      expect(problemsOf(id, assembled)).toEqual([]);
      expect(drawn(assembled, "pc").position).toEqual(DESK_ANCHORS[id].pcFloor.position);
    },
  );

  it("na L, um monitor fica no socket_monitor, 0,10 m à direita, em frente à cadeira", () => {
    const assembled = assemble("desk_l", ...monitorItem('27"', 1));
    expect(drawn(assembled, "monitor-0").position).toEqual([0.1, 0.75, -0.12]);
  });

  it("na L, dois 32\" passariam da borda direita: o par anda para a esquerda até o pé do segundo caber", () => {
    const assembled = assemble("desk_l", ...monitorItem('32"', 2));
    const right = drawn(assembled, "monitor-1");
    expect(Math.max(...cornersOf(standSolid(right)).map(([x]) => x))).toBeCloseTo(0.8, 9);
    expect(drawn(assembled, "monitor-0").position[0]).toBeLessThan(0.1);
  });

  it("dois 27\" na 160: o principal fica no socket_monitor, o segundo girado à direita, e o gabinete cai para o chão", () => {
    const assembled = assemble("desk_160", ...monitorItem('27"', 2), pcItem);
    const [main, second] = [drawn(assembled, "monitor-0"), drawn(assembled, "monitor-1")];
    expect(main.position).toEqual(DESK_ANCHORS.desk_160.monitor.position.map((value, axis) => (axis === 1 ? DESK_TOP_Y : value)));
    expect(main.rotationY).toBe(0);
    expect(second.rotationY).toBe(-SECOND_MONITOR_TURN);
    expect(second.position[0]).toBeGreaterThan(main.position[0] + sizeOf(main.body)[0] / 2);
    expect(drawn(assembled, "pc").position).toEqual(DESK_ANCHORS.desk_160.pcFloor.position);
  });

  it("um ultrawide cabe ao lado do gabinete na 160, e não na 120", () => {
    expect(drawn(assemble("desk_160", ...monitorItem("ultrawide", 1), pcItem), "pc").position[1]).toBe(0.75);
    expect(drawn(assemble("desk_120", ...monitorItem("ultrawide", 1), pcItem), "pc").position[1]).toBe(0);
  });
});

describe("assembleScene: extra da mesa em cada mesa", () => {
  it.each([
    ["desk_120", "extraFront"],
    ["desk_140", "desk"],
    ["desk_160", "desk"],
  ] as const)(
    "%s: com dois 27\", a luminária fica em %s (o par cresce para a direita do principal); com um, no socket_extra",
    (id, place) => {
      const anchors = DESK_ANCHORS[id];
      expect(drawn(assemble(id, ...monitorItem('27"', 1), LAMP.item), "extra-luminaria-1").position).toEqual(
        anchors.extras.desk.position,
      );
      const pair = assemble(id, ...monitorItem('27"', 2), LAMP.item);
      expect(drawn(pair, "extra-luminaria-1").position).toEqual(
        place === "desk" ? anchors.extras.desk.position : anchors.extraFront.position,
      );
      expect(problemsOf(id, pair)).toEqual([]);
    },
  );

  it.each([LAMP, HEADSET])(
    "dois ultrawide na desk_120 com $id: gabinete no chão, extra na frente, nada se cruza",
    (extra) => {
      const anchors = DESK_ANCHORS.desk_120;
      for (const mat of [null, ...MATS]) {
        const label = mat?.id ?? "sem tapete";
        const assembled = assemble(
          "desk_120",
          pcItem,
          ...monitorItem("ultrawide", 2),
          (KEYBOARDS[4] ?? MOUSE).item,
          MOUSE.item,
          ...(mat ? [mat.item] : []),
          (CHAIRS[1] ?? MOUSE).item,
          extra.item,
        );
        expect(drawn(assembled, "pc").position, label).toEqual(anchors.pcFloor.position);
        const front = drawn(assembled, `extra-${extra.id}-1`);
        expect([front.position[0], front.position[2]], label).toEqual([
          anchors.extraFront.position[0],
          anchors.extraFront.position[2],
        ]);
        for (const monitor of [drawn(assembled, "monitor-0"), drawn(assembled, "monitor-1")]) {
          expect(overlaps(footprint(front), footprint(monitor)), `${label}: ${monitor.key}`).toBe(false);
        }
        expect(problemsOf("desk_120", assembled), label).toEqual([]);
      }
    },
  );

  it("na L, a luminária e o headset ficam no braço com qualquer monitor", () => {
    for (const extra of [LAMP, HEADSET]) {
      for (const size of MONITOR_SIZES) {
        const assembled = assemble("desk_l", ...monitorItem(size, 2), extra.item);
        expect(drawn(assembled, `extra-${extra.id}-1`).position).toEqual([-0.55, 0.75, 0.35]);
      }
    }
  });
});

describe("assembleScene: mousepad e gabinete na mesa", () => {
  const mousepad = MATS[0] ?? MOUSE;

  it("o mousepad é o tapete de até 50 cm", () => {
    expect(sizeOf(drawn(assemble("desk_120", mousepad.item), "tapete").body)[0]).toBeLessThanOrEqual(
      MOUSEPAD_MAX_WIDTH,
    );
  });

  it("na 120, o mousepad sai de baixo do gabinete para a esquerda, com o mouse em cima", () => {
    const keyboard = KEYBOARDS[4] ?? MOUSE;
    const assembled = assemble(
      "desk_120",
      pcItem,
      keyboard.item,
      MOUSE.item,
      mousepad.item,
    );
    const pad = drawn(assembled, "tapete");
    const pc = drawn(assembled, "pc");
    const caseLeft = footprint(pc).minX;
    expect(pc.position).toEqual([0.45, 0.75, -0.05]);
    expect(pad.position[0]).toBeCloseTo(caseLeft - MOUSEPAD_CASE_GAP - sizeOf(pad.body)[0] / 2, 9);
    expect(overlaps(footprint(pad), footprint(pc))).toBe(false);
    expect(inside(footprint(drawn(assembled, "mouse")), footprint(pad))).toBe(true);
  });

  it("sem gabinete na mesa, o mousepad continua centrado sob o mouse", () => {
    const assembled = assemble("desk_120", MOUSE.item, mousepad.item);
    expect(drawn(assembled, "tapete").position[0]).toBeCloseTo(drawn(assembled, "mouse").position[0], 9);
    const onFloor = assemble("desk_120", pcItem, ...monitorItem('27"', 2), MOUSE.item, mousepad.item);
    expect(drawn(onFloor, "tapete").position[0]).toBeCloseTo(drawn(onFloor, "mouse").position[0], 9);
  });

  it.each(DESK_MODEL_IDS)("%s: com o gabinete no tampo, mousepad e gabinete nunca se cruzam e o mouse fica nele", (id) => {
    for (const keyboard of KEYBOARDS) {
      const assembled = assemble(id, pcItem, keyboard.item, MOUSE.item, mousepad.item);
      const pad = footprint(drawn(assembled, "tapete"));
      expect(overlaps(pad, footprint(drawn(assembled, "pc"))), keyboard.id).toBe(false);
      expect(drawn(assembled, "pc").position[1], keyboard.id).toBe(DESK_TOP_Y);
      expect(inside(footprint(drawn(assembled, "mouse")), pad), keyboard.id).toBe(true);
    }
  });

  it.each(DESK_MODEL_IDS)(
    "%s: com monitores e o gabinete ainda no tampo, o mouse continua sobre o mousepad",
    (id) => {
      let withPcOnDesk = 0;
      for (const size of MONITOR_SIZES) {
        for (const quantidade of [1, 2] as const) {
          for (const keyboard of KEYBOARDS) {
            const label = `${quantidade}× ${size}, ${keyboard.id}`;
            const assembled = assemble(
              id,
              pcItem,
              ...monitorItem(size, quantidade),
              keyboard.item,
              MOUSE.item,
              mousepad.item,
            );
            const pc = drawn(assembled, "pc");
            if (pc.position[1] !== DESK_TOP_Y) continue;
            withPcOnDesk += 1;
            const pad = footprint(drawn(assembled, "tapete"));
            expect(overlaps(pad, footprint(pc)), label).toBe(false);
            expect(inside(footprint(drawn(assembled, "mouse")), pad), label).toBe(true);
            expect(problemsOf(id, assembled), label).toEqual([]);
          }
        }
      }
      // Em toda mesa, pelo menos um monitor de 24" deixa o gabinete no tampo.
      expect(withPcOnDesk).toBeGreaterThan(0);
    },
  );
});

describe("footprint com giro", () => {
  const monitor = drawn(assemble("desk_120", ...monitorItem('27"', 1)), "monitor-0");
  const [width, , depth] = sizeOf(monitor.body);

  it.each([Math.PI / 2, -Math.PI / 2])("em %f rad, troca largura e profundidade (o monitor em retrato)", (rotationY) => {
    const area = footprint({ ...monitor, rotationY });
    const [x, , z] = monitor.position;
    expect(area.maxX - area.minX).toBeCloseTo(depth, 9);
    expect(area.maxZ - area.minZ).toBeCloseTo(width, 9);
    expect((area.minX + area.maxX) / 2).toBeCloseTo(x, 9);
    expect((area.minZ + area.maxZ) / 2).toBeCloseTo(z, 9);
  });

  it("sem giro ou com meia volta, fica como a caixa", () => {
    for (const rotationY of [0, Math.PI]) {
      const area = footprint({ ...monitor, rotationY });
      expect(area.maxX - area.minX).toBeCloseTo(width, 9);
      expect(area.maxZ - area.minZ).toBeCloseTo(depth, 9);
    }
  });

  it("a 45°, envolve a caixa girada", () => {
    const area = footprint({ ...monitor, rotationY: Math.PI / 4 });
    expect(area.maxX - area.minX).toBeCloseTo((width + depth) * Math.SQRT1_2, 9);
  });

  it("no tampo, só o segundo monitor gira (para a cadeira)", () => {
    const pairs = COMBINATIONS.filter(({ label }) => label.startsWith("2×")).slice(0, 20);
    for (const id of DESK_MODEL_IDS) {
      for (const { itens } of pairs) {
        for (const item of assemble(id, ...itens).items.filter((entry) => entry.position[1] >= DESK_TOP_Y)) {
          expect(item.rotationY, `${id} ${item.key}`).toBe(item.key === "monitor-1" ? -SECOND_MONITOR_TURN : 0);
        }
      }
    }
  });
});

describe("gabinete no chão e cadeira, com as medidas do contrato", () => {
  it.each(DESK_MODEL_IDS)("%s: o espaço livre do chão cabe o gabinete real de 0,21 × 0,45 × 0,45", (id) => {
    const assembled = assemble(id, pcItem, ...monitorItem("ultrawide", 2));
    const [box] = itemBoxes(drawn(assembled, "pc"));
    expect(box && boxInside(box, pcFloorSpace(id))).toBe(true);
    expect((box?.min[2] ?? 0) - ROOM.backWallZ).toBeGreaterThan(0.02);
  });

  it.each(DESK_MODEL_IDS)("%s: as duas cadeiras ficam no vão, sem bater no gaveteiro nem no braço", (id) => {
    for (const chair of CHAIRS) {
      const assembled = assemble(id, chair.item);
      expect(chairProblems(id, drawn(assembled, "cadeira")), chair.id).toEqual([]);
    }
  });

  it("na gaveteiro, a frente da cadeira fica à frente do gaveteiro (z 0,23)", () => {
    const boxes = itemBoxes(drawn(assemble("desk_120_drawers", (CHAIRS[0] ?? MOUSE).item), "cadeira"));
    const drawers: Box3D = { min: [-0.555, 0, -0.27], max: [-0.155, 0.75, 0.23] };
    expect(boxes.some((box) => boxesCross(box, drawers))).toBe(false);
  });
});

describe("posições absolutas usadas no relatório", () => {
  it("a planta fica à direita da mesa, longe da borda dela, em todas as mesas", () => {
    for (const id of DESK_MODEL_IDS) {
      const [x]: Vec3 = DESK_ANCHORS[id].extras.floor.position;
      expect(x - mainTopRect(DESK_LAYOUTS[id]).maxX, id).toBeGreaterThanOrEqual(0.25);
    }
  });
});

describe("assembleScene: o que os marcadores recebem", () => {
  it("na L, o marcador do monitor fica no centro do par puxado para dentro do tampo", () => {
    for (const size of MONITOR_SIZES) {
      const assembled = assemble("desk_l", ...monitorItem(size, 2));
      // O centro do par: o meio entre a borda de fora de cada tela (a do segundo, girado, na quina da frente).
      const xs = ["monitor-0", "monitor-1"].flatMap((key) => cornersOf(panelSolid(drawn(assembled, key))).map(([x]) => x));
      const center = (Math.min(...xs) + Math.max(...xs)) / 2;
      expect(assembled.slotAnchors.monitor.position[0], size).toBeCloseTo(center, 9);
      expect(assembled.slotAnchors.monitor.position[2]).toBe(DESK_ANCHORS.desk_l.monitor.position[2]);
    }
    // O par de 32" foi puxado para a esquerda: o principal sai do encaixe e o marcador vai junto.
    const pulled = assemble("desk_l", ...monitorItem('32"', 2));
    const [mainX] = drawn(pulled, "monitor-0").position;
    expect(mainX).toBeLessThan(DESK_ANCHORS.desk_l.monitor.position[0] - 0.04);
    expect(pulled.slotAnchors.monitor.position[0]).toBeGreaterThan(mainX);
    expect(pulled.slotAnchors.monitor.position[0]).toBeLessThan(drawn(pulled, "monitor-1").position[0]);
  });

  it.each(DESK_MODEL_IDS)("%s: sem monitor ou com um que cabe no encaixe, o marcador é o socket_monitor", (id) => {
    expect(assemble(id).slotAnchors.monitor).toBe(DESK_ANCHORS[id].monitor);
    expect(assemble(id, ...monitorItem('27"', 1)).slotAnchors.monitor).toBe(DESK_ANCHORS[id].monitor);
  });

  it.each(DESK_MODEL_IDS)("%s: teclado, mouse e tapete apontam os mesmos objetos entre montagens", (id) => {
    const first = assemble(id, (KEYBOARDS[4] ?? MOUSE).item);
    const second = assemble(id, (KEYBOARDS[4] ?? MOUSE).item, MOUSE.item);
    expect(first.slotAnchors.teclado).toBe(DESK_ANCHORS[id].keyboard);
    expect(second.slotAnchors.teclado).toBe(first.slotAnchors.teclado);
    expect(second.slotAnchors.mouse).toBe(DESK_ANCHORS[id].mouse);
    expect(second.slotAnchors.tapete).toBe(DESK_ANCHORS[id].deskmat);
  });
});
