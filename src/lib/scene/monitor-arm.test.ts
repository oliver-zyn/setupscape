import { readFileSync } from "node:fs";
import path from "node:path";
import { BoxGeometry, Group, Mesh, Object3D, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { groupProductNames, buildSlotMarkers } from "@/components/scene/markers";
import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES } from "@/lib/catalog/categories";
import { sceneProductIds } from "@/lib/panel/scene-products";
import { buildPartsList, partsListAsText } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { applyJointPoses, applyPanelPose } from "@/lib/models/instance";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { armNodes, MONITOR_ARM, MONITOR_VESA, type MonitorArmModelId } from "@/lib/models/monitor-arm-models";
import { isMonitorModelId, MONITOR_MODELS } from "@/lib/models/monitor-models";
import { findModel } from "@/lib/models/params";
import { ROOM, type Vec3 } from "./anchors";
import {
  assembleScene,
  localBoxOf,
  MONITOR_ARM_KEY,
  monitorArmOf,
  monitorsFit,
  shownMonitors,
  type AssembledItem,
  type AssembledScene,
} from "./assembly";
import { MONITOR_PANEL } from "./assembly-body";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, mainTopRect, type DeskModelId } from "./desks";
import { framingBoxes } from "./framing-subject";
import { MONITOR_ARM_PRODUCT_IDS, monitorArmProductIds } from "./monitor-arm";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation, MonitorStand } from "./slots";

const ROOT = process.cwd();
const MODELS_DIR = path.join(ROOT, "public", "models");

const MANIFEST: ModelManifest = (() => {
  const result = parseModelManifest(JSON.parse(readFileSync(path.join(MODELS_DIR, "manifest.json"), "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

const MANUAL = (
  JSON.parse(readFileSync(path.join(ROOT, "data", "catalog", "manual.json"), "utf8")) as { produtos: PublicProduct[] }
).produtos;

function manual(id: string): PublicProduct {
  const product = MANUAL.find((candidate) => candidate.id === id);
  if (!product) throw new Error(`${id} fora do manual.json`);
  return product;
}

function monitorProduct(id: string, modelo: string, escala?: { x: number; y: number }): PublicProduct {
  return {
    id,
    categoria: "monitor",
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id: modelo,
    params_3d: escala ? { escala } : {},
  };
}

const PRODUCTS: PublicProduct[] = [
  monitorProduct("m27", "monitor_27_flat"),
  monitorProduct("m27c", "monitor_27_curved"),
  monitorProduct("m34c", "monitor_ultrawide_curved"),
  monitorProduct("m49s", "monitor_superwide_curved"),
  monitorProduct("m24", "monitor_27_flat", { x: 0.89, y: 0.89 }),
  monitorProduct("m43", "monitor_27_flat", { x: 1.59, y: 1.59 }),
  manual(MONITOR_ARM_PRODUCT_IDS.single),
  manual(MONITOR_ARM_PRODUCT_IDS.double),
  manual("desk-mat-120x60-azul"),
  { id: "teclado", categoria: "keyboard", nome: "teclado", marca: "Marca", specs: {}, modelo_3d_id: "keyboard_full", params_3d: {} },
  { id: "mouse", categoria: "mouse", nome: "mouse", marca: "Marca", specs: {}, modelo_3d_id: "mouse_basic", params_3d: {} },
];
const lookup = (id: string) => PRODUCTS.find((product) => product.id === id);
const withoutArms = (id: string) => (id.startsWith("braco-") ? undefined : lookup(id));

const monitor = (
  produto_id: string,
  orientacao: MonitorOrientation = "paisagem",
  suporte: MonitorStand | null = "braco",
): SceneItem => ({ slot: "monitor", produto_id, orientacao, ...(suporte ? { suporte } : {}) });

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

/** A mesma cena com os monitores no pé (sem o campo). */
function onStand(scene: Scene): Scene {
  return {
    ...scene,
    itens: scene.itens.map((item) => (item.slot === "monitor" ? monitor(item.produto_id, item.orientacao, null) : item)),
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
function vesaOf(item: AssembledItem, product: PublicProduct, portrait: boolean): Vector3 {
  const id = isMonitorModelId(product.modelo_3d_id) ? product.modelo_3d_id : "monitor_27_flat";
  const scaleX = product.params_3d.escala?.x ?? 1;
  const scaleY = product.params_3d.escala?.y ?? 1;
  const { y, z } = MONITOR_VESA[id];
  const width = MONITOR_MODELS[id].width;
  const height = MONITOR_PANEL.height;
  const group = new Group();
  group.position.set(...item.position);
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

/** Tudo o que a T82 pede de uma cena com braço. */
function expectArmMounted(scene: Scene, expectedModel: MonitorArmModelId): AssembledScene {
  const desk = DESK_LAYOUTS[scene.mesa.modelo as DeskModelId];
  const top = mainTopRect(desk);
  const assembled = assembleScene(scene, lookup, MANIFEST);
  const before = assembleScene(onStand(scene), lookup, MANIFEST);
  const arm = armOf(assembled);
  expect(arm?.body.kind === "model" && arm.body.model.id).toBe(expectedModel);
  if (!arm || arm.body.kind !== "model" || !arm.body.pose) throw new Error("sem braço");
  expect(arm.slot).toBe("monitor");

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
  const backZ = Math.min(
    ...monitors.map((item) => {
      const product = lookup(scene.itens.filter((entry) => entry.slot === "monitor")[Number(item.key.slice(-1))]?.produto_id ?? "");
      const id = isMonitorModelId(product?.modelo_3d_id) ? product.modelo_3d_id : "monitor_27_flat";
      return item.position[2] + MONITOR_VESA[id].z;
    }),
  );
  const shown = shownMonitors(scene, lookup);
  const plates = [...pose.plates];
  monitors.forEach((item, index) => {
    const reference = standing[index];
    const shownMonitor = shown[index];
    const product = shownMonitor && lookup(shownMonitor.item.produto_id);
    if (!reference || !shownMonitor || !product) throw new Error("monitor sem par");
    // Mesmo x e a altura do pé sem tapete (no ar, o tapete não o levanta); no máximo vem para a frente.
    expect(item.position[0]).toBeCloseTo(reference.position[0], 9);
    expect(item.position[1]).toBe(DESK_TOP_Y);
    expect(item.position[2]).toBeGreaterThanOrEqual(reference.position[2] - EPS);
    expect(item.position[2] - reference.position[2]).toBeLessThanOrEqual(0.25 + EPS);
    expect(item.body.kind === "model" && item.body.parts.part_stand).toBe(false);
    // A placa de um dos braços encosta no ponto VESA dele (até 1 mm), virada para a frente.
    const vesa = vesaOf(item, product, shownMonitor.portrait);
    const plateIndex = plates.findIndex((plate) => plate.position.distanceTo(vesa) <= MM);
    expect(plateIndex, `${item.key}: placa a ${Math.min(...plates.map((plate) => plate.position.distanceTo(vesa)))} m`).toBeGreaterThanOrEqual(0);
    const [plate] = plates.splice(plateIndex, 1);
    expect(plate?.facing.z).toBeCloseTo(1, 6);
  });
  expect(plates).toHaveLength(0);

  // Cotovelos: nem atrás da parede, nem na traseira dos monitores; colares na faixa e separados; arfagem na faixa.
  for (const elbow of pose.elbows) {
    expect(elbow.z - MONITOR_ARM.elbowRadius).toBeGreaterThanOrEqual(ROOM.backWallZ - EPS);
    expect(elbow.z - poleZ).toBeGreaterThanOrEqual(-MONITOR_ARM.elbowBehindPole - EPS);
    expect(elbow.z + MONITOR_ARM.elbowRadius).toBeLessThanOrEqual(backZ + EPS);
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

const SINGLE_MONITORS = ["m27", "m27c", "m34c", "m49s"] as const;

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
      const [armed] = monitorsOf(assembleScene(scene, lookup, MANIFEST));
      const [standing] = monitorsOf(assembleScene(onStand(scene), lookup, MANIFEST));
      return (armed?.position[2] ?? 0) - (standing?.position[2] ?? 0);
    };
    expect(shiftOn("desk_140")).toBeCloseTo(0, 9);
    expect(shiftOn("desk_160")).toBeCloseTo(0, 9);
    expect(shiftOn("desk_120")).toBeCloseTo(0.005, 9);
  });
});

describe("dois monitores no braço duplo", () => {
  for (const desk of DESK_MODEL_IDS) {
    it(`${desk}: dois 27", o segundo em retrato`, () => {
      const scene = sceneOn(desk, monitor("m27"), monitor("m27", "retrato"));
      const assembled = expectArmMounted(scene, "monitor_arm_double");
      const [left, right] = monitorsOf(assembled);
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

  it("só um dos dois no braço (link feito à mão): o simples, só para ele", () => {
    const scene = sceneOn("desk_160", monitor("m27", "paisagem", null), monitor("m27"));
    const assembled = assembleScene(scene, lookup, MANIFEST);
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

describe("o que não muda", () => {
  it("sem suporte, ou com \"pe\", a cena monta exatamente como antes, sem braço", () => {
    const plain = sceneOn("desk_120", monitor("m27", "paisagem", null), monitor("m27", "retrato", null));
    const explicit = sceneOn("desk_120", monitor("m27", "paisagem", "pe"), monitor("m27", "retrato", "pe"));
    const assembled = assembleScene(plain, lookup, MANIFEST);
    expect(assembleScene(explicit, lookup, MANIFEST)).toEqual(assembled);
    expect(armOf(assembled)).toBeUndefined();
    expect(monitorArmOf(plain, lookup)).toBeNull();
    expect(sceneProductIds(plain)).toEqual(["m27"]);
  });

  it("as regras da T38 continuam: cabe igual com ou sem braço, e dois 49\" ficam só com o principal", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const pair of [["m27", "m34c"], ["m34c", "m34c"], ["m49s", "m27"], ["m43", "m43"]] as const) {
        const scene = sceneOn(desk, monitor(pair[0]), monitor(pair[1]));
        expect(monitorsFit(scene, lookup), `${desk} ${pair.join("+")}`).toBe(monitorsFit(onStand(scene), lookup));
      }
    }
    const superwides = sceneOn("desk_160", monitor("m49s"), monitor("m49s"));
    const assembled = assembleScene(superwides, lookup, MANIFEST);
    expect(monitorsOf(assembled)).toHaveLength(1);
    expect(armOf(assembled)?.body.kind === "model" && armOf(assembled)?.body).toMatchObject({
      model: { id: "monitor_arm_single" },
    });
    expect(monitorArmOf(superwides, lookup)).toBe("single");
  });

  it("par largo demais para o alcance (dois 43\" na desk_160): os monitores ficam no pé", () => {
    const scene = sceneOn("desk_160", monitor("m43"), monitor("m43"));
    expect(monitorsFit(scene, lookup)).toBe(true);
    const assembled = assembleScene(scene, lookup, MANIFEST);
    expect(armOf(assembled)).toBeUndefined();
    expect(monitorsOf(assembled)).toEqual(monitorsOf(assembleScene(onStand(scene), lookup, MANIFEST)));
    expect(monitorArmOf(scene, lookup)).toBeNull();
  });

  it("antes de a peça do braço carregar, os monitores ficam no pé", () => {
    const scene = sceneOn("desk_120", monitor("m27"));
    const assembled = assembleScene(scene, withoutArms, MANIFEST);
    expect(armOf(assembled)).toBeUndefined();
    expect(monitorsOf(assembled)).toEqual(monitorsOf(assembleScene(onStand(scene), lookup, MANIFEST)));
  });

  it("sem o manifesto, o braço é a caixa do poste na cor da categoria, no mesmo lugar", () => {
    const scene = sceneOn("desk_160", monitor("m27"), monitor("m27"));
    const withModels = assembleScene(scene, lookup, MANIFEST);
    const boxes = assembleScene(scene, lookup, null);
    const arm = armOf(boxes);
    expect(arm?.body).toMatchObject({ kind: "box", color: CATEGORIES.monitor_arm.boxColor });
    expect(arm?.position).toEqual(armOf(withModels)?.position);
    expect(monitorsOf(boxes).map((item) => item.position)).toEqual(monitorsOf(withModels).map((item) => item.position));
  });

  it("o tapete não levanta o braço nem os monitores que ele segura", () => {
    const scene = sceneOn("desk_120", monitor("m27"), monitor("m27"), { slot: "tapete", produto_id: "desk-mat-120x60-azul" });
    const assembled = expectArmMounted(scene, "monitor_arm_double");
    expect(armOf(assembled)?.position[1]).toBe(DESK_TOP_Y);
    for (const item of monitorsOf(assembled)) expect(item.position[1]).toBe(DESK_TOP_Y);
  });
});

describe("lista de peças, card, marcador e enquadramento", () => {
  const scene = sceneOn("desk_160", monitor("m27"), monitor("m27", "retrato"));

  it("as peças do braço entram na carga da cena: o simples com um monitor, os dois com dois", () => {
    expect(monitorArmProductIds(sceneOn("desk_120", monitor("m27")))).toEqual([MONITOR_ARM_PRODUCT_IDS.single]);
    expect(sceneProductIds(scene)).toEqual(["m27", MONITOR_ARM_PRODUCT_IDS.double, MONITOR_ARM_PRODUCT_IDS.single]);
  });

  it("a lista mostra o braço no grupo do monitor, e o texto copiado também", () => {
    const groups = buildPartsList(scene, lookup);
    const monitorGroup = groups.find((group) => group.id === "monitor");
    const armLine = monitorGroup?.lines.at(-1);
    expect(armLine).toMatchObject({ status: "ready", name: "Braço articulado duplo", categoryLabel: "Suporte do monitor" });
    expect(partsListAsText(groups)).toContain("- Suporte do monitor: Braço articulado duplo");
    // Antes de a peça carregar, a linha espera.
    const loading = buildPartsList(scene, withoutArms).find((group) => group.id === "monitor")?.lines.at(-1);
    expect(loading).toMatchObject({ status: "loading", categoryLabel: "Suporte do monitor" });
  });

  it("o card mostra o braço no grupo do monitor, logo depois dele", () => {
    const parts = cardParts(scene, lookup);
    const index = parts.findIndex((part) => part.name === "Braço articulado duplo");
    expect(parts[index]).toEqual({ label: "Suporte do monitor", group: "monitor", name: "Braço articulado duplo" });
    expect(parts[index - 1]?.group).toBe("monitor");
    // O marcador do monitor continua só com os monitores.
    expect(groupProductNames("monitor", scene, lookup)).toEqual(["2× Marca m27"]);
  });

  it("o enquadramento do card inclui o braço e o marcador do monitor fica acima do poste", () => {
    const assembled = assembleScene(scene, lookup, MANIFEST);
    const poleTop = DESK_TOP_Y + MONITOR_ARM.poleTop;
    const boxes = framingBoxes(assembled.items, "desk_160");
    expect(boxes.some((box) => box.max[1] >= poleTop && box.min[2] <= (armOf(assembled)?.position[2] ?? 0))).toBe(true);
    const singleScene = sceneOn("desk_160", monitor("m27"));
    const single = assembleScene(singleScene, lookup, MANIFEST);
    const marker = buildSlotMarkers(single).find((candidate) => candidate.groupId === "monitor");
    expect(marker?.labelPosition[1]).toBeGreaterThan(poleTop);
    expect(single.monitorTop).toBe(assembleScene(onStand(singleScene), lookup, MANIFEST).monitorTop);
  });
});

/** As combinações reais da revisão, com o avanço medido de cada uma (m). */
const REAL_CASES: { name: string; scene: Scene; shift: number }[] = [
  { name: "um 27\" na desk_160", scene: sceneOn("desk_160", monitor("m27")), shift: 0 },
  { name: "um 27\" na desk_120 (60 cm)", scene: sceneOn("desk_120", monitor("m27")), shift: 0.005 },
  { name: "27\" + 27\" em retrato na desk_160", scene: sceneOn("desk_160", monitor("m27"), monitor("m27", "retrato")), shift: 0.14 },
  { name: "dois 27\" na desk_120", scene: sceneOn("desk_120", monitor("m27"), monitor("m27")), shift: 0.155 },
  { name: "dois ultrawides curvos na desk_160", scene: sceneOn("desk_160", monitor("m34c"), monitor("m34c")), shift: 0.08 },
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
  it.each(REAL_CASES)("$name: as juntas, refeitas pelas medidas do STYLE_KIT, põem cada placa no ponto VESA, de frente", ({ scene }) => {
    const assembled = assembleScene(scene, lookup, MANIFEST);
    const arm = armOf(assembled);
    if (!arm || arm.body.kind !== "model" || !arm.body.pose) throw new Error("sem braço");
    const plates = chainFromStyleKit(arm);
    const shown = shownMonitors(scene, lookup);
    const monitors = monitorsOf(assembled);
    expect(plates).toHaveLength(monitors.length);
    monitors.forEach((item, index) => {
      const entry = shown[index];
      const product = entry && lookup(entry.item.produto_id);
      if (!entry || !product) throw new Error("monitor sem peça");
      const vesa = vesaOf(item, product, entry.portrait);
      const distances = plates.map((plate) => plate.position.distanceTo(vesa));
      const nearest = distances.indexOf(Math.min(...distances));
      expect(distances[nearest], item.key).toBeLessThanOrEqual(MM);
      expect(plates[nearest]?.facing.z).toBeCloseTo(1, 6);
      expect(Math.hypot(plates[nearest]?.facing.x ?? 1, plates[nearest]?.facing.y ?? 1)).toBeLessThan(1e-6);
    });
  });

  it.each(REAL_CASES)("$name: avança o esperado, fica no tampo e a frente do painel fica atrás do teclado e do mouse", ({ scene, shift }) => {
    const withPeripherals: Scene = {
      ...scene,
      itens: [...scene.itens, { slot: "teclado", produto_id: "teclado" }, { slot: "mouse", produto_id: "mouse" }],
    };
    const assembled = assembleScene(withPeripherals, lookup, MANIFEST);
    const standing = assembleScene(onStand(withPeripherals), lookup, MANIFEST);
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
      const front = item.position[2] + panelFrontOf(modelId);
      const [x, , z]: Vec3 = item.position;
      expect(x).toBeGreaterThan(top.minX);
      expect(x).toBeLessThan(top.maxX);
      expect(z).toBeGreaterThan(top.minZ);
      expect(front).toBeLessThan(top.maxZ);
      expect(front, `${item.key}: frente do painel em ${front.toFixed(3)}, teclado/mouse a partir de ${peripheralsBack.toFixed(3)}`).toBeLessThan(peripheralsBack);
    });
  });
});
