import { readFileSync } from "node:fs";
import path from "node:path";
import { BoxGeometry, Group, Mesh, Object3D, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { groupPieceNames, buildSlotMarkers } from "@/components/scene/markers";
import { buildPartsList, partsListAsText } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { applyJointPoses, applyPanelPose } from "@/lib/models/instance";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { armNodes, MONITOR_ARM, MONITOR_VESA, type MonitorArmModelId } from "@/lib/models/monitor-arm-models";
import { MONITOR_MODELS, type MonitorModelId } from "@/lib/models/monitor-models";
import { findModel } from "@/lib/models/params";
import { CATEGORIES } from "@/lib/pieces/categories";
import type { MonitorFormat } from "@/lib/pieces/options";
import { monitorPiece } from "@/lib/pieces/resolve";
import { ROOM, type Vec3 } from "./anchors";
import {
  assembleScene,
  localBoxOf,
  MONITOR_ARM_KEY,
  MONITOR_GAP,
  monitorArmOf,
  monitorsFit,
  SECOND_MONITOR_TURN,
  shownMonitors,
  sizeOf,
  type AssembledItem,
  type AssembledScene,
} from "./assembly";
import { MONITOR_PANEL } from "./assembly-body";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, mainTopRect, type DeskModelId } from "./desks";
import { framingBoxes } from "./framing-subject";
import { secondMonitorSide } from "./monitors";
import { createEmptyScene, type ItemOf, type Scene, type SceneItem } from "./schema";
import { boxSolid, overlapOnTop, panelSolid, solidCorners, solidsCross, type Solid } from "@/test/monitor-solids";
import { SECOND_MONITOR_SIDES, type MonitorOrientation, type MonitorStand, type SecondMonitorSide } from "./slots";

const ROOT = process.cwd();
const MODELS_DIR = path.join(ROOT, "public", "models");

const MANIFEST: ModelManifest = (() => {
  const result = parseModelManifest(JSON.parse(readFileSync(path.join(MODELS_DIR, "manifest.json"), "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** Os monitores dos casos, pelo formato e pelas polegadas. */
const MONITORS = {
  m24: { formato: "plano", tamanho: 24 },
  m27: { formato: "plano", tamanho: 27 },
  m32: { formato: "plano", tamanho: 32 },
  m27c: { formato: "curvo", tamanho: 27 },
  m34f: { formato: "ultrawide_plano", tamanho: 34 },
  m34c: { formato: "ultrawide_curvo", tamanho: 34 },
  m38c: { formato: "ultrawide_curvo", tamanho: 38 },
  m49s: { formato: "superwide_curvo", tamanho: 49 },
} as const satisfies Record<string, { formato: MonitorFormat; tamanho: number }>;

type MonitorName = keyof typeof MONITORS;

const monitor = (
  name: MonitorName,
  orientacao: MonitorOrientation = "paisagem",
  suporte: MonitorStand | null = "braco",
): SceneItem => ({ slot: "monitor", ...MONITORS[name], orientacao, ...(suporte ? { suporte } : {}) });

/** O segundo monitor, no braço, do lado: à esquerda, com o campo; à direita, sem ele (o padrão). */
const second = (name: MonitorName, orientacao: MonitorOrientation, lado: SecondMonitorSide): SceneItem => ({
  ...monitor(name, orientacao),
  ...(lado === "esquerda" ? { lado } : {}),
});

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

/** A mesma cena com os monitores no pé (sem o campo). */
function onStand(scene: Scene): Scene {
  return {
    ...scene,
    itens: scene.itens.map((item) => {
      if (item.slot !== "monitor") return item;
      const standing = { ...item };
      delete standing.suporte;
      return standing;
    }),
  };
}

function armOf(assembled: AssembledScene): AssembledItem | undefined {
  return assembled.items.find((item) => item.key === MONITOR_ARM_KEY);
}

function monitorsOf(assembled: AssembledScene): AssembledItem[] {
  return assembled.items.filter((item) => item.slot === "monitor" && item.key !== MONITOR_ARM_KEY);
}

interface GltfNode {
  name?: string;
  children?: number[];
  translation?: [number, number, number];
}

/** A hierarquia de nós do GLB do braço, só com as translações, como o GLTFLoader monta. */
function armSkeleton(id: MonitorArmModelId): Object3D {
  const file = findModel(MANIFEST, id)?.file ?? "";
  const buffer = readFileSync(path.join(MODELS_DIR, file));
  const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString("utf8")) as {
    nodes: GltfNode[];
  };
  const build = (index: number): Object3D => {
    const source = gltf.nodes[index] ?? {};
    const object = new Object3D();
    object.name = source.name ?? "";
    object.position.set(...(source.translation ?? [0, 0, 0]));
    for (const child of source.children ?? []) object.add(build(child));
    return object;
  };
  const rootIndex = gltf.nodes.findIndex((candidate) => candidate.name === `${id}_body`);
  return build(rootIndex);
}

interface PosedArm {
  /** Face da placa VESA e direção para onde ela olha, no sistema do site. */
  plates: { position: Vector3; facing: Vector3 }[];
  elbows: Vector3[];
}

/** O braço montado, posado pelas juntas do item (como o site faz na instância). */
function posed(arm: AssembledItem): PosedArm {
  if (arm.body.kind !== "model" || !arm.body.pose) throw new Error("braço sem pose");
  const id = arm.body.model.id as MonitorArmModelId;
  const root = new Group();
  root.position.set(...arm.position);
  root.add(armSkeleton(id));
  applyJointPoses(root, arm.body.pose.joints);
  root.updateMatrixWorld(true);
  const count = MONITOR_ARM.restCollars[id].length;
  const indexes = count === 2 ? ([1, 2] as const) : ([1] as const);
  const world = (name: string) => {
    const object = root.getObjectByName(name);
    if (!object) throw new Error(`sem o nó ${name}`);
    return object;
  };
  return {
    plates: indexes.map((index) => {
      const nodes = armNodes(index);
      const quaternion = world(nodes.head).getWorldQuaternion(new Quaternion());
      return {
        position: world(nodes.socket).getWorldPosition(new Vector3()),
        facing: new Vector3(0, 0, 1).applyQuaternion(quaternion),
      };
    }),
    elbows: indexes.map((index) => world(armNodes(index).upper).getWorldPosition(new Vector3())),
  };
}

/**
 * Ponto VESA do monitor montado, no sistema do site. Em retrato, pelo
 * próprio `applyPanelPose` sobre uma malha do tamanho do painel do GLB.
 */
function vesaOf(item: AssembledItem, monitorItem: ItemOf<"monitor">, portrait: boolean): Vector3 {
  const { modelId, params } = monitorPiece(monitorItem);
  const id = modelId as MonitorModelId;
  const scaleX = params.escala?.x ?? 1;
  const scaleY = params.escala?.y ?? 1;
  const { y, z } = MONITOR_VESA[id];
  const width = MONITOR_MODELS[id].width;
  const height = MONITOR_PANEL.height;
  const group = new Group();
  group.position.set(...item.position);
  group.rotation.set(0, item.rotationY, 0);
  group.scale.set(scaleX, scaleY, 1);
  const panel = new Group();
  panel.name = `${id}_body`;
  const mesh = new Mesh(new BoxGeometry(width, height, 0.05));
  mesh.position.set(0, y, z + 0.025);
  panel.add(mesh);
  group.add(panel);
  applyPanelPose(group, id, portrait, scaleX, scaleY);
  group.updateMatrixWorld(true);
  return panel.localToWorld(new Vector3(0, y, z));
}

const MM = 0.001;
const EPS = 1e-9;

/** O ponto (x, z) do mundo no sistema do monitor (girado com ele): x para a direita da tela, z para onde ela olha. */
function toMonitor(item: AssembledItem, x: number, z: number): [number, number] {
  const [dx, dz] = [x - item.position[0], z - item.position[2]];
  const [cos, sin] = [Math.cos(item.rotationY), Math.sin(item.rotationY)];
  return [dx * cos - dz * sin, dx * sin + dz * cos];
}

/**
 * O cotovelo não encosta na traseira dos monitores: fica `elbowRadius` atrás
 * do plano da carcaça de trás (o do ponto VESA) de cada monitor que ele tem
 * na frente (pela largura da tela, no sistema dela) e, fora de todos, do
 * mais perto; e a coluna dele não cruza o painel de nenhum.
 */
function elbowProblems(elbow: Vector3, monitors: readonly AssembledItem[], backOf: (item: AssembledItem) => number): string[] {
  const { elbowRadius } = MONITOR_ARM;
  const local = monitors.map((item) => ({ item, at: toMonitor(item, elbow.x, elbow.z), half: sizeOf(item.body)[0] / 2 }));
  const inFront = local.filter(({ at: [x], half }) => Math.abs(x) <= half);
  const [nearest] = [...local].sort((a, b) => Math.abs(a.at[0]) - a.half - (Math.abs(b.at[0]) - b.half));
  const problems = (inFront.length > 0 ? inFront : nearest ? [nearest] : [])
    .filter(({ item, at: [, z] }) => z + elbowRadius > backOf(item) + EPS)
    .map(({ item, at: [, z] }) => `cotovelo a ${(backOf(item) - z).toFixed(4)} m da traseira do ${item.key}`);
  const column: Solid = { name: "cotovelo", center: [elbow.x, elbow.y, elbow.z], half: [elbowRadius, 0.05, elbowRadius], rotationY: 0 };
  for (const item of monitors) {
    const panel = panelSolid(item);
    if (panel && overlapOnTop(column, panel)) problems.push(`cotovelo no painel do ${item.key}`);
  }
  return problems;
}

/** Tudo o que a T82 pede de uma cena com braço. */
function expectArmMounted(scene: Scene, expectedModel: MonitorArmModelId): AssembledScene {
  const desk = DESK_LAYOUTS[scene.mesa.modelo as DeskModelId];
  const top = mainTopRect(desk);
  const assembled = assembleScene(scene, MANIFEST);
  const before = assembleScene(onStand(scene), MANIFEST);
  const arm = armOf(assembled);
  expect(arm?.body.kind === "model" && arm.body.model.id).toBe(expectedModel);
  if (!arm || arm.body.kind !== "model" || !arm.body.pose) throw new Error("sem braço");
  expect(arm.slot).toBe("monitor");
  // O braço é uma peça fixa no preto da paleta.
  expect(arm.body.color).toBe("#1e1f24");

  // Poste na borda de trás do tampo da mesa, em cima dele; o grampo não chega à parede nem ao gaveteiro.
  const [poleX, poleY, poleZ] = arm.position;
  expect(poleY).toBe(DESK_TOP_Y);
  expect(poleZ).toBeCloseTo(top.minZ + MONITOR_ARM.edgeOffset, 9);
  expect(poleZ + MONITOR_ARM.clamp.back).toBeGreaterThan(ROOM.backWallZ);
  expect(poleX - MONITOR_ARM.clamp.halfWidth).toBeGreaterThan(top.minX);
  expect(poleX + MONITOR_ARM.clamp.halfWidth).toBeLessThan(top.maxX);
  if (scene.mesa.modelo === "desk_120_drawers") {
    // Gaveteiro do contrato: x de -0,555 a -0,155 e z a partir de -0,27, do chão ao tampo.
    expect(top.minZ + MONITOR_ARM.clampUnderReach).toBeLessThan(-0.27);
  }

  const monitors = monitorsOf(assembled);
  const standing = monitorsOf(before);
  expect(monitors).toHaveLength(standing.length);
  const pose = posed(arm);
  const backOf = (item: AssembledItem) => {
    const entry = scene.itens.filter((candidate) => candidate.slot === "monitor")[Number(item.key.slice(-1))];
    return MONITOR_VESA[(entry ? monitorPiece(entry).modelId : "monitor_27_flat") as MonitorModelId].z;
  };
  const shown = shownMonitors(scene);
  const plates = [...pose.plates];
  // O braço que só alcança o par reto o deixa assim (dois 38" no duplo); no pé, o segundo fica girado.
  const straightened = monitors.some((item, index) => item.rotationY !== standing[index]?.rotationY);
  monitors.forEach((item, index) => {
    const reference = standing[index];
    const shownMonitor = shown[index];
    if (!reference || !shownMonitor) throw new Error("monitor sem par");
    // Mesmo x e a altura do pé sem tapete (no ar, o tapete não o levanta); no máximo vem para a frente.
    if (!straightened) expect(item.position[0]).toBeCloseTo(reference.position[0], 9);
    expect(item.position[1]).toBe(DESK_TOP_Y);
    if (!straightened) expect(item.position[2]).toBeGreaterThanOrEqual(reference.position[2] - EPS);
    expect(item.position[2] - reference.position[2]).toBeLessThanOrEqual(0.25 + EPS);
    expect(item.body.kind === "model" && item.body.parts.part_stand).toBe(false);
    // A placa de um dos braços encosta no ponto VESA dele (até 1 mm), virada para onde ele olha.
    const vesa = vesaOf(item, shownMonitor.item, shownMonitor.portrait);
    const plateIndex = plates.findIndex((plate) => plate.position.distanceTo(vesa) <= MM);
    expect(plateIndex, `${item.key}: placa a ${Math.min(...plates.map((plate) => plate.position.distanceTo(vesa)))} m`).toBeGreaterThanOrEqual(0);
    const [plate] = plates.splice(plateIndex, 1);
    expect(plate?.facing.x).toBeCloseTo(Math.sin(item.rotationY), 6);
    expect(plate?.facing.y).toBeCloseTo(0, 6);
    expect(plate?.facing.z).toBeCloseTo(Math.cos(item.rotationY), 6);
  });
  expect(plates).toHaveLength(0);
  if (straightened) {
    // Reto, como antes do giro: lado a lado, do lado da cena, com a folga entre as bordas, na mesma altura (z).
    const [main, other] = monitors;
    if (!main || !other) throw new Error("o par reto sem os dois");
    expect(other.rotationY).toBe(0);
    const [left, right] = secondMonitorSide(scene) === "esquerda" ? [other, main] : [main, other];
    expect(right.position[0] - sizeOf(right.body)[0] / 2 - (left.position[0] + sizeOf(left.body)[0] / 2)).toBeCloseTo(MONITOR_GAP, 9);
    expect(other.position[2]).toBe(main.position[2]);
  }

  // Cotovelos: nem atrás da parede, nem na traseira dos monitores; colares na faixa e separados; arfagem na faixa.
  for (const elbow of pose.elbows) {
    expect(elbow.z - MONITOR_ARM.elbowRadius).toBeGreaterThanOrEqual(ROOM.backWallZ - EPS);
    expect(elbow.z - poleZ).toBeGreaterThanOrEqual(-MONITOR_ARM.elbowBehindPole - EPS);
    expect(elbowProblems(elbow, monitors, backOf)).toEqual([]);
  }
  const lowers = arm.body.pose.joints.filter((joint) => joint.node.endsWith("_lower"));
  const collars = lowers.map((joint) => joint.position?.[1] ?? Number.NaN);
  for (const collar of collars) {
    expect(collar).toBeGreaterThanOrEqual(MONITOR_ARM.collarMin - EPS);
    expect(collar).toBeLessThanOrEqual(MONITOR_ARM.collarMax + EPS);
  }
  if (collars.length === 2) {
    expect(Math.abs((collars[1] ?? 0) - (collars[0] ?? 0))).toBeGreaterThanOrEqual(MONITOR_ARM.collarGap - EPS);
  }
  for (const joint of arm.body.pose.joints.filter((entry) => entry.node.endsWith("_upper"))) {
    expect(Math.abs(joint.rotation[0])).toBeLessThanOrEqual(MONITOR_ARM.pitchLimit + EPS);
  }
  return assembled;
}

const SINGLE_MONITORS = ["m27", "m27c", "m34c", "m49s"] as const satisfies readonly MonitorName[];

describe("um monitor no braço simples, nas cinco mesas", () => {
  for (const desk of DESK_MODEL_IDS) {
    it.each(SINGLE_MONITORS)(`${desk}: %s`, (id) => {
      const assembled = expectArmMounted(sceneOn(desk, monitor(id)), "monitor_arm_single");
      const [drawn] = monitorsOf(assembled);
      // Poste atrás do centro do monitor; o cotovelo vai para o lado, à esquerda.
      expect(armOf(assembled)?.position[0]).toBeCloseTo(drawn?.position[0] ?? Number.NaN, 9);
      const [elbow] = posed(armOf(assembled) as AssembledItem).elbows;
      expect((elbow?.x ?? 0) - (drawn?.position[0] ?? 0)).toBeLessThan(-0.2);
    });
  }

  it("o 27\" em retrato também vai para o braço, com o painel girado", () => {
    expectArmMounted(sceneOn("desk_140", monitor("m27", "retrato")), "monitor_arm_single");
  });

  it("nas mesas fundas o monitor fica no mesmo lugar; na de 60 cm, vem 5 mm para a frente (braço dobrado)", () => {
    const shiftOn = (desk: DeskModelId) => {
      const scene = sceneOn(desk, monitor("m27"));
      const [armed] = monitorsOf(assembleScene(scene, MANIFEST));
      const [standing] = monitorsOf(assembleScene(onStand(scene), MANIFEST));
      return (armed?.position[2] ?? 0) - (standing?.position[2] ?? 0);
    };
    expect(shiftOn("desk_140")).toBeCloseTo(0, 9);
    expect(shiftOn("desk_160")).toBeCloseTo(0, 9);
    expect(shiftOn("desk_120")).toBeCloseTo(0.005, 9);
  });
});

describe("dois monitores no braço duplo", () => {
  for (const desk of DESK_MODEL_IDS) {
    it.each(SECOND_MONITOR_SIDES)(`${desk}: dois 27", o segundo em retrato, à %s`, (lado) => {
      const scene = sceneOn(desk, monitor("m27"), second("m27", "retrato", lado));
      const assembled = expectArmMounted(scene, "monitor_arm_double");
      const [left, right] = monitorsOf(assembled).sort((a, b) => a.position[0] - b.position[0]);
      expect((lado === "esquerda" ? left : right)?.key).toBe("monitor-1");
      const arm = armOf(assembled) as AssembledItem;
      // Poste no vão entre os dois; cotovelos para fora.
      expect(arm.position[0]).toBeGreaterThan(left?.position[0] ?? Infinity);
      expect(arm.position[0]).toBeLessThan(right?.position[0] ?? -Infinity);
      const elbows = posed(arm).elbows.map((elbow) => elbow.x - arm.position[0]).sort((a, b) => a - b);
      expect(elbows[0]).toBeLessThan(0);
      expect(elbows[1]).toBeGreaterThan(0);
    });
  }

  it("dois ultrawides curvos na desk_160", () => {
    expectArmMounted(sceneOn("desk_160", monitor("m34c"), monitor("m34c")), "monitor_arm_double");
  });

  it("dois ultrawides curvos de 38\" na desk_140: girado o braço não alcança o segundo; o par fica reto, como antes, no duplo", () => {
    const scene = sceneOn("desk_140", monitor("m38c"), monitor("m38c"));
    const assembled = expectArmMounted(scene, "monitor_arm_double");
    expect(monitorsOf(assembled).map((item) => item.rotationY)).toEqual([0, 0]);
    expect(monitorsOf(assembleScene(onStand(scene), MANIFEST)).map((item) => item.rotationY)).toEqual([0, -SECOND_MONITOR_TURN]);
  });

  it("o segundo girado no duplo: a placa vira com ele; o poste fica no vão ou, se dali o braço pede mais avanço, onde os punhos ficam à mesma distância", () => {
    const gapOf = (main: AssembledItem) => main.position[0] + sizeOf(main.body)[0] / 2 + MONITOR_GAP / 2;
    // 27" e 27" em retrato na 160: o poste no meio do vão entre a borda do principal e a quina de dentro do segundo.
    const portrait = expectArmMounted(sceneOn("desk_160", monitor("m27"), monitor("m27", "retrato")), "monitor_arm_double");
    const [main, second] = monitorsOf(portrait);
    if (!main || !second) throw new Error("sem o par");
    expect(second.rotationY).toBe(-SECOND_MONITOR_TURN);
    expect(armOf(portrait)?.position[0]).toBeCloseTo(gapOf(main), 9);
    // Dois ultrawides de 34" na 160: do vão, o segundo (girado, mais à frente) fica longe; o poste vai para a direita.
    for (const scene of [sceneOn("desk_160", monitor("m34c"), monitor("m34c")), sceneOn("desk_120", monitor("m27"), monitor("m27"))]) {
      const wide = expectArmMounted(scene, "monitor_arm_double");
      const [wideMain] = monitorsOf(wide);
      const arm = armOf(wide);
      if (!wideMain || !arm) throw new Error("sem o par");
      expect(arm.position[0]).toBeGreaterThan(gapOf(wideMain) + 0.01);
      const reach = posed(arm).plates.map(({ position, facing }) =>
        Math.hypot(
          position.x - MONITOR_ARM.headReach * facing.x - arm.position[0],
          position.z - MONITOR_ARM.headReach * facing.z - arm.position[2],
        ),
      );
      expect(Math.abs((reach[0] ?? 0) - (reach[1] ?? 1))).toBeLessThan(MM);
    }
  });

  it.each(["desk_120", "desk_140", "desk_160"] as const)("%s: o segundo à esquerda no duplo tem o braço espelhado do da direita em volta do principal, quando o principal fica no mesmo lugar", (desk) => {
    const names = Object.keys(MONITORS) as MonitorName[];
    /** O braço visto do principal: o poste, os cotovelos e as placas (x relativo a ele), da esquerda para a direita. */
    const armAround = (scene: Scene) => {
      const assembled = assembleScene(scene, MANIFEST);
      const [main] = monitorsOf(assembled);
      const arm = armOf(assembled);
      if (!main || !arm || monitorsOf(assembled).length < 2 || arm.body.kind !== "model" || arm.body.model.id !== "monitor_arm_double") return null;
      const relative = (point: Vector3) => [point.x - main.position[0], point.y, point.z] as const;
      const { plates, elbows } = posed(arm);
      const byX = (list: (readonly [number, number, number])[]) => [...list].sort(([a], [b]) => a - b);
      return {
        main: main.position,
        pole: arm.position[0] - main.position[0],
        points: [...byX(elbows.map(relative)), ...byX(plates.map(({ position }) => relative(position)))],
      };
    };
    let mirrored = 0;
    for (const a of names) {
      for (const b of names) {
        for (const orientacao of ["paisagem", MONITORS[b].formato === "plano" ? "retrato" : "paisagem"] as const) {
          const [right, left] = SECOND_MONITOR_SIDES.toReversed().map((lado) => armAround(sceneOn(desk, monitor(a), second(b, orientacao, lado))));
          if (!right || !left || right.main.some((value, axis) => value !== left.main[axis])) continue;
          const label = `${a} + ${b} ${orientacao}`;
          expect(left.pole, label).toBeCloseTo(-right.pole, 9);
          // Cotovelos e placas: o espelho troca a ordem da esquerda para a direita.
          const flipped = [...right.points.slice(0, 2).toReversed(), ...right.points.slice(2).toReversed()];
          left.points.forEach(([x, y, z], index) => {
            const [mx = Number.NaN, my = Number.NaN, mz = Number.NaN] = flipped[index] ?? [];
            expect(x, label).toBeCloseTo(-mx, 6);
            expect(y, label).toBeCloseTo(my, 6);
            expect(z, label).toBeCloseTo(mz, 6);
          });
          mirrored += 1;
        }
      }
    }
    expect(mirrored).toBeGreaterThan(0);
  });

  it("só um dos dois no braço (link feito à mão): o simples, só para ele", () => {
    const scene = sceneOn("desk_160", monitor("m27", "paisagem", null), monitor("m27"));
    const assembled = assembleScene(scene, MANIFEST);
    const arm = armOf(assembled);
    expect(arm?.body.kind === "model" && arm.body.model.id).toBe("monitor_arm_single");
    const [first, second] = monitorsOf(assembled);
    expect(first?.body.kind === "model" && first.body.parts.part_stand).toBe(true);
    expect(second?.body.kind === "model" && second.body.parts.part_stand).toBe(false);
    expect(arm?.position[0]).toBeCloseTo(second?.position[0] ?? Number.NaN, 9);
    // Cotovelo para fora: longe do monitor no pé.
    expect((posed(arm as AssembledItem).elbows[0]?.x ?? 0) - (arm?.position[0] ?? 0)).toBeGreaterThan(0.2);
  });
});

describe("todo par no braço duplo, em todas as mesas", () => {
  const names = Object.keys(MONITORS) as MonitorName[];
  /** O 49" com um ultrawide grande: largo demais para o alcance dos dois braços, girado ou reto (como antes do giro). */
  const beyondReach = (a: MonitorName, b: MonitorName) =>
    [a, b].includes("m49s") && [a, b].some((name) => name === "m34f" || name === "m34c" || name === "m38c");

  const sidedDesks = DESK_MODEL_IDS.flatMap((desk) => SECOND_MONITOR_SIDES.map((lado) => [desk, lado] as const));

  it.each(sidedDesks)("%s, segundo à %s: o duplo segura todo par que cabe (placa no VESA, virada como o monitor, cotovelos atrás), nenhuma tela passa da frente do tampo e nada cruza o teclado nem o mouse", (desk, lado) => {
    for (const a of names) {
      for (const b of names) {
        for (const orientacao of ["paisagem", MONITORS[b].formato === "plano" ? "retrato" : "paisagem"] as const) {
          const scene = sceneOn(desk, monitor(a), second(b, orientacao, lado), { slot: "teclado", formato: "full" }, { slot: "mouse" });
          if (!monitorsFit(scene) || (a === "m49s" && b === "m49s")) continue;
          const label = `${a} + ${b} ${orientacao}`;
          if (beyondReach(a, b)) {
            expect(armOf(assembleScene(scene, MANIFEST)), label).toBeUndefined();
            continue;
          }
          const assembled = expectArmMounted(scene, "monitor_arm_double");
          const peripherals = assembled.items.filter((item) => item.slot === "teclado" || item.slot === "mouse");
          const front = mainTopRect(DESK_LAYOUTS[desk]).maxZ;
          for (const item of monitorsOf(assembled)) {
            const panel = panelSolid(item);
            if (!panel) throw new Error("sem o painel");
            const panelFront = Math.max(...solidCorners(panel).map(([, z]) => z));
            expect(panelFront, `${label}: ${item.key} passa da frente do tampo`).toBeLessThanOrEqual(front + 1e-9);
            for (const peripheral of peripherals) {
              expect(solidsCross(panel, boxSolid(peripheral)), `${label}: ${item.key} × ${peripheral.key}`).toBe(false);
            }
          }
        }
      }
    }
  });
});

describe("o que não muda", () => {
  it("sem suporte, ou com \"pe\", a cena monta exatamente como antes, sem braço", () => {
    const plain = sceneOn("desk_120", monitor("m27", "paisagem", null), monitor("m27", "retrato", null));
    const explicit = sceneOn("desk_120", monitor("m27", "paisagem", "pe"), monitor("m27", "retrato", "pe"));
    const assembled = assembleScene(plain, MANIFEST);
    expect(assembleScene(explicit, MANIFEST)).toEqual(assembled);
    expect(armOf(assembled)).toBeUndefined();
    expect(monitorArmOf(plain)).toBeNull();
  });

  it("as regras da T38 continuam: cabe igual com ou sem braço, e dois 49\" ficam só com o principal", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const pair of [["m27", "m34c"], ["m34c", "m34c"], ["m49s", "m27"], ["m38c", "m38c"]] as const) {
        const scene = sceneOn(desk, monitor(pair[0]), monitor(pair[1]));
        expect(monitorsFit(scene), `${desk} ${pair.join("+")}`).toBe(monitorsFit(onStand(scene)));
      }
    }
    const superwides = sceneOn("desk_160", monitor("m49s"), monitor("m49s"));
    const assembled = assembleScene(superwides, MANIFEST);
    expect(monitorsOf(assembled)).toHaveLength(1);
    expect(armOf(assembled)?.body.kind === "model" && armOf(assembled)?.body).toMatchObject({
      model: { id: "monitor_arm_single" },
    });
    expect(monitorArmOf(superwides)).toBe("single");
  });

  it("sem o manifesto, o braço é a caixa do poste na cor da categoria, no mesmo lugar", () => {
    const scene = sceneOn("desk_160", monitor("m27"), monitor("m27"));
    const withModels = assembleScene(scene, MANIFEST);
    const boxes = assembleScene(scene, null);
    const arm = armOf(boxes);
    expect(arm?.body).toMatchObject({ kind: "box", color: CATEGORIES.monitor_arm.boxColor });
    expect(arm?.position).toEqual(armOf(withModels)?.position);
    expect(monitorsOf(boxes).map((item) => item.position)).toEqual(monitorsOf(withModels).map((item) => item.position));
  });

  it("o tapete não levanta o braço nem os monitores que ele segura", () => {
    const scene = sceneOn("desk_120", monitor("m27"), monitor("m27"), { slot: "tapete", tamanho: "120x60", cor: "#3a86ff" });
    const assembled = expectArmMounted(scene, "monitor_arm_double");
    expect(armOf(assembled)?.position[1]).toBe(DESK_TOP_Y);
    for (const item of monitorsOf(assembled)) expect(item.position[1]).toBe(DESK_TOP_Y);
  });
});

describe("lista de peças, card, marcador e enquadramento", () => {
  const scene = sceneOn("desk_160", monitor("m27"), monitor("m27", "retrato"));

  it("a lista mostra o braço no grupo do monitor, e o texto copiado também", () => {
    const groups = buildPartsList(scene);
    const monitorGroup = groups.find((group) => group.id === "monitor");
    const armLine = monitorGroup?.lines.at(-1);
    expect(armLine).toMatchObject({ name: "Braço articulado duplo", categoryLabel: "Suporte do monitor" });
    expect(partsListAsText(groups)).toContain("- Suporte do monitor: Braço articulado duplo");
    const single = buildPartsList(sceneOn("desk_120", monitor("m27"))).find((group) => group.id === "monitor");
    expect(single?.lines.at(-1)).toMatchObject({ name: "Braço articulado simples" });
  });

  it("o card mostra o braço no grupo do monitor, logo depois dele", () => {
    const parts = cardParts(scene);
    const index = parts.findIndex((part) => part.name === "Braço articulado duplo");
    expect(parts[index]).toEqual({ label: "Suporte do monitor", group: "monitor", name: "Braço articulado duplo" });
    expect(parts[index - 1]?.group).toBe("monitor");
    // O marcador do monitor continua só com os monitores.
    expect(groupPieceNames("monitor", scene)).toEqual(['2× Monitor plano de 27" preto']);
  });

  it("o enquadramento do card inclui o braço e o marcador do monitor fica acima do poste", () => {
    const assembled = assembleScene(scene, MANIFEST);
    const poleTop = DESK_TOP_Y + MONITOR_ARM.poleTop;
    const boxes = framingBoxes(assembled.items, "desk_160");
    expect(boxes.some((box) => box.max[1] >= poleTop && box.min[2] <= (armOf(assembled)?.position[2] ?? 0))).toBe(true);
    const singleScene = sceneOn("desk_160", monitor("m27"));
    const single = assembleScene(singleScene, MANIFEST);
    const marker = buildSlotMarkers(single).find((candidate) => candidate.groupId === "monitor");
    expect(marker?.labelPosition[1]).toBeGreaterThan(poleTop);
    expect(single.monitorTop).toBe(assembleScene(onStand(singleScene), MANIFEST).monitorTop);
  });
});

/** As combinações reais da revisão, com o avanço medido de cada uma (m). */
const REAL_CASES: { name: string; scene: Scene; shift: number }[] = [
  { name: "um 27\" na desk_160", scene: sceneOn("desk_160", monitor("m27")), shift: 0 },
  { name: "um 27\" na desk_120 (60 cm)", scene: sceneOn("desk_120", monitor("m27")), shift: 0.005 },
  { name: "27\" + 27\" em retrato na desk_160", scene: sceneOn("desk_160", monitor("m27"), monitor("m27", "retrato")), shift: 0.135 },
  { name: "dois 27\" na desk_120", scene: sceneOn("desk_120", monitor("m27"), monitor("m27")), shift: 0.135 },
  { name: "dois ultrawides curvos na desk_160", scene: sceneOn("desk_160", monitor("m34c"), monitor("m34c")), shift: 0.025 },
  {
    name: "27\" + 27\" em retrato à esquerda na desk_160",
    scene: sceneOn("desk_160", monitor("m27"), second("m27", "retrato", "esquerda")),
    shift: 0.135,
  },
  { name: "dois 27\" na desk_120, o segundo à esquerda", scene: sceneOn("desk_120", monitor("m27"), second("m27", "paisagem", "esquerda")), shift: 0.135 },
  { name: "dois ultrawides curvos na desk_l, o segundo à esquerda", scene: sceneOn("desk_l", monitor("m34c"), second("m34c", "paisagem", "esquerda")), shift: 0.045 },
];

/**
 * Refaz a cadeia lower → upper → head → socket_vesa só com as medidas do
 * STYLE_KIT (sem o GLB nem `applyJointPoses`) e as juntas de `armJointPoses`,
 * conferindo as ordens de rotação: lower só em Y, upper "YXZ", head "XYZ".
 */
function chainFromStyleKit(arm: AssembledItem): { position: Vector3; facing: Vector3 }[] {
  if (arm.body.kind !== "model" || !arm.body.pose) throw new Error("braço sem pose");
  const { joints } = arm.body.pose;
  const root = new Group();
  root.position.set(...arm.position);
  const ends: Object3D[] = [];
  for (const index of [1, 2] as const) {
    const nodes = armNodes(index);
    const lowerJoint = joints.find((joint) => joint.node === nodes.lower);
    const upperJoint = joints.find((joint) => joint.node === nodes.upper);
    const headJoint = joints.find((joint) => joint.node === nodes.head);
    if (!lowerJoint || !upperJoint || !headJoint) continue;
    expect(lowerJoint.order).toBe("XYZ");
    expect([lowerJoint.rotation[0], lowerJoint.rotation[2]]).toEqual([0, 0]);
    expect(upperJoint.order).toBe("YXZ");
    expect(headJoint.order).toBe("XYZ");
    const lower = new Object3D();
    lower.position.set(0, lowerJoint.position?.[1] ?? Number.NaN, 0);
    lower.rotation.set(0, lowerJoint.rotation[1], 0, "XYZ");
    const upper = new Object3D();
    upper.position.set(0, MONITOR_ARM.elbowRise, MONITOR_ARM.lowerLength);
    upper.rotation.set(upperJoint.rotation[0], upperJoint.rotation[1], upperJoint.rotation[2], "YXZ");
    const head = new Object3D();
    head.position.set(0, 0, MONITOR_ARM.upperLength);
    head.rotation.set(headJoint.rotation[0], headJoint.rotation[1], headJoint.rotation[2], "XYZ");
    const socket = new Object3D();
    socket.position.set(0, 0, MONITOR_ARM.headReach);
    root.add(lower);
    lower.add(upper);
    upper.add(head);
    head.add(socket);
    ends.push(socket);
  }
  root.updateMatrixWorld(true);
  return ends.map((socket) => ({
    position: socket.getWorldPosition(new Vector3()),
    facing: new Vector3(0, 0, 1).applyQuaternion(socket.getWorldQuaternion(new Quaternion())),
  }));
}

/** Frente do painel (`<id>_body`) no GLB, relativa à origem do monitor: a profundidade não escala. */
function panelFrontOf(modelId: string): number {
  const file = findModel(MANIFEST, modelId)?.file ?? "";
  const buffer = readFileSync(path.join(MODELS_DIR, file));
  const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString("utf8")) as {
    nodes: { name?: string; mesh?: number }[];
    meshes: { primitives: { attributes: { POSITION: number } }[] }[];
    accessors: { max?: number[] }[];
  };
  const mesh = gltf.meshes[gltf.nodes.find((node) => node.name === `${modelId}_body`)?.mesh ?? -1];
  return Math.max(...(mesh?.primitives ?? []).map((primitive) => gltf.accessors[primitive.attributes.POSITION]?.max?.[2] ?? Infinity));
}

/** Menor e maior z da caixa da peça montada. */
function zRange(item: AssembledItem): [number, number] {
  const { center, size } = localBoxOf(item.body);
  const z = item.position[2] + center[2];
  return [z - size[2] / 2, z + size[2] / 2];
}

describe("combinações reais: ida e volta da cinemática e o teclado", () => {
  it.each(REAL_CASES)("$name: as juntas, refeitas pelas medidas do STYLE_KIT, põem cada placa no ponto VESA, virada como o monitor", ({ scene }) => {
    const assembled = assembleScene(scene, MANIFEST);
    const arm = armOf(assembled);
    if (!arm || arm.body.kind !== "model" || !arm.body.pose) throw new Error("sem braço");
    const plates = chainFromStyleKit(arm);
    const shown = shownMonitors(scene);
    const monitors = monitorsOf(assembled);
    expect(plates).toHaveLength(monitors.length);
    monitors.forEach((item, index) => {
      const entry = shown[index];
      if (!entry) throw new Error("monitor sem par");
      const vesa = vesaOf(item, entry.item, entry.portrait);
      const distances = plates.map((plate) => plate.position.distanceTo(vesa));
      const nearest = distances.indexOf(Math.min(...distances));
      expect(distances[nearest], item.key).toBeLessThanOrEqual(MM);
      expect(plates[nearest]?.facing.x).toBeCloseTo(Math.sin(item.rotationY), 6);
      expect(plates[nearest]?.facing.z).toBeCloseTo(Math.cos(item.rotationY), 6);
      expect(Math.abs(plates[nearest]?.facing.y ?? 1)).toBeLessThan(1e-6);
    });
  });

  it.each(REAL_CASES)("$name: avança o esperado, fica no tampo; o principal fica atrás do teclado e do mouse, e o segundo, girado, no máximo passa por cima deles, no ar", ({ scene, shift }) => {
    const withPeripherals: Scene = {
      ...scene,
      itens: [...scene.itens, { slot: "teclado", formato: "full" }, { slot: "mouse" }],
    };
    const assembled = assembleScene(withPeripherals, MANIFEST);
    const standing = assembleScene(onStand(withPeripherals), MANIFEST);
    expect(armOf(assembled)).toBeDefined();
    const top = mainTopRect(DESK_LAYOUTS[scene.mesa.modelo as DeskModelId]);
    const keyboard = assembled.items.find((item) => item.slot === "teclado");
    const mouse = assembled.items.find((item) => item.slot === "mouse");
    if (!keyboard || !mouse) throw new Error("sem teclado ou mouse");
    // Teclado e mouse não mudam de lugar com o braço.
    expect(keyboard.position).toEqual(standing.items.find((item) => item.slot === "teclado")?.position);
    expect(mouse.position).toEqual(standing.items.find((item) => item.slot === "mouse")?.position);
    const peripheralsBack = Math.min(zRange(keyboard)[0], zRange(mouse)[0]);
    const monitors = monitorsOf(assembled);
    monitors.forEach((item, index) => {
      const reference = monitorsOf(standing)[index];
      const modelId = item.body.kind === "model" ? item.body.model.id : "";
      expect(item.position[2] - (reference?.position[2] ?? Number.NaN), item.key).toBeCloseTo(shift, 9);
      // Dentro do tampo: a origem e a frente do painel (o corpo sem o pé, que está escondido).
      const [x, , z]: Vec3 = item.position;
      expect(x).toBeGreaterThan(top.minX);
      expect(x).toBeLessThan(top.maxX);
      expect(z).toBeGreaterThan(top.minZ);
      if (item.rotationY === 0) {
        const front = item.position[2] + panelFrontOf(modelId);
        expect(front).toBeLessThan(top.maxZ);
        expect(front, `${item.key}: frente do painel em ${front.toFixed(3)}, teclado/mouse a partir de ${peripheralsBack.toFixed(3)}`).toBeLessThan(peripheralsBack);
        return;
      }
      // O segundo, girado: o braço o puxa para a frente com o principal, e a borda de fora vem ainda mais;
      // o painel pode passar por cima do mouse, mas no ar, sem encostar nele nem no teclado.
      const panel = panelSolid(item);
      if (!panel) throw new Error("sem o painel");
      expect(Math.max(...solidCorners(panel).map(([, cornerZ]) => cornerZ))).toBeLessThan(top.maxZ);
      for (const peripheral of [keyboard, mouse]) {
        expect(solidsCross(panel, boxSolid(peripheral)), `${item.key} × ${peripheral.key}`).toBe(false);
      }
    });
  });
});
