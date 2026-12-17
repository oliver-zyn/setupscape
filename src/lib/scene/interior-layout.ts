import { Euler, Vector3 } from "three";
import type { CaseModelId } from "@/lib/models/case-models";
import {
  boardSocket,
  cableDropNode,
  cableFootNode,
  CASE_FAN_SIZE,
  CASE_INTERIOR,
  fanTurnOf,
  GPU_POWER_PLUGS,
  GPU_SOCKETS,
  HOSE_SOCKETS,
  hoseControlPoints,
  INTERIOR_TURNS,
  lodInteriorNode,
  MOTHERBOARD_OF,
  MOTHERBOARD_SOCKETS,
  PCIE_CABLE_FLOOR,
  pcieCablePose,
  PUMP_OUTLET,
  PUMP_PARTS,
  RADIATOR_OUTLET,
  ramSocket,
  SINGLE_PLUG_SHIFT,
  type CaseFanModelId,
  type EulerTuple,
  type PcieCableId,
} from "@/lib/models/interior-models";
import { socketOf, type InteriorSocketModelId, type SocketPosition } from "@/lib/models/interior-sockets";
import {
  COOLER_MODELS,
  FAN_PLACES,
  RADIATOR_MODELS,
  resolveInterior,
  type ResolvedInterior,
} from "@/lib/pieces/interior";
import type { Vec3 } from "./anchors";
import type { ItemOf } from "./schema";

/*
 * O interior do PC montado pelos encaixes (STYLE_KIT.md, "Interior do PC"):
 * cada peça com o modelo, a posição e o giro no sistema do gabinete (dentro
 * do grupo espelhado dele, sem a escala, que é 1), a cor do `paint_main`, as
 * partes, o RGB e a pose dos nós dos cabos. Puro, pela tabela de encaixes
 * (`interior-sockets.ts`): sai igual com ou sem os GLBs, e o teste confere.
 */

/** Ajuste de um nó do GLB pelo nome: a altura (`y`) e o estiramento vertical (`scaleY`). */
export interface NodeAdjust {
  node: string;
  y?: number;
  scaleY?: number;
}

/** Uma peça do interior, no sistema do gabinete. */
export interface InteriorPart {
  /** Estável entre montagens: `key` do React. */
  key: string;
  modelId: string;
  position: Vec3;
  rotation: EulerTuple;
  /** Cor do `paint_main`; sem ela, a do GLB. */
  color?: string;
  /** Visibilidade das partes `part_*` (a bomba: anel ou tela). */
  parts?: Readonly<Record<string, boolean>>;
  /** RGB apagado: o `emissive_rgb` vira um material escuro, sem brilho. */
  rgbOff?: boolean;
  /** Pose dos nós (a descida dos cabos PCIe). */
  nodes?: readonly NodeAdjust[];
}

export interface InteriorLayout {
  caseId: CaseModelId;
  parts: readonly InteriorPart[];
  /** Pontos de controle das mangueiras do water cooler (`hoseControlPoints`); vazio sem water cooler. */
  hoses: readonly (readonly Vec3[])[];
  /** Nós do gabinete que saem quando as peças aparecem: o interior simplificado e as `part_fan_N`. */
  hiddenNodes: readonly string[];
}

const NO_TURN: EulerTuple = [0, 0, 0, "XYZ"];
const PART_FANS = ["part_fan_1", "part_fan_2", "part_fan_3"] as const;
/** A mangueira se afasta da placa para o vidro: -X do gabinete. */
const TOWARD_GLASS: SocketPosition = [-1, 0, 0];

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function vec([x, y, z]: SocketPosition): Vec3 {
  return [round(x), round(y), round(z)];
}

function plus(a: SocketPosition, b: SocketPosition): Vec3 {
  return vec([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
}

function minus(a: SocketPosition, b: SocketPosition): Vec3 {
  return vec([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
}

/** O vetor girado pelo Euler do three.js. */
function turned(point: SocketPosition, [x, y, z, order]: EulerTuple): Vec3 {
  const result = new Vector3(...point).applyEuler(new Euler(x, y, z, order));
  return vec([result.x, result.y, result.z]);
}

/** O encaixe que a tabela tem que ter: sem ele, a tabela e o contrato divergem. */
function required(modelId: CaseModelId | InteriorSocketModelId, name: string): SocketPosition {
  const socket = socketOf(modelId, name);
  if (!socket) throw new Error(`${modelId} sem o encaixe ${name}`);
  return socket;
}

function fanModel(size: 0.12 | 0.14, rgb: boolean): CaseFanModelId {
  const model = `fan_${size === 0.14 ? 140 : 120}${rgb ? "_rgb" : ""}` as CaseFanModelId;
  return CASE_FAN_SIZE[model] === size ? model : "fan_120";
}

/** O interior resolvido do PC, montado pelos encaixes do gabinete. */
export function interiorLayout(pc: ItemOf<"pc">): InteriorLayout {
  return layoutOf(resolveInterior(pc));
}

/** A montagem de um interior já resolvido (`resolveInterior`). */
export function layoutOf(interior: ResolvedInterior): InteriorLayout {
  const { rules } = interior;
  const caseId = rules.caseId;
  const parts: InteriorPart[] = [];

  const boardModel = MOTHERBOARD_OF[interior.board.size];
  const boardAt = vec(required(caseId, boardSocket(interior.board.size)));
  parts.push({ key: "board", modelId: boardModel, position: boardAt, rotation: NO_TURN, color: interior.board.color });

  const cpu = plus(boardAt, required(boardModel, MOTHERBOARD_SOCKETS.cpu));
  const cooler = interior.cooler;
  const coolerModel = COOLER_MODELS[cooler.type];
  parts.push({
    key: "cooler",
    modelId: coolerModel,
    position: cpu,
    rotation: NO_TURN,
    color: cooler.color,
    ...(coolerModel === "aio_pump"
      ? { parts: { [PUMP_PARTS[0]]: cooler.pump === "anel", [PUMP_PARTS[1]]: cooler.pump === "tela" } }
      : {}),
    ...(cooler.rgb ? {} : { rgbOff: true }),
  });

  for (const slot of interior.ram.slots) {
    parts.push({
      key: `ram-${slot}`,
      modelId: interior.ram.rgb ? "ram_stick_rgb" : "ram_stick",
      position: plus(boardAt, required(boardModel, ramSocket(slot))),
      rotation: NO_TURN,
      color: interior.ram.color,
    });
  }

  if (interior.psu) {
    parts.push({
      key: "psu",
      modelId: interior.psu.model,
      position: vec(required(caseId, "socket_psu")),
      rotation: NO_TURN,
      color: interior.psu.color,
    });
  }

  for (const place of FAN_PLACES) {
    const size = rules.fanSize[place] ?? 0.12;
    for (const socket of interior.fans.sockets[place]) {
      parts.push({
        key: `fan-${socket}`,
        modelId: fanModel(size, interior.fans.rgb),
        position: vec(required(caseId, socket)),
        rotation: fanTurnOf(socket) ?? NO_TURN,
        color: interior.fans.color,
      });
    }
  }

  const hoses: Vec3[][] = [];
  if (cooler.radiator) {
    const radiatorModel = RADIATOR_MODELS[cooler.radiator.size];
    const top = cooler.radiator.place === "teto";
    const turn = top ? INTERIOR_TURNS.radiatorTop : INTERIOR_TURNS.radiatorFront;
    const radiatorAt = vec(required(caseId, top ? "socket_rad_top" : "socket_rad_front"));
    parts.push({
      key: "radiator",
      modelId: radiatorModel,
      position: radiatorAt,
      rotation: turn,
      color: cooler.color,
      ...(cooler.rgb ? {} : { rgbOff: true }),
    });
    const pumpEnds = HOSE_SOCKETS.map((name) => plus(cpu, required("aio_pump", name)));
    const radiatorEnds = HOSE_SOCKETS.map((name) => plus(radiatorAt, turned(required(radiatorModel, name), turn)));
    const paths = hoseControlPoints(
      [pumpEnds[0] as Vec3, pumpEnds[1] as Vec3],
      PUMP_OUTLET,
      [radiatorEnds[0] as Vec3, radiatorEnds[1] as Vec3],
      turned(RADIATOR_OUTLET, turn),
      TOWARD_GLASS,
    );
    hoses.push(...paths.map((path) => path.map(vec)));
  }

  const gpu = interior.gpu;
  let gpuPower: Vec3 | null = null;
  if (gpu) {
    const turn = gpu.vertical ? INTERIOR_TURNS.gpuVertical : INTERIOR_TURNS.gpuSlot;
    const target = gpu.vertical
      ? vec(required(caseId, "socket_gpu_vertical"))
      : plus(boardAt, required(boardModel, MOTHERBOARD_SOCKETS.pcie));
    const gpuAt = minus(target, turned(required(gpu.modelId, GPU_SOCKETS.pcie), turn));
    if (gpu.vertical) {
      parts.push({ key: "riser", modelId: "gpu_riser", position: target, rotation: NO_TURN });
    }
    parts.push({
      key: "gpu",
      modelId: gpu.modelId,
      position: gpuAt,
      rotation: turn,
      color: gpu.color,
      ...(gpu.rgb ? {} : { rgbOff: true }),
    });
    gpuPower = plus(gpuAt, turned(required(gpu.modelId, GPU_SOCKETS.power), turn));
    if (GPU_POWER_PLUGS[gpu.modelId] === 1) {
      gpuPower = plus(gpuPower, [0, 0, SINGLE_PLUG_SHIFT]);
    }
  }

  if (interior.cables) {
    const color = interior.cables.color;
    parts.push({
      key: "cable-24pin",
      modelId: "cable_24pin",
      position: plus(boardAt, required(boardModel, MOTHERBOARD_SOCKETS.power)),
      rotation: NO_TURN,
      color,
    });
    if (gpu && gpuPower) {
      const cable: PcieCableId = gpu.vertical ? "cable_pcie_vertical" : CASE_INTERIOR[caseId].pcieCable;
      const floor = socketOf(caseId, PCIE_CABLE_FLOOR[cable]);
      const pose = floor ? safePose(cable, gpuPower[1], floor[1]) : null;
      if (pose) {
        parts.push({
          key: "cable-pcie",
          modelId: cable,
          position: gpuPower,
          rotation: NO_TURN,
          color,
          nodes: [
            { node: cableFootNode(cable), y: round(pose.footY) },
            { node: cableDropNode(cable), scaleY: round(pose.dropScaleY) },
          ],
        });
      }
    }
  }

  const hiddenNodes = [lodInteriorNode(caseId), ...(rules.partFanPlace ? PART_FANS : [])];
  return { caseId, parts, hoses, hiddenNodes };
}

/** A descida do cabo, ou nada se o piso fica acima do começo dela (o cabo não cabe). */
function safePose(cable: PcieCableId, powerY: number, floorY: number) {
  try {
    return pcieCablePose(cable, powerY, floorY);
  } catch {
    return null;
  }
}

/** Os modelos que o interior usa (para baixar e conferir no manifesto). */
export function layoutModelIds(layout: InteriorLayout): string[] {
  return [...new Set(layout.parts.map((part) => part.modelId))];
}
