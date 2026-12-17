import { CATEGORIES, type CategoryId } from "@/lib/pieces/categories";
import type { Piece } from "@/lib/pieces/resolve";
import { accessoryBoxOf, ACCESSORY_BOXES, centerAndSize } from "@/lib/models/accessory-models";
import { SCALE_MAX, SCALE_MIN } from "@/lib/models/contract";
import type { ModelEntry, ModelManifest } from "@/lib/models/manifest";
import { caseModelOf } from "@/lib/models/case-models";
import type { JointPose } from "@/lib/models/instance";
import { monitorModelOf } from "@/lib/models/monitor-models";
import {
  acceptsColor,
  resolvePartVisibility,
  resolveScale,
  type ModelParams,
} from "@/lib/models/params";
import { resolveModel, scaleOnBase } from "@/lib/models/substitute";
import type { SlotAnchor, Vec3 } from "./anchors";
import type { ItemOf, Scene, SceneItem } from "./schema";
import type { DeskmatPatternSpec } from "./deskmat-pattern";
import type { InteriorLayout } from "./interior-layout";
import type { MonitorWallpaper, SlotId } from "./slots";

/** Caixa genérica no lugar de uma peça sem modelo. */
export interface BoxBody {
  kind: "box";
  /** Largura (X), altura (Y) e profundidade (Z), em metros. */
  size: Vec3;
  /** Centro da caixa em relação à origem da peça (o ponto de apoio). */
  center: Vec3;
  /** Sempre a cor da categoria (`CATEGORIES[...].boxColor`). */
  color: string;
}

/** Modelo do manifesto com os parâmetros já resolvidos. */
export interface ModelBody {
  kind: "model";
  model: ModelEntry;
  /** Cor do `paint_main`; `undefined` mantém a do GLB. */
  color: string | undefined;
  /** Escala por eixo, só nos `scale_axes` e dentro da faixa do contrato. */
  scale: Vec3;
  /** Visibilidade de cada parte `part_*` do modelo. */
  parts: Readonly<Record<string, boolean>>;
  /** Aparece enquanto o GLB carrega e se ele falhar. */
  fallback: BoxBody;
  /** Peças presas a encaixes deste modelo, sem herdar a escala dele. */
  attachments: readonly SocketAttachment[];
  /**
   * Monitor em retrato: só o painel (`<id>_body`) gira 90° em volta do eixo
   * da tela e sobe até a borda de baixo ficar na folga de sempre sobre o pé.
   */
  portrait: boolean;
  /** Modelo articulado (o braço do monitor): a pose das juntas e a caixa que ela ocupa. */
  pose?: ModelPose;
  /** Monitor com papel de parede: o tema e a proporção da tela em paisagem. Sem ele, a tela padrão. */
  wallpaper?: ScreenWallpaper;
  /** Tapete com desenho: o tema e a face de cima em metros. Sem ele, liso. */
  deskmatPattern?: DeskmatSurface;
  /** Gabinete: o interior montado, que a cena mostra de perto ou pelo vidro (`InteriorBody`). */
  interior?: InteriorBody;
  /** RGB apagado (a placa de vídeo de longe): o `emissive_rgb` vira plástico escuro. */
  rgbOff?: boolean;
}

/**
 * O interior do gabinete montado pelos encaixes (`interior-layout.ts`), com
 * o modelo do manifesto de cada peça. Fica fora da assinatura do corpo:
 * mudar o interior não faz o gabinete sair e voltar.
 */
export interface InteriorBody {
  layout: InteriorLayout;
  models: Readonly<Record<string, ModelEntry>>;
  /** A lateral é de vidro: de longe, as peças aparecem por ela (nas qualidades com `interiorDetail`). */
  glass: boolean;
}

/**
 * O desenho na face de cima do tapete (`deskmatPattern`). Sem `color`, a
 * base é a cor do `paint_main` do GLB.
 */
export type DeskmatSurface = Omit<DeskmatPatternSpec, "color"> & { color: string | undefined };

/** O papel de parede de uma tela: o tema e a proporção dela (`screenAspectOf`). */
export interface ScreenWallpaper {
  theme: MonitorWallpaper;
  aspect: number;
}

/** Pose de um modelo articulado, aplicada na instância pelos nomes dos nós. */
export interface ModelPose {
  joints: readonly JointPose[];
  /**
   * Caixa da peça posada, em relação à origem dela: vale no lugar das
   * medidas do manifesto, que são as da pose de repouso.
   */
  box: { center: Vec3; size: Vec3 };
}

export type ItemBody = ModelBody | BoxBody;

/** Peça posta num empty `socket_*` do modelo que a segura (a GPU no gabinete). */
export interface SocketAttachment {
  key: string;
  socket: string;
  rotationY: number;
  body: ItemBody;
}

/** Uma instância a desenhar, com a origem (ponto de apoio) em `position`. */
export interface AssembledItem {
  /** Estável entre montagens: serve de `key` no React. */
  key: string;
  /** Slot da cena de onde a peça veio. */
  slot: SlotId;
  position: Vec3;
  /** Giro em torno de Y, em radianos (0 = frente para +Z). */
  rotationY: number;
  /** Espelha o grupo em X (`scale.x = -1`), como o gabinete com a GPU. */
  mirrorX: boolean;
  body: ItemBody;
}

export type { ItemOf } from "./schema";

/**
 * Caixa genérica de cada categoria, nas medidas aproximadas do modelo-base
 * (a escala da peça vale sobre elas, como nos modelos).
 */
const BOX_SIZES: Readonly<Record<CategoryId, Vec3>> = {
  pc_case: [0.21, 0.45, 0.45],
  gpu: [0.3, 0.041, 0.12],
  monitor: [0.615, 0.466, 0.06],
  keyboard: [0.44, 0.03, 0.13],
  mouse: [0.065, 0.04, 0.125],
  deskmat: [0.9, 0.003, 0.4],
  chair: [0.62, 1.2, 0.62],
  headset: [0.19, 0.2, 0.16],
  lamp: [0.197, 0.45, 0.155],
  plant: [0.24, 0.24, 0.24],
  poster: [0.3, 0.42, 0.02],
  // Só o poste com o grampo: os braços dependem da pose.
  monitor_arm: [0.07, 0.5, 0.07],
  // A fita de 1 m do `led_strip` (a montagem estica em x e pendura na face de fixação).
  led_strip: [1, 0.006, 0.012],
  // Só a barra do `monitor_light_bar` (sem o grampo, que desce atrás do painel): sobre o topo do monitor.
  monitor_light_bar: [0.45, 0.025, 0.025],
  // A tábua do `wall_shelf` e o conjunto do `hex_panel` (a montagem encosta as duas na parede).
  wall_shelf: [0.8, 0.025, 0.2],
  hex_panel: [0.508, 0.328, 0.012],
  // Os acessórios da rodada 3b, nas medidas dos modelos (`ACCESSORY_BOXES`).
  clock: centerAndSize(ACCESSORY_BOXES.clock_retro).size,
  speaker: centerAndSize(ACCESSORY_BOXES.speaker).size,
  mic_arm: centerAndSize(ACCESSORY_BOXES.mic_arm).size,
  webcam: centerAndSize(ACCESSORY_BOXES.webcam).size,
  headset_stand: centerAndSize(ACCESSORY_BOXES.headset_stand).size,
  gamepad: centerAndSize(ACCESSORY_BOXES.gamepad).size,
  figure: centerAndSize(ACCESSORY_BOXES.figure).size,
  // O quarto vestido: tapete, banquinho e painel ripado nas medidas dos modelos; os dois extras pelos acessórios.
  rug: [1.622, 0.015, 1.122],
  stool: [0.386, 0.42, 0.386],
  slat_panel: [1.2, 1, 0.03],
  dreamcatcher: centerAndSize(ACCESSORY_BOXES.dreamcatcher).size,
  star_projector: centerAndSize(ACCESSORY_BOXES.star_projector).size,
  // O apoio de pulso, na medida do modelo (a montagem estreita em x para o teclado).
  wrist_rest: [0.44, 0.02, 0.08],
};

/**
 * Centro da caixa da categoria fora do meio da base, sem escala: o
 * microfone tem a origem no grampo, na borda de trás, e o braço vai para a
 * frente; a webcam, no topo do monitor, e desce atrás dele.
 */
const BOX_CENTERS: Partial<Readonly<Record<CategoryId, Vec3>>> = {
  // O eixo da barra de luz, acima e um pouco à frente do ponto de apoio (STYLE_KIT).
  monitor_light_bar: [0, 0.021, 0.0105],
  mic_arm: centerAndSize(ACCESSORY_BOXES.mic_arm).center,
  webcam: centerAndSize(ACCESSORY_BOXES.webcam).center,
  dreamcatcher: centerAndSize(ACCESSORY_BOXES.dreamcatcher).center,
  star_projector: centerAndSize(ACCESSORY_BOXES.star_projector).center,
};

/**
 * Painel do `monitor_27_flat` sem escala (a malha `monitor_27_flat_body`):
 * altura e folga da borda de baixo sobre a mesa. A largura é a do modelo.
 * Só ele vai para retrato (`allowsPortrait`), então só ele usa estas medidas.
 */
export const MONITOR_PANEL = { height: 0.3607, lift: 0.105 } as const;

/** Medidas da caixa da categoria sem escala, para a peça que ainda não existe. */
export function boxSizeOf(categoria: CategoryId): Vec3 {
  return BOX_SIZES[categoria];
}

/**
 * Caixa do monitor sem escala: a largura e a altura do modelo da família
 * (a escala da peça vale sobre a tela nominal dele), para a caixa decidir
 * igual ao modelo; sem modelo da família, a da categoria.
 */
export function monitorBoxSize(modelId: string | null | undefined): Vec3 {
  const model = monitorModelOf(modelId);
  const [, , depth] = BOX_SIZES.monitor;
  return model ? [model.width, model.height, depth] : BOX_SIZES.monitor;
}

/**
 * Caixa do gabinete sem escala: as medidas do modelo da família, para a
 * caixa decidir igual ao modelo (mesa ou chão); sem modelo da família, a da
 * categoria (a do `pc_case_mid`).
 */
function caseBoxSize(modelId: string | null | undefined): Vec3 {
  const model = caseModelOf(modelId);
  return model ? [model.width, model.height, model.depth] : BOX_SIZES.pc_case;
}

/**
 * Caixa da categoria sem escala; monitor e gabinete nas medidas do modelo da
 * família, e os acessórios nas do modelo deles (`ACCESSORY_BOXES`): a caixa
 * decide igual ao modelo, com ou sem o manifesto.
 */
function baseBoxSize(categoria: CategoryId, modelId: string | null): Vec3 {
  if (categoria === "monitor") return monitorBoxSize(modelId);
  if (categoria === "pc_case") return caseBoxSize(modelId);
  const accessory = accessoryBoxOf(modelId);
  return accessory ? centerAndSize(accessory).size : BOX_SIZES[categoria];
}

/** Centro da caixa sem escala fora do meio da base: o do acessório, senão o da categoria (`BOX_CENTERS`). */
function baseBoxCenter(categoria: CategoryId, modelId: string | null): Vec3 | undefined {
  const accessory = accessoryBoxOf(modelId);
  return accessory ? centerAndSize(accessory).center : BOX_CENTERS[categoria];
}

/** Largura, altura e profundidade já escaladas. */
export function sizeOf(body: ItemBody): Vec3 {
  if (body.kind === "box") {
    return body.size;
  }
  if (body.pose) {
    return body.pose.box.size;
  }
  const { x, y, z } = body.model.dimensions_m;
  const [scaleX, scaleY, scaleZ] = body.scale;
  if (body.portrait) {
    return [MONITOR_PANEL.height * scaleY, MONITOR_PANEL.lift * scaleY + x * scaleX, z * scaleZ];
  }
  return [x * scaleX, y * scaleY, z * scaleZ];
}

/**
 * Centro e medidas da peça em relação à origem dela: a caixa genérica e a
 * pose do modelo articulado dizem o centro; o modelo comum tem a origem no
 * centro da base.
 */
export function localBoxOf(body: ItemBody): { center: Vec3; size: Vec3 } {
  if (body.kind === "box") return { center: body.center, size: body.size };
  if (body.pose) return body.pose.box;
  const accessory = accessoryBoxOf(body.model.id);
  if (accessory) {
    // A origem do acessório nem sempre é o centro da base (`ACCESSORY_BOXES`).
    const [scaleX, scaleY, scaleZ] = body.scale;
    const { center: [x, y, z], size: [width, height, depth] } = centerAndSize(accessory);
    return { center: [x * scaleX, y * scaleY, z * scaleZ], size: [width * scaleX, height * scaleY, depth * scaleZ] };
  }
  const size = sizeOf(body);
  return { center: [0, size[1] / 2, 0], size };
}

/**
 * O monitor em retrato: o modelo gira só o painel; a caixa genérica fica de
 * pé com as mesmas medidas do modelo em retrato (a largura é a altura do
 * painel), para a montagem e a lista de peças decidirem igual sem o GLB.
 */
export function inPortrait(body: ItemBody): ItemBody {
  return body.kind === "box"
    ? standingBox(body)
    : { ...body, portrait: true, fallback: standingBox(body.fallback) };
}

function standingBox(box: BoxBody): BoxBody {
  const [width, height, depth] = box.size;
  const scaleY = height / BOX_SIZES.monitor[1];
  const standing = MONITOR_PANEL.lift * scaleY + width;
  return {
    ...box,
    size: [MONITOR_PANEL.height * scaleY, standing, depth],
    center: [0, standing / 2, 0],
  };
}

export function findItem<S extends SceneItem["slot"]>(
  scene: Scene,
  slot: S,
): ItemOf<S> | undefined {
  return scene.itens.find((item): item is ItemOf<S> => item.slot === slot);
}

/**
 * Modelo do manifesto, se existir e for da mesma categoria da peça; sem ele,
 * o modelo-base que o substitui (um `keyboard_60` vira o `keyboard_full`
 * estreitado); senão a caixa da categoria. A caixa do teclado tem as medidas
 * do `keyboard_full`, então leva a escala do substituto; nas outras
 * categorias o substituto (que é de teclado) não vale. A cor da cena já vem
 * em `params.cor`.
 */
export function resolveBody(
  categoria: CategoryId,
  modelId: string | null,
  params: ModelParams,
  manifest: ModelManifest | null,
): ItemBody {
  const boxScale = categoria === "keyboard" ? scaleOnBase(modelId, params.escala) : params.escala;
  const box = genericBox(categoria, baseBoxSize(categoria, modelId), boxScale, baseBoxCenter(categoria, modelId));
  const resolved = resolveModel(manifest, modelId, params.escala);
  if (!resolved || resolved.model.category !== categoria) {
    return box;
  }
  const { model, escala } = resolved;
  return {
    kind: "model",
    model,
    color: acceptsColor(model) ? params.cor : undefined,
    scale: resolveScale(model, escala),
    parts: resolvePartVisibility(model, params.partes),
    fallback: box,
    attachments: [],
    portrait: false,
  };
}

/**
 * Caixa da categoria (nas medidas `base`, com o centro em `offCenter` ou no
 * meio da base), na cor da categoria, com a escala da peça em todos os
 * eixos (sem `scale_axes`, não há eixo proibido).
 */
function genericBox(
  categoria: CategoryId,
  base: Vec3,
  escala: ModelParams["escala"],
  offCenter: Vec3 | undefined,
): BoxBody {
  const [width, height, depth] = base;
  const size: Vec3 = [
    width * clampScale(escala?.x),
    height * clampScale(escala?.y),
    depth * clampScale(escala?.z),
  ];
  // A GPU tem a origem no suporte traseiro, na face das ventoinhas: a placa
  // corre para +X e a espessura para +Y.
  const centerX = categoria === "gpu" ? size[0] / 2 : 0;
  const center: Vec3 = offCenter
    ? [offCenter[0] * (size[0] / width), offCenter[1] * (size[1] / height), offCenter[2] * (size[2] / depth)]
    : [centerX, size[1] / 2, 0];
  return { kind: "box", size, center, color: CATEGORIES[categoria].boxColor };
}

function clampScale(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 1;
  }
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, value));
}

/** O corpo de uma peça resolvida pelas opções da cena (`pieces/resolve.ts`). */
export function pieceBody(piece: Piece, manifest: ModelManifest | null): ItemBody {
  return resolveBody(piece.categoria, piece.modelId, piece.params, manifest);
}

export function placed(
  key: string,
  slot: SlotId,
  anchor: SlotAnchor,
  body: ItemBody,
  { mirrorX = false }: { mirrorX?: boolean } = {},
): AssembledItem {
  return { key, slot, position: anchor.position, rotationY: anchor.rotationY, mirrorX, body };
}
