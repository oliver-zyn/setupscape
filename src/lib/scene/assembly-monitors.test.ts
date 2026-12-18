import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { sameBodyInPlace } from "@/components/scene/items/item-motion";
import { groupPieceNames } from "@/components/scene/markers";
import { buildPartsList } from "@/lib/parts/parts-list";
import { MONITOR_MODELS } from "@/lib/models/monitor-models";
import { MONITOR_FORMAT_MODELS, type MonitorFormat } from "@/lib/pieces/options";
import { monitorPiece } from "@/lib/pieces/resolve";
import { cardParts } from "@/lib/share-card/card-parts";
import { DESK_ANCHORS, ROOM } from "./anchors";
import { assembleScene, monitorsFit, shownMonitors, sizeOf, type AssembledItem } from "./assembly";
import { MONITOR_GAP, monitorStandWidth, SECOND_MONITOR_TURN } from "./assembly-monitors";
import { MONITOR_PANEL } from "./assembly-body";
import { clampCenter } from "./assembly-peripherals";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import {
  addSecondMonitor,
  setDeskModel,
  setMonitorFormat,
  setMonitorOrientation,
  setMonitorSize,
} from "./edit";
import { portraitBlock, secondMonitorSide } from "./monitors";
import { createEmptyScene, parseScene, type ItemOf, type Scene, type SceneItem } from "./schema";
import {
  monitorSolids,
  overlapOnTop,
  panelSolid,
  solidCorners,
  solidsCross,
  standSolid,
  type Solid,
} from "@/test/monitor-solids";
import { SECOND_MONITOR_SIDES, type MonitorOrientation, type SecondMonitorSide } from "./slots";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** Cada formato em cada tamanho que o editor oferece. */
const MONITORS = {
  m24: { formato: "plano", tamanho: 24 },
  m27: { formato: "plano", tamanho: 27 },
  m32: { formato: "plano", tamanho: 32 },
  m24c: { formato: "curvo", tamanho: 24 },
  m27c: { formato: "curvo", tamanho: 27 },
  m32c: { formato: "curvo", tamanho: 32 },
  m29f: { formato: "ultrawide_plano", tamanho: 29 },
  m34f: { formato: "ultrawide_plano", tamanho: 34 },
  m34c: { formato: "ultrawide_curvo", tamanho: 34 },
  m38c: { formato: "ultrawide_curvo", tamanho: 38 },
  m49s: { formato: "superwide_curvo", tamanho: 49 },
} as const satisfies Readonly<Record<string, { formato: MonitorFormat; tamanho: number }>>;
type MonitorName = keyof typeof MONITORS;
const MONITOR_NAMES = Object.keys(MONITORS) as MonitorName[];

const monitor = (name: MonitorName, orientacao: MonitorOrientation = "paisagem"): ItemOf<"monitor"> => ({
  slot: "monitor",
  ...MONITORS[name],
  orientacao,
});

/** O segundo monitor do lado: à esquerda, com o campo; à direita, sem ele (o padrão). */
const second = (name: MonitorName, orientacao: MonitorOrientation, lado: SecondMonitorSide): SceneItem =>
  lado === "esquerda" ? { ...monitor(name, orientacao), lado } : monitor(name, orientacao);

/** Para que lado de x o segundo fica: 1, à direita; -1, à esquerda. */
const towardOf = (lado: SecondMonitorSide) => (lado === "esquerda" ? -1 : 1);

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function monitorsOf(scene: Scene, manifest: ModelManifest | null = MANIFEST): AssembledItem[] {
  return assembleScene(scene, manifest).items.filter((item) => item.slot === "monitor");
}

function edges(item: AssembledItem): { left: number; right: number } {
  const [width] = sizeOf(item.body);
  return { left: item.position[0] - width / 2, right: item.position[0] + width / 2 };
}

/** Meia largura do pé do monitor: a do modelo do formato, vezes a escala x. */
function standHalf(name: MonitorName): number {
  const piece = monitorPiece(MONITORS[name]);
  return (monitorStandWidth(MONITOR_FORMAT_MODELS[MONITORS[name].formato]) * (piece.params.escala?.x ?? 1)) / 2;
}

/** Os cantos de uma parte do monitor no plano do tampo (x, z). */
function cornersOf(solid: Solid | null): [number, number][] {
  if (!solid) throw new Error("monitor sem o modelo da família");
  return solidCorners(solid);
}

/** Plano da parede da direita (o quarto acaba ali). */
const RIGHT_WALL_X = ROOM.leftWallX + ROOM.width;

/** Só o plano vai para retrato: os outros pedem paisagem. */
const portraitOrNot = (name: MonitorName): MonitorOrientation =>
  MONITORS[name].formato === "plano" ? "retrato" : "paisagem";

/**
 * A quina da frente de dentro do painel do segundo monitor (a mais perto do
 * principal: à direita dele, a mais à esquerda; à esquerda, a mais à
 * direita): em torno dela, ele gira.
 */
function innerCorner(item: AssembledItem, lado: SecondMonitorSide = "direita"): [number, number] {
  const toward = towardOf(lado);
  const [corner] = cornersOf(panelSolid(item)).sort(([a], [b]) => toward * (a - b));
  if (!corner) throw new Error("painel sem cantos");
  return corner;
}

/** A folga entre o principal e o segundo, da borda do principal até `x`, do lado do segundo. */
function gapFrom(main: AssembledItem, x: number, lado: SecondMonitorSide): number {
  return lado === "esquerda" ? edges(main).left - x : x - edges(main).right;
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** O par pelo nome: `m32R+m49s` é um 32" em retrato e um 49" em paisagem, nessa ordem. */
const pairName = (a: MonitorName, first: MonitorOrientation, b: MonitorName, other: MonitorOrientation) =>
  `${a}${first === "retrato" ? "R" : ""}+${b}${other === "retrato" ? "R" : ""}`;

/** As quatro orientações do par (as que o formato aceita; as repetidas, de novo). */
const ORIENTATION_PAIRS = (a: MonitorName, b: MonitorName) =>
  [
    ["paisagem", "paisagem"],
    [portraitOrNot(a), "paisagem"],
    ["paisagem", portraitOrNot(b)],
    [portraitOrNot(a), portraitOrNot(b)],
  ] as const;

/** Cada mesa com o segundo de cada lado. */
const SIDED_DESKS = DESK_MODEL_IDS.flatMap((desk) => SECOND_MONITOR_SIDES.map((lado) => [desk, lado] as const));

/**
 * A frente do tampo que é do teclado e do mouse, pelas medidas do contrato:
 * do teclado completo (0,44 × 0,13) no encaixe ao mouse (0,065 × 0,125) no
 * encaixe dele, até a borda da frente.
 */
function peripheralArea(desk: DeskModelId) {
  const { keyboard, mouse, top } = DESK_ANCHORS[desk];
  return {
    minX: keyboard.position[0] - 0.22,
    maxX: mouse.position[0] + 0.0325,
    minZ: Math.min(keyboard.position[2] - 0.065, mouse.position[2] - 0.0625),
    maxZ: top.maxZ,
  };
}

/** A caixa (alinhada) da frente do teclado e do mouse, como caixa orientada, da altura do tampo para cima. */
function peripheralSolid(desk: DeskModelId): Solid {
  const area = peripheralArea(desk);
  return {
    name: "frente do teclado e do mouse",
    center: [(area.minX + area.maxX) / 2, 1, (area.minZ + area.maxZ) / 2],
    half: [(area.maxX - area.minX) / 2, 1, (area.maxZ - area.minZ) / 2],
    rotationY: 0,
  };
}

/**
 * O par cabe reto, lado a lado com a folga (como antes do giro), do lado do
 * segundo na cena: há um x em que os dois pés ficam no tampo e as duas telas
 * entre as paredes. Dois 49" nunca dividem a mesa. As medidas vêm de cada
 * monitor montado sozinho.
 */
function fitsStraight(desk: DeskModelId, scene: Scene): boolean {
  const pair = scene.itens.filter((item) => item.slot === "monitor");
  if (pair.every((item) => item.slot === "monitor" && item.formato === "superwide_curvo")) return false;
  const [main, other] = pair.map((item) => monitorsOf(sceneOn(desk, { ...item, lado: undefined } as SceneItem))[0]);
  if (!main || !other) return false;
  const { top } = DESK_ANCHORS[desk];
  const width = (item: AssembledItem) => sizeOf(item.body)[0];
  const halfStand = (item: AssembledItem) => Math.max(...cornersOf(standSolid(item)).map(([x]) => x)) - item.position[0];
  // Relativo ao centro do principal: o centro do segundo (do lado dele) e as pontas dos pés e das telas.
  const secondX = towardOf(secondMonitorSide(scene)) * (width(main) / 2 + MONITOR_GAP + width(other) / 2);
  const edgesOf = (center: number, item: AssembledItem) => ({
    stand: [center - halfStand(item), center + halfStand(item)],
    panel: [center - width(item) / 2, center + width(item) / 2],
  });
  const parts = [edgesOf(0, main), edgesOf(secondX, other)];
  const low = Math.max(...parts.flatMap(({ stand, panel }) => [top.minX - (stand[0] ?? 0), ROOM.leftWallX - (panel[0] ?? 0)]));
  const high = Math.min(...parts.flatMap(({ stand, panel }) => [top.maxX - (stand[1] ?? 0), RIGHT_WALL_X - (panel[1] ?? 0)]));
  return low <= high + 1e-9;
}

/**
 * Tudo o que está errado nos monitores da cena montada: os pés (girados com o
 * monitor) fora do tampo, a tela além das paredes ou da borda da frente do
 * tampo; um só, fora do lugar de sempre ou girado; com dois, o principal reto
 * e o segundo do lado da cena (`lado`; sem ele, à direita), girado para a
 * cadeira em torno da quina de dentro, a `MONITOR_GAP` do principal, sem
 * nenhuma parte cruzar a outra, o par fora do encaixe sem precisar e o
 * marcador fora do centro.
 */
function placementProblems(desk: DeskModelId, scene: Scene): string[] {
  const lado = secondMonitorSide(scene);
  const toward = towardOf(lado);
  const assembled = assembleScene(scene, MANIFEST);
  const drawn = assembled.items.filter((item) => item.slot === "monitor");
  const { top, monitor: socket } = DESK_ANCHORS[desk];
  const problems: string[] = [];
  for (const item of drawn) {
    const stand = cornersOf(standSolid(item));
    if (stand.some(([x, z]) => x < top.minX - 1e-9 || x > top.maxX + 1e-9 || z < top.minZ - 1e-9 || z > top.maxZ + 1e-9)) {
      problems.push(`${item.key}: o pé sai do tampo`);
    }
    const panel = cornersOf(panelSolid(item));
    if (panel.some(([x, z]) => x < ROOM.leftWallX - 1e-9 || x > RIGHT_WALL_X + 1e-9 || z < ROOM.backWallZ - 1e-9)) {
      problems.push(`${item.key}: a tela passa da parede`);
    }
    if (panel.some(([, z]) => z > top.maxZ + 1e-9)) {
      problems.push(`${item.key}: a tela passa da frente do tampo`);
    }
    // No pé, nada do monitor entra na frente do teclado e do mouse.
    for (const part of [standSolid(item), panelSolid(item)]) {
      if (part && overlapOnTop(part, peripheralSolid(desk))) problems.push(`${part.name} na frente do teclado e do mouse`);
    }
  }
  const [main, second] = drawn;
  if (!main) return [...problems, "sem o principal"];
  const preferred = clampCenter(socket.position[0], sizeOf(main.body)[0], top.minX, top.maxX);
  if (main.rotationY !== 0) problems.push("o principal girou");
  if (!second) {
    if (!near(main.position[0], preferred)) problems.push(`sozinho, fora do encaixe: ${main.position[0]}`);
    return problems;
  }
  if (Math.sign(second.position[0] - main.position[0]) !== toward) problems.push(`o segundo fora do lado (${lado})`);
  if (second.rotationY === 0) {
    // Reto, como antes do giro: lado a lado, com a folga entre as bordas, na mesma altura (z).
    const outer = lado === "esquerda" ? edges(second).right : edges(second).left;
    if (!near(gapFrom(main, outer, lado), MONITOR_GAP) || second.position[2] !== main.position[2]) {
      problems.push("o segundo reto fora do lado do principal");
    }
  } else {
    if (second.rotationY !== -toward * SECOND_MONITOR_TURN) problems.push(`o segundo com giro ${second.rotationY}`);
    const [innerX, innerZ] = innerCorner(second, lado);
    const mainFront = Math.max(...cornersOf(panelSolid(main)).map(([, z]) => z));
    if (!near(gapFrom(main, innerX, lado), MONITOR_GAP) || !near(innerZ, mainFront)) {
      problems.push(`a quina de dentro do segundo em (${innerX}, ${innerZ})`);
    }
  }
  const mainParts = monitorSolids(main);
  const secondParts = monitorSolids(second);
  for (const a of mainParts) {
    for (const b of secondParts) {
      if (solidsCross(a, b)) problems.push(`${a.name} atravessa ${b.name}`);
    }
  }
  const [mainPanel, secondPanel] = [panelSolid(main), panelSolid(second)];
  if (mainPanel && secondPanel && overlapOnTop(mainPanel, secondPanel)) problems.push("as telas se cruzam no plano do tampo");
  // Fora do encaixe só se precisou: o par encosta num limite do lado para onde andou.
  const shift = main.position[0] - preferred;
  const standXs = drawn.flatMap((item) => cornersOf(standSolid(item)).map(([x]) => x));
  const panelXs = drawn.flatMap((item) => cornersOf(panelSolid(item)).map(([x]) => x));
  const atLimit =
    shift < 0
      ? near(Math.max(...standXs), top.maxX) || near(Math.max(...panelXs), RIGHT_WALL_X)
      : near(Math.min(...standXs), top.minX) || near(Math.min(...panelXs), ROOM.leftWallX);
  if (Math.abs(shift) > 1e-9 && !atLimit) problems.push(`o par andou ${shift} sem precisar`);
  const center = (Math.min(...panelXs) + Math.max(...panelXs)) / 2;
  if (!near(assembled.slotAnchors.monitor.position[0], center)) problems.push("o marcador fora do centro do par");
  return problems;
}

describe("retrato", () => {
  it("o modelo gira só o painel: a largura no tampo é a altura do painel e a borda de baixo fica na mesma folga", () => {
    const [drawn] = monitorsOf(sceneOn("desk_120", monitor("m24", "retrato")));
    expect(drawn?.body.kind).toBe("model");
    if (drawn?.body.kind !== "model") return;
    expect(drawn.body.portrait).toBe(true);
    const [width, height] = sizeOf(drawn.body);
    expect(width).toBeCloseTo(MONITOR_PANEL.height * 0.89, 9);
    expect(height).toBeCloseTo(MONITOR_PANEL.lift * 0.89 + 0.615 * 0.89, 9);
    expect(drawn.rotationY).toBe(0);
  });

  it("a caixa genérica fica de pé com as medidas do modelo em retrato", () => {
    const [drawn] = monitorsOf(sceneOn("desk_120", monitor("m27", "retrato")), null);
    const standing = MONITOR_PANEL.lift + 0.615;
    expect(drawn?.body).toMatchObject({
      kind: "box",
      size: [MONITOR_PANEL.height, standing, MONITOR_MODELS.monitor_27_flat.depth],
      center: [0, standing / 2, 0],
    });
  });

  it("pelo formato: só o plano vai para retrato; ultrawide, superwide e curvo não", () => {
    expect(portraitBlock("plano")).toBeNull();
    expect(portraitBlock("ultrawide_plano")).toBe("ultrawide");
    expect(portraitBlock("ultrawide_curvo")).toBe("ultrawide");
    expect(portraitBlock("superwide_curvo")).toBe("ultrawide");
    expect(portraitBlock("curvo")).toBe("curvo");
  });

  it("o schema recusa o retrato fora do plano; uma cena que chega assim mesmo desenha em paisagem", () => {
    const saved = parseScene(JSON.parse(JSON.stringify(sceneOn("desk_120", monitor("m27c", "retrato")))));
    expect(saved).toEqual({ ok: false, error: "itens[0].orientacao: só o monitor plano fica em retrato" });
    for (const manifest of [null, MANIFEST]) {
      const scene = sceneOn("desk_120", monitor("m34f", "retrato"));
      const [drawn] = monitorsOf(scene, manifest);
      expect(drawn?.body.kind === "model" && drawn.body.portrait).toBe(false);
      expect(shownMonitors(scene)[0]?.portrait).toBe(false);
    }
  });

  it("virar retrato é troca para a animação", () => {
    const landscape = sceneOn("desk_120", monitor("m27"), monitor("m24"));
    const portrait = setMonitorOrientation(landscape, 1, "retrato");
    const before = monitorsOf(landscape)[1];
    const after = monitorsOf(portrait)[1];
    if (!before || !after) throw new Error("sem o segundo monitor");
    expect(sameBodyInPlace(before, after)).toBe(false);
  });
});

describe("o segundo monitor, girado para a cadeira", () => {
  it("gira 20°, no meio da faixa de 15° a 25°", () => {
    expect(SECOND_MONITOR_TURN).toBeCloseTo((20 * Math.PI) / 180, 12);
  });

  it.each(DESK_MODEL_IDS)("%s: um monitor só fica como antes, reto, no encaixe puxado para dentro do tampo", (desk) => {
    for (const name of MONITOR_NAMES) {
      for (const orientacao of ["paisagem", portraitOrNot(name)] as const) {
        const scene = sceneOn(desk, monitor(name, orientacao));
        expect(placementProblems(desk, scene), `${name} ${orientacao}`).toEqual([]);
        const [only] = monitorsOf(scene);
        if (only?.position[0] === DESK_ANCHORS[desk].monitor.position[0]) {
          expect(assembleScene(scene, MANIFEST).slotAnchors.monitor).toBe(DESK_ANCHORS[desk].monitor);
        }
      }
    }
  });

  it("a borda de fora vem para a frente: a frente da tela do segundo sobe 20° da quina de dentro para a de fora", () => {
    const [, second] = monitorsOf(sceneOn("desk_160", monitor("m27"), monitor("m27")));
    if (!second) throw new Error("sem o segundo");
    const panel = panelSolid(second);
    if (!panel) throw new Error("sem o painel");
    // Os dois cantos da frente: os de z maior no sistema do painel, a quina de dentro primeiro.
    const front = solidCorners(panel)
      .filter((_, index) => index >= 2)
      .sort(([a], [b]) => a - b);
    const [[x0, z0] = [0, 0], [x1, z1] = [0, 0]] = front;
    expect(Math.atan2(z1 - z0, x1 - x0)).toBeCloseTo(SECOND_MONITOR_TURN, 9);
    expect(z1).toBeGreaterThan(z0 + 0.2);
  });

  it("na 160, o par de 27\" cabe com o principal no encaixe; na 120, anda o mínimo para o pé do segundo caber", () => {
    const wide = monitorsOf(sceneOn("desk_160", monitor("m27"), monitor("m27")));
    expect(wide[0]?.position[0]).toBe(DESK_ANCHORS.desk_160.monitor.position[0]);
    const narrow = monitorsOf(sceneOn("desk_120", monitor("m27"), monitor("m27")));
    const [, second] = narrow;
    if (!second) throw new Error("sem o segundo");
    expect(narrow[0]?.position[0]).toBeLessThan(DESK_ANCHORS.desk_120.monitor.position[0] - 0.1);
    expect(Math.max(...cornersOf(standSolid(second)).map(([x]) => x))).toBeCloseTo(DESK_ANCHORS.desk_120.top.maxX, 9);
  });

  it.each(SIDED_DESKS)("%s, segundo à %s: todo par que cabe reto cabe (girado ou, se não dá, reto)", (desk, lado) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const [first, other] of ORIENTATION_PAIRS(a, b)) {
          const scene = sceneOn(desk, monitor(a, first), second(b, other, lado));
          // Cabe reto, lado a lado, do lado escolhido: os pés no tampo e as telas entre as paredes em algum x.
          expect(monitorsOf(scene).length === 2, pairName(a, first, b, other)).toBe(fitsStraight(desk, scene));
        }
      }
    }
  });

  it.each(SIDED_DESKS)("%s, segundo à %s: todo par de planos (24\", 27\" e 32\", paisagem ou retrato) fica com o segundo girado", (desk, lado) => {
    const flats = ["m24", "m27", "m32"] as const;
    for (const a of flats) {
      for (const b of flats) {
        for (const first of ["paisagem", "retrato"] as const) {
          for (const other of ["paisagem", "retrato"] as const) {
            const [, drawn] = monitorsOf(sceneOn(desk, monitor(a, first), second(b, other, lado)));
            expect(drawn?.rotationY, pairName(a, first, b, other)).toBe(-towardOf(lado) * SECOND_MONITOR_TURN);
          }
        }
      }
    }
  });

  it("nas mesas fundas, o segundo só fica reto com um 49\" e um ultrawide de 34\" na 140, ou com o 38\" ao lado do 49\" na 160 (girado, passaria da frente do tampo); na 120, o grande que girado chegaria na frente do teclado fica reto", () => {
    const straightOn = (desk: DeskModelId) =>
      MONITOR_NAMES.flatMap((a) =>
        MONITOR_NAMES.flatMap((b) => {
          const [, second] = monitorsOf(sceneOn(desk, monitor(a), monitor(b)));
          return second?.rotationY === 0 ? [pairName(a, "paisagem", b, "paisagem")] : [];
        }),
      );
    expect(straightOn("desk_160")).toEqual(["m49s+m38c"]);
    expect(straightOn("desk_140")).toEqual(["m34f+m49s", "m34c+m49s"]);
    // Dois 34" planos na 120: girado, o segundo entraria na frente do teclado e do mouse.
    const [, second] = monitorsOf(sceneOn("desk_120", monitor("m34f"), monitor("m34f")));
    if (!second) throw new Error("sem o segundo");
    expect(second.rotationY).toBe(0);
  });

  it.each(SIDED_DESKS)("%s, segundo à %s: todo par, no pé, nos dois sentidos: principal no encaixe ou o mínimo fora, quina de dentro com a folga, nada cruza", (desk, lado) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const [first, other] of ORIENTATION_PAIRS(a, b)) {
          const scene = sceneOn(desk, monitor(a, first), second(b, other, lado));
          expect(placementProblems(desk, scene), pairName(a, first, b, other)).toEqual([]);
        }
      }
    }
  });
});

describe("o segundo monitor à esquerda", () => {
  it.each(DESK_MODEL_IDS)("%s: sem o campo ou com \"direita\", a montagem é a mesma (a de antes da escolha)", (desk) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        const plain = sceneOn(desk, monitor(a), monitor(b));
        const right = sceneOn(desk, monitor(a), { ...monitor(b), lado: "direita" } as SceneItem);
        expect(assembleScene(right, MANIFEST), `${a}+${b}`).toEqual(assembleScene(plain, MANIFEST));
      }
    }
  });

  // O painel conta com isso: o aviso do segundo que não cabe não manda trocar o lado (não adiantaria).
  it.each(DESK_MODEL_IDS)("%s: o encaixe do par não depende do lado (pé e braço, paisagem e retrato, com teclado e mouse)", (desk) => {
    const orientations = (name: MonitorName): MonitorOrientation[] =>
      portraitBlock(MONITORS[name].formato) ? ["paisagem"] : ["paisagem", "retrato"];
    const differ: string[] = [];
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const first of orientations(a)) {
          for (const other of orientations(b)) {
            for (const suporte of ["pe", "braco"] as const) {
              const fitOn = (lado: SecondMonitorSide) =>
                monitorsFit(
                  sceneOn(
                    desk,
                    { ...monitor(a, first), suporte },
                    { ...second(b, other, lado), suporte } as SceneItem,
                    { slot: "teclado", formato: "full" },
                    { slot: "mouse" },
                  ),
                  MANIFEST,
                );
              if (fitOn("direita") !== fitOn("esquerda")) differ.push(`${a} ${first} + ${b} ${other}, ${suporte}`);
            }
          }
        }
      }
    }
    expect(differ).toEqual([]);
  });

  it("um 27\" em paisagem e um 24\" em retrato: o principal no encaixe, o segundo à esquerda, girado +20°, com a folga na quina, e o marcador no centro do conjunto", () => {
    const scene = sceneOn("desk_140", monitor("m27"), second("m24", "retrato", "esquerda"));
    const assembled = assembleScene(scene, MANIFEST);
    const [first, other] = assembled.items.filter((item) => item.slot === "monitor");
    if (!first || !other) throw new Error("faltou monitor");
    expect([first.key, other.key]).toEqual(["monitor-0", "monitor-1"]);
    expect(first.position[0]).toBe(DESK_ANCHORS.desk_140.monitor.position[0]);
    expect(first.rotationY).toBe(0);
    expect(other.rotationY).toBe(SECOND_MONITOR_TURN);
    expect(other.position[0]).toBeLessThan(first.position[0]);
    const [innerX, innerZ] = innerCorner(other, "esquerda");
    expect(edges(first).left - innerX).toBeCloseTo(MONITOR_GAP, 9);
    expect(innerZ).toBeCloseTo(first.position[2] + MONITOR_MODELS.monitor_27_flat.front, 9);
    const outer = Math.min(...cornersOf(panelSolid(other)).map(([x]) => x));
    expect(assembled.slotAnchors.monitor.position[0]).toBeCloseTo((outer + edges(first).right) / 2, 9);
  });

  it("a borda de fora vem para a frente: a frente da tela do segundo sobe 20° da quina de dentro para a de fora", () => {
    const [, other] = monitorsOf(sceneOn("desk_160", monitor("m27"), second("m27", "paisagem", "esquerda")));
    if (!other) throw new Error("sem o segundo");
    const panel = panelSolid(other);
    if (!panel) throw new Error("sem o painel");
    // Os dois cantos da frente, da quina de dentro (a da direita) para a de fora.
    const front = solidCorners(panel)
      .filter((_, index) => index >= 2)
      .sort(([a], [b]) => b - a);
    const [[x0, z0] = [0, 0], [x1, z1] = [0, 0]] = front;
    expect(Math.atan2(z1 - z0, x0 - x1)).toBeCloseTo(SECOND_MONITOR_TURN, 9);
    expect(z1).toBeGreaterThan(z0 + 0.2);
  });

  it.each(DESK_MODEL_IDS)("%s: com o principal no mesmo lugar nos dois lados, o segundo à esquerda é o espelho do da direita em volta do principal", (desk) => {
    let mirrored = 0;
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const [first, other] of ORIENTATION_PAIRS(a, b)) {
          const [rightMain, rightSecond] = monitorsOf(sceneOn(desk, monitor(a, first), second(b, other, "direita")));
          const [leftMain, leftSecond] = monitorsOf(sceneOn(desk, monitor(a, first), second(b, other, "esquerda")));
          if (!rightMain || !leftMain || !rightSecond || !leftSecond) continue;
          if (rightMain.position[0] !== leftMain.position[0] || rightSecond.rotationY !== -leftSecond.rotationY) continue;
          const name = pairName(a, first, b, other);
          expect(leftMain.position, name).toEqual(rightMain.position);
          expect(leftSecond.position[0] - leftMain.position[0], name).toBeCloseTo(rightMain.position[0] - rightSecond.position[0], 9);
          expect(leftSecond.position[2], name).toBeCloseTo(rightSecond.position[2], 9);
          mirrored += 1;
        }
      }
    }
    // Nas mesas estreitas, o par grande anda para caber (para lados opostos); ainda assim, toda mesa tem pares comparados.
    expect(mirrored).toBeGreaterThan(10);
  });

  it("o mouse fica à direita do teclado: à esquerda, menos pares grandes ficam retos na 120; nas mesas fundas, os mesmos da direita", () => {
    const straightOn = (desk: DeskModelId, lado: SecondMonitorSide) =>
      MONITOR_NAMES.flatMap((a) =>
        MONITOR_NAMES.flatMap((b) => {
          const [, drawn] = monitorsOf(sceneOn(desk, monitor(a), second(b, "paisagem", lado)));
          return drawn?.rotationY === 0 ? [pairName(a, "paisagem", b, "paisagem")] : [];
        }),
      );
    for (const desk of DESK_MODEL_IDS) {
      const [right, left] = [straightOn(desk, "direita"), straightOn(desk, "esquerda")];
      // Nenhum par que fica girado à direita fica reto à esquerda.
      expect(left.filter((pair) => !right.includes(pair)), desk).toEqual([]);
    }
    expect(straightOn("desk_160", "esquerda")).toEqual(["m49s+m38c"]);
    expect(straightOn("desk_140", "esquerda")).toEqual(["m34f+m49s", "m34c+m49s"]);
    // Dois 34" planos na 120: à direita, girado, o segundo entraria na frente do mouse; à esquerda, gira.
    const pair = (lado: SecondMonitorSide) => monitorsOf(sceneOn("desk_120", monitor("m34f"), second("m34f", "paisagem", lado)))[1];
    expect(pair("direita")?.rotationY).toBe(0);
    expect(pair("esquerda")?.rotationY).toBe(SECOND_MONITOR_TURN);
  });

  it.each(DESK_MODEL_IDS)("%s: o par que não cabe à esquerda deixa só o principal; o segundo nunca vai para a direita sozinho", (desk) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        const scene = sceneOn(desk, monitor(a), second(b, "paisagem", "esquerda"));
        const drawn = monitorsOf(scene);
        expect(drawn.length === 2, `${a}+${b}`).toBe(monitorsFit(scene, MANIFEST));
        if (drawn.length === 1) expect(shownMonitors(scene).map((entry) => entry.shown)).toEqual([true, false]);
        const [main, other] = drawn;
        if (main && other) expect(other.position[0], `${a}+${b}`).toBeLessThan(main.position[0]);
      }
    }
    // Dois 49" não cabem em nenhuma mesa, de nenhum lado.
    expect(monitorsFit(sceneOn(desk, monitor("m49s"), second("m49s", "paisagem", "esquerda")), MANIFEST)).toBe(false);
  });
});

describe("dois monitores lado a lado", () => {
  it("um 27\" em paisagem e um 24\" em retrato: o principal no encaixe, o segundo à direita, girado, com a folga na quina, e o marcador no centro do conjunto", () => {
    const scene = sceneOn("desk_140", monitor("m27"), monitor("m24", "retrato"));
    const assembled = assembleScene(scene, MANIFEST);
    const [first, second] = assembled.items.filter((item) => item.slot === "monitor");
    if (!first || !second) throw new Error("faltou monitor");
    expect(first.key).toBe("monitor-0");
    expect(second.key).toBe("monitor-1");
    expect(first.position[0]).toBe(DESK_ANCHORS.desk_140.monitor.position[0]);
    expect(first.rotationY).toBe(0);
    expect(second.rotationY).toBe(-SECOND_MONITOR_TURN);
    const [innerX, innerZ] = innerCorner(second);
    expect(innerX - edges(first).right).toBeCloseTo(MONITOR_GAP, 9);
    expect(innerZ).toBeCloseTo(first.position[2] + MONITOR_MODELS.monitor_27_flat.front, 9);
    const outer = Math.max(...cornersOf(panelSolid(second)).map(([x]) => x));
    expect(assembled.slotAnchors.monitor.position[0]).toBeCloseTo((edges(first).left + outer) / 2, 9);
  });

  it.each(DESK_MODEL_IDS)("%s: dois em retrato cabem, com o principal no encaixe", (desk) => {
    const scene = sceneOn(desk, monitor("m27", "retrato"), monitor("m27", "retrato"));
    expect(monitorsFit(scene, MANIFEST)).toBe(true);
    const drawn = monitorsOf(scene);
    expect(drawn).toHaveLength(2);
    expect(drawn[0]?.position[0]).toBeCloseTo(DESK_ANCHORS[desk].monitor.position[0], 9);
    expect(drawn.map((item) => item.rotationY)).toEqual([0, -SECOND_MONITOR_TURN]);
  });

  it.each(DESK_MODEL_IDS)("%s: dois 49\" não cabem; só o principal aparece, com o pé no tampo e a tela fora da parede", (desk) => {
    const scene = sceneOn(desk, monitor("m49s"), monitor("m49s"));
    expect(monitorsFit(scene, MANIFEST)).toBe(false);
    const drawn = monitorsOf(scene);
    expect(drawn.map((item) => item.key)).toEqual(["monitor-0"]);
    const [only] = drawn;
    if (!only) throw new Error("sem monitor");
    const { top } = DESK_ANCHORS[desk];
    expect(only.position[0] - standHalf("m49s")).toBeGreaterThanOrEqual(top.minX - 1e-9);
    expect(only.position[0] + standHalf("m49s")).toBeLessThanOrEqual(top.maxX + 1e-9);
    expect(edges(only).left).toBeGreaterThanOrEqual(ROOM.leftWallX);
  });

  it("a largura do pé é a do modelo (0,26 nos 27\", 0,30 no ultrawide, 0,38 no superwide), vezes a escala x", () => {
    expect(monitorStandWidth("monitor_27_flat")).toBe(0.26);
    expect(monitorStandWidth("monitor_27_curved")).toBe(0.26);
    expect(monitorStandWidth("monitor_ultrawide_flat")).toBe(0.3);
    expect(monitorStandWidth("monitor_ultrawide_curved")).toBe(0.3);
    expect(monitorStandWidth("monitor_superwide_curved")).toBe(0.38);
    expect(monitorStandWidth(null)).toBe(0.26);
    // O superwide sozinho na desk_120: o pé de 0,38 cabe no tampo, centrado no encaixe.
    const [only] = monitorsOf(sceneOn("desk_120", monitor("m49s")));
    expect(only?.position[0]).toBeCloseTo(DESK_ANCHORS.desk_120.monitor.position[0], 9);
    expect(only ? sizeOf(only.body)[0] : 0).toBeCloseTo(1.159, 9);
  });

  it.each(DESK_MODEL_IDS)("%s: dois superwide (49\" 32:9) nunca cabem, com ou sem o manifesto", (desk) => {
    const scene = sceneOn(desk, monitor("m49s"), monitor("m49s"));
    expect(monitorsFit(scene, MANIFEST)).toBe(false);
    expect(monitorsFit(scene, null)).toBe(false);
    expect(monitorsOf(scene).map((item) => item.key)).toEqual(["monitor-0"]);
  });

  it.each(SIDED_DESKS)("%s, segundo à %s: todo par que cabe tem os pés no tampo e as telas entre as paredes", (desk, lado) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const orientacao of ["paisagem", portraitOrNot(b)] as const) {
          const scene = sceneOn(desk, monitor(a, portraitOrNot(a)), second(b, orientacao, lado));
          const drawn = monitorsOf(scene);
          expect(drawn).toHaveLength(monitorsFit(scene, MANIFEST) ? 2 : 1);
          expect(placementProblems(desk, scene), pairName(a, portraitOrNot(a), b, orientacao)).toEqual([]);
        }
      }
    }
  });

  it.each(SIDED_DESKS)("%s, segundo à %s: sem o manifesto (servidor), as caixas decidem e põem igual ao modelo, com o mesmo giro", (desk, lado) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const orientacao of ["paisagem", portraitOrNot(a)] as const) {
          const scene = sceneOn(desk, monitor(a, orientacao), second(b, "paisagem", lado));
          expect(monitorsFit(scene, null)).toBe(monitorsFit(scene, MANIFEST));
          const poses = (manifest: ModelManifest | null) =>
            monitorsOf(scene, manifest).map((item) => [item.position, item.rotationY]);
          expect(poses(null)).toEqual(poses(MANIFEST));
        }
      }
    }
  });

  it('o painel confere a edição antes: dois ultrawides de 38" não cabem na desk_120; com o segundo plano em retrato, cabem', () => {
    const one = sceneOn("desk_120", monitor("m38c"));
    const pair = addSecondMonitor(one);
    expect(monitorsFit(pair, MANIFEST)).toBe(false);
    const mixed = setMonitorOrientation(setMonitorSize(setMonitorFormat(pair, 1, "plano"), 1, 32), 1, "retrato");
    expect(monitorsFit(mixed, MANIFEST)).toBe(true);
    expect(monitorsFit(setMonitorOrientation(mixed, 1, "paisagem"), MANIFEST)).toBe(true);
    expect(monitorsFit(setDeskModel(pair, "desk_140"), MANIFEST)).toBe(true);
  });
});

/** As linhas de monitor da lista de peças: nome com a nota e quantidade. */
function monitorListLines(scene: Scene): (readonly [string, number])[] {
  const lines = buildPartsList(scene).find((group) => group.id === "monitor")?.lines ?? [];
  return lines.map((line) => [line.name, line.quantity] as const);
}

const UW38 = 'Monitor ultrawide curvo de 38" preto';

describe("o par que não cabe na mesa", () => {
  it('troca de mesa: dois ultrawides de 38" cabem na desk_140; na desk_120 o segundo sai da cena, da lista do 2×, do card e do marcador', () => {
    const wide = sceneOn("desk_140", monitor("m38c"), monitor("m38c"));
    expect(monitorsOf(wide)).toHaveLength(2);
    expect(shownMonitors(wide).map((entry) => entry.shown)).toEqual([true, true]);
    expect(monitorListLines(wide)).toEqual([[UW38, 2]]);

    const narrow = setDeskModel(wide, "desk_120");
    expect(narrow.itens.filter((item) => item.slot === "monitor")).toHaveLength(2);
    expect(monitorsOf(narrow).map((item) => item.key)).toEqual(["monitor-0"]);
    expect(shownMonitors(narrow).map((entry) => entry.shown)).toEqual([true, false]);
    expect(monitorListLines(narrow)).toEqual([
      [UW38, 1],
      [`${UW38} (não coube na mesa)`, 1],
    ]);
    expect(cardParts(narrow).map((part) => part.name)).toEqual([UW38]);
    expect(groupPieceNames("monitor", narrow)).toEqual([UW38]);
  });

  it('dois superwides de 49": a cena desenha um, e lista, card e marcador contam um', () => {
    const scene = sceneOn("desk_160", monitor("m49s"), monitor("m49s"));
    const name = 'Monitor superwide curvo de 49" preto';
    expect(monitorsOf(scene)).toHaveLength(1);
    expect(shownMonitors(scene).map((entry) => entry.shown)).toEqual([true, false]);
    expect(monitorListLines(scene)).toEqual([
      [name, 1],
      [`${name} (não coube na mesa)`, 1],
    ]);
    expect(cardParts(scene).map((part) => part.name)).toEqual([name]);
    expect(groupPieceNames("monitor", scene)).toEqual([name]);
  });
});

const M27 = 'Monitor plano de 27" preto';
const M24 = 'Monitor plano de 24" preto';

describe("lista de peças e card", () => {
  it("dois iguais viram 2×; diferentes ficam um por linha, com o retrato marcado", () => {
    const same = sceneOn("desk_120", monitor("m27"), monitor("m27"));
    expect(monitorListLines(same)).toEqual([[M27, 2]]);
    expect(cardParts(same).map((part) => part.name)).toEqual([`2× ${M27}`]);
    const mixed = sceneOn("desk_120", monitor("m27"), monitor("m24", "retrato"));
    expect(monitorListLines(mixed)).toEqual([
      [M27, 1],
      [`${M24} (retrato)`, 1],
    ]);
    expect(cardParts(mixed).map((part) => part.name)).toEqual([M27, M24]);
  });

  it("o mesmo monitor em paisagem e em retrato: duas linhas na lista, 2× no card e no marcador", () => {
    const scene = sceneOn("desk_120", monitor("m24"), monitor("m24", "retrato"));
    expect(monitorListLines(scene)).toEqual([
      [M24, 1],
      [`${M24} (retrato)`, 1],
    ]);
    expect(cardParts(scene).map((part) => part.name)).toEqual([`2× ${M24}`]);
    expect(groupPieceNames("monitor", scene)).toEqual([`2× ${M24}`]);
  });

  it("outra cor é outro monitor: uma linha para cada", () => {
    const scene = sceneOn("desk_120", monitor("m27"), { ...monitor("m27"), cor: "#f1f1f1" } as SceneItem);
    expect(monitorListLines(scene)).toEqual([
      [M27, 1],
      ['Monitor plano de 27" branco', 1],
    ]);
  });

  it("ultrawide pedindo retrato (cena que não passou pelo schema) aparece em paisagem também na lista", () => {
    const scene = sceneOn("desk_120", monitor("m34f", "retrato"));
    expect(monitorListLines(scene)).toEqual([['Monitor ultrawide plano de 34" preto', 1]]);
  });
});

describe("papel de parede nas telas (T88)", () => {
  const dressed = (name: MonitorName, orientacao: MonitorOrientation, papel_de_parede: "floresta" | "galaxia", suporte?: "braco"): SceneItem => ({
    slot: "monitor",
    ...MONITORS[name],
    orientacao,
    papel_de_parede,
    ...(suporte ? { suporte } : {}),
  });

  it("cada tela leva o seu papel na proporção da família; sem papel, o corpo não ganha o campo", () => {
    const [ultrawide, portrait] = monitorsOf(
      sceneOn("desk_l", dressed("m34c", "paisagem", "floresta"), dressed("m24", "retrato", "galaxia")),
    );
    expect(ultrawide?.body).toMatchObject({ kind: "model", wallpaper: { theme: "floresta" } });
    expect(ultrawide?.body.kind === "model" && ultrawide.body.wallpaper?.aspect).toBeCloseTo(21 / 9);
    expect(portrait?.body).toMatchObject({ kind: "model", portrait: true, wallpaper: { theme: "galaxia" } });
    expect(portrait?.body.kind === "model" && portrait.body.wallpaper?.aspect).toBeCloseTo(16 / 9);

    const [plain] = monitorsOf(sceneOn("desk_l", monitor("m49s")));
    expect(plain?.body.kind).toBe("model");
    expect(Object.hasOwn(plain!.body, "wallpaper")).toBe(false);
  });

  it("no braço e na caixa genérica: o braço mantém o papel; a caixa fica sem ele", () => {
    const armedScene = sceneOn("desk_l", dressed("m27", "retrato", "floresta", "braco"));
    const [armed] = monitorsOf(armedScene);
    expect(armed?.body.kind === "model" && armed.body.parts.part_stand).toBe(false);
    expect(armed?.body).toMatchObject({ portrait: true, wallpaper: { theme: "floresta" } });

    const [superwide] = monitorsOf(sceneOn("desk_l", dressed("m49s", "paisagem", "galaxia")));
    expect(superwide?.body.kind === "model" && superwide.body.wallpaper?.aspect).toBeCloseTo(32 / 9);

    const [box] = monitorsOf(sceneOn("desk_l", dressed("m27", "paisagem", "floresta")), null);
    expect(box?.body.kind).toBe("box");
    expect(Object.hasOwn(box!.body, "wallpaper")).toBe(false);
  });
});
