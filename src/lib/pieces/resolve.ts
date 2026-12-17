import { keyboardFormatModel } from "@/lib/models/keyboard-layouts";
import { BASE_MONITOR_MODEL, MONITOR_MODELS, type MonitorModelId } from "@/lib/models/monitor-models";
import type { ModelParams } from "@/lib/models/params";
import type { ItemOf, SceneGpu } from "@/lib/scene/schema";
import type { CategoryId } from "./categories";
import { gpuModelOf, resolveInterior } from "./interior";
import {
  CASE_DEFAULT_COLOR,
  caseHasFans,
  caseHasSideChoice,
  caseModelOfShape,
  CHAIR_DEFAULT_COLOR,
  CHAIR_MODELS,
  DEFAULT_CASE_FANS,
  DEFAULT_DESKMAT_SIZE,
  DESKMAT_DEFAULT_COLOR,
  DESKMAT_SIZE_INFO,
  EXTRA_TYPE_INFO,
  extraVariantOf,
  GPU_DEFAULT_COLOR,
  KEYBOARD_DEFAULT_COLOR,
  MONITOR_DEFAULT_COLOR,
  MONITOR_FORMAT_MODELS,
  MOUSE_DEFAULT_COLOR,
  type DeskmatSize,
} from "./options";

/**
 * Uma peça pronta para a montagem: a categoria (a da caixa genérica), o
 * modelo do manifesto e os parâmetros dele (cor do `paint_main`, escala
 * sobre o modelo e partes visíveis), tudo tirado das opções da cena.
 */
export interface Piece {
  categoria: CategoryId;
  modelId: string;
  params: ModelParams;
}

type Scale = NonNullable<ModelParams["escala"]>;

/** Razão arredondada em 2 casas, o bastante para a escala de um modelo. */
export function ratio(value: number, base: number): number {
  return Math.round((value / base) * 100) / 100;
}

/** Escala só com os eixos diferentes de 1; sem nenhum, `undefined`. */
export function scaleOrUndefined(axes: Scale): Scale | undefined {
  const changed = Object.entries(axes).filter(([, value]) => value !== undefined && value !== 1);
  return changed.length > 0 ? Object.fromEntries(changed) : undefined;
}

interface AspectRatio {
  width: number;
  height: number;
}

function screenSize(diagonal: number, aspect: AspectRatio) {
  const hypot = Math.hypot(aspect.width, aspect.height);
  return { width: (diagonal * aspect.width) / hypot, height: (diagonal * aspect.height) / hypot };
}

/**
 * Escala da tela sobre a tela nominal do modelo (`models/monitor-models.ts`):
 * no `monitor_27_flat` (27" 16:9), um 16:9 dá x = y = polegadas / 27; no
 * ultrawide (34" 3440x1440) e no superwide (49" 32:9), a escala é sobre a
 * tela deles.
 */
export function monitorScale(
  diagonalIn: number,
  aspect: AspectRatio = MONITOR_MODELS[BASE_MONITOR_MODEL].aspect,
  modelId: MonitorModelId = BASE_MONITOR_MODEL,
): { x: number; y: number } {
  const nominal = MONITOR_MODELS[modelId];
  const base = screenSize(nominal.diagonalIn, nominal.aspect);
  const screen = screenSize(diagonalIn, aspect);
  return { x: ratio(screen.width, base.width), y: ratio(screen.height, base.height) };
}

function piece(categoria: CategoryId, modelId: string, cor: string, escala?: Scale, partes?: Record<string, boolean>): Piece {
  const params: ModelParams = { cor };
  if (escala) params.escala = { ...escala };
  if (partes) params.partes = partes;
  return { categoria, modelId, params };
}

const FAN_PARTS = ["part_fan_1", "part_fan_2", "part_fan_3"] as const;

/**
 * O gabinete: o modelo pelo tamanho e pelo estilo; o vidro ou a tampa
 * fechada na lateral (sempre um ou outro); no de malha, as ripas de madeira
 * só no estilo madeira; nos que têm ventoinhas, as N primeiras que o
 * interior deixa (o radiador do water cooler na frente tira as dela).
 */
export function casePiece(item: ItemOf<"pc">): Piece {
  const modelId = caseModelOfShape(item);
  const glass = !caseHasSideChoice(item) || item.lateral !== "fechada";
  const partes: Record<string, boolean> = { part_glass_panel: glass, part_side_panel: !glass };
  if (modelId === "case_mid_mesh") partes.part_front_wood = item.estilo === "madeira";
  if (caseHasFans(item)) {
    const { rules, fans } = resolveInterior(item);
    const place = rules.partFanPlace;
    const visible = place ? fans.sockets[place].length : (item.ventoinhas ?? DEFAULT_CASE_FANS);
    FAN_PARTS.forEach((part, index) => {
      partes[part] = index < visible;
    });
  }
  return piece("pc_case", modelId, item.cor ?? CASE_DEFAULT_COLOR, undefined, partes);
}

/** A placa de vídeo pelo tipo (1, 2 ou 3 ventoinhas, ou a de turbina) e a cor. */
export function gpuPiece(gpu: SceneGpu): Piece {
  return piece("gpu", gpuModelOf(gpu), gpu.cor ?? GPU_DEFAULT_COLOR);
}

/** O monitor: o modelo do formato, escalado das polegadas nominais dele para as da cena. */
export function monitorPiece(item: Pick<ItemOf<"monitor">, "formato" | "tamanho" | "cor">): Piece {
  const modelId = MONITOR_FORMAT_MODELS[item.formato];
  const scale = monitorScale(item.tamanho, MONITOR_MODELS[modelId].aspect, modelId);
  return piece("monitor", modelId, item.cor ?? MONITOR_DEFAULT_COLOR, scaleOrUndefined(scale));
}

/** O teclado pelo formato (o 96% é o completo estreitado). */
export function keyboardPiece(item: Pick<ItemOf<"teclado">, "formato" | "cor">): Piece {
  const { modelId, escala } = keyboardFormatModel(item.formato);
  return piece("keyboard", modelId, item.cor ?? KEYBOARD_DEFAULT_COLOR, escala);
}

export function mousePiece(item: Pick<ItemOf<"mouse">, "cor">): Piece {
  return piece("mouse", "mouse_basic", item.cor ?? MOUSE_DEFAULT_COLOR);
}

/** Razão em 3 casas: o tapete pequeno precisa de mais precisão que os outros modelos. */
function fineRatio(value: number, base: number): number {
  return Math.round((value / base) * 1000) / 1000;
}

/** Escala do `deskmat` (90 × 40 cm) para o tamanho; o próprio 90 × 40, sem escala. */
export function deskmatScale(tamanho: DeskmatSize): Scale | undefined {
  const { widthCm, depthCm } = DESKMAT_SIZE_INFO[tamanho];
  const base = DESKMAT_SIZE_INFO[DEFAULT_DESKMAT_SIZE];
  return scaleOrUndefined({ x: fineRatio(widthCm, base.widthCm), z: fineRatio(depthCm, base.depthCm) });
}

export function deskmatPiece(item: Pick<ItemOf<"tapete">, "tamanho" | "cor">): Piece {
  return piece("deskmat", "deskmat", item.cor ?? DESKMAT_DEFAULT_COLOR, deskmatScale(item.tamanho));
}

export function chairPiece(item: Pick<ItemOf<"cadeira">, "tipo" | "cor">): Piece {
  return piece("chair", CHAIR_MODELS[item.tipo], item.cor ?? CHAIR_DEFAULT_COLOR);
}

/** O extra pela variante do tipo (o modelo e a escala dela) e a cor, sem ela a da variante. */
export function extraPiece(item: Pick<ItemOf<"extra">, "tipo" | "variante" | "cor">): Piece {
  const variant = extraVariantOf(item.tipo, item.variante);
  return piece(EXTRA_TYPE_INFO[item.tipo].categoria, variant.modelId, item.cor ?? variant.cor, variant.escala);
}

/** As peças que a cena põe sozinha (sem item próprio), pelo id do modelo. */
const FIXED_PIECES = {
  monitor_arm_single: { categoria: "monitor_arm", cor: "#1e1f24" },
  monitor_arm_double: { categoria: "monitor_arm", cor: "#1e1f24" },
  led_strip: { categoria: "led_strip", cor: "#c4c7cc" },
  monitor_light_bar: { categoria: "monitor_light_bar", cor: "#1e1f24" },
  wall_shelf: { categoria: "wall_shelf", cor: "#f1f1f1" },
  hex_panel: { categoria: "hex_panel", cor: "#f1f1f1" },
  rug_fluffy: { categoria: "rug", cor: "#ece8f2" },
  stool: { categoria: "stool", cor: "#9a9ba3" },
  slat_panel: { categoria: "slat_panel", cor: "#b08968" },
  wrist_rest: { categoria: "wrist_rest", cor: "#2b2d36" },
} as const satisfies Readonly<Record<string, { categoria: CategoryId; cor: string }>>;

export type FixedPieceId = keyof typeof FIXED_PIECES;

/** Uma peça fixa na cor escolhida na cena; sem ela, na padrão da peça. */
export function fixedPiece(modelId: FixedPieceId, cor?: string): Piece {
  const { categoria, cor: standard } = FIXED_PIECES[modelId];
  return piece(categoria, modelId, cor ?? standard);
}

/** A cor padrão de uma peça fixa: a do "Cor original" no painel. */
export function fixedPieceColor(modelId: FixedPieceId): string {
  return FIXED_PIECES[modelId].cor;
}
