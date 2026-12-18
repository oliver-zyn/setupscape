import { caseModelOf } from "@/lib/models/case-models";
import type { ModelEntry, ModelManifest } from "@/lib/models/manifest";
import { findModel, type ModelParams } from "@/lib/models/params";
import { casePiece, gpuPiece } from "@/lib/pieces/resolve";
import type { DeskAnchors, SlotAnchor, Vec3 } from "./anchors";
import {
  boxSizeOf,
  pieceBody,
  placed,
  sizeOf,
  type AssembledItem,
  type InteriorBody,
  type ItemBody,
  type ItemOf,
} from "./assembly-body";
import { interiorLayout, layoutModelIds } from "./interior-layout";
import { overlaps } from "./assembly-peripherals";
import { toNanometer, type TopRect } from "./desks";
import type { PcDeskPosition, PcPosition } from "./slots";

export const GPU_SOCKET = "socket_gpu";
/** A GPU corre ao longo do gabinete, da traseira para a frente. */
export const GPU_ROTATION_Y = -Math.PI / 2;
/** Folga mínima entre o gabinete na mesa e o(s) monitor(es) ou o braço deles. */
export const PC_MONITOR_GAP = 0.01;
/** Folga mínima entre o gabinete na mesa e o lugar do mouse e do teclado. */
export const PC_MOUSE_GAP = 0.01;
/**
 * Folga mínima entre o gabinete no chão e a face interna das pernas do lado
 * dele (ou, ao lado da `desk_160_drawers`, a face de fora do gaveteiro).
 */
export const PC_LEG_GAP = 0.01;
/** Folga mínima entre o gabinete na mesa e o extra da mesa. */
const PC_EXTRA_GAP = 0.01;

/** Comprimento da GPU-base do contrato (`gpu_2fan`, `gpu_3fan`): a escala vale sobre ele. */
const GPU_BASE_LENGTH = boxSizeOf("gpu")[0];

/** Diferença que não conta como sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

/** Por que o gabinete não cabe num lado do tampo. */
export type PcBlocker = "borda" | "monitor" | "teclado_mouse" | "extra";

export interface AssembledPc {
  /** O gabinete (com a GPU presa nele), ou nada sem PC na cena. */
  items: AssembledItem[];
  /** Onde o gabinete está ou entraria: o marcador do PC aponta para lá. */
  anchor: SlotAnchor;
}

export type PcAnchors = Pick<
  DeskAnchors,
  "pc" | "pcFloor" | "rightLegInnerX" | "pcBesideX" | "top" | "mouse" | "keyboard"
>;

/** O que já está na mesa antes do gabinete, e o lado do gaveteiro. */
export interface PcSurroundings {
  /** Bordas (x) dos monitores desenhados; `null` sem monitor. */
  monitors: { left: number; right: number } | null;
  arm: TopRect | null;
  deskExtras: readonly TopRect[];
  /** O gaveteiro está à direita: o gabinete no chão vai para a esquerda. */
  drawersRight: boolean;
}

/**
 * Gabinete espelhado em X, para o vidro (lateral -X) ficar virado para a câmera 3/4, onde a cena pede (`posicao`) ou
 * no automático. A placa de vídeo entra no `socket_gpu`, até o comprimento que o modelo aceita; sem o modelo do
 * gabinete, a caixa opaca a esconderia, então ela não aparece.
 */
export function assemblePc(
  item: ItemOf<"pc"> | undefined,
  manifest: ModelManifest | null,
  surroundings: PcSurroundings,
  anchors: PcAnchors,
): AssembledPc {
  if (!item) {
    return { items: [], anchor: pcAnchor(boxSizeOf("pc_case"), undefined, surroundings, anchors) };
  }
  const piece = casePiece(item);
  const body = pieceBody(piece, manifest);
  const gpu = item.placa_de_video ? gpuPiece(item.placa_de_video) : undefined;
  let withGpu: ItemBody =
    body.kind === "model" && gpu && body.model.sockets.includes(GPU_SOCKET)
      ? {
          ...body,
          attachments: [
            {
              key: "gpu",
              socket: GPU_SOCKET,
              rotationY: GPU_ROTATION_Y,
              body: withRgbOff(
                pieceBody({ ...gpu, params: fittedGpu(gpu.params, maxGpuLength(body)) }, manifest),
                item.placa_de_video?.rgb === false,
              ),
            },
          ],
        }
      : body;
  if (withGpu.kind === "model") {
    const interior = interiorBody(item, manifest, piece.params.partes?.part_glass_panel !== false);
    if (interior) withGpu = { ...withGpu, interior };
  }
  const anchor = pcAnchor(sizeOf(body), item.posicao, surroundings, anchors);
  return { items: [placed("pc", "pc", anchor, withGpu, { mirrorX: true })], anchor };
}

/** O interior do gabinete com o modelo de cada peça; sem algum modelo, nada (fica o interior simplificado). */
function interiorBody(item: ItemOf<"pc">, manifest: ModelManifest | null, glass: boolean): InteriorBody | undefined {
  const layout = interiorLayout(item);
  const models: Record<string, ModelEntry> = {};
  for (const id of layoutModelIds(layout)) {
    const model = findModel(manifest, id);
    if (!model) return undefined;
    models[id] = model;
  }
  return { layout, models, glass };
}

/**
 * Por que o gabinete da cena não cabe em cada lado do tampo (`null`: cabe),
 * com a mesma conta de `assemblePc`; `null` sem gabinete na cena.
 */
export function pcDeskBlockers(
  item: ItemOf<"pc"> | undefined,
  manifest: ModelManifest | null,
  surroundings: PcSurroundings,
  anchors: PcAnchors,
): Readonly<Record<PcDeskPosition, PcBlocker | null>> | null {
  if (!item) {
    return null;
  }
  const size = sizeOf(pieceBody(casePiece(item), manifest));
  return {
    mesa_direita: deskBlocker(size, "mesa_direita", surroundings, anchors),
    mesa_esquerda: deskBlocker(size, "mesa_esquerda", surroundings, anchors),
  };
}

/**
 * No chão, no lado sem o gaveteiro; no lado pedido do tampo, se couber lá; senão, ou sem pedido, no `socket_pc` se
 * couber, senão no chão.
 */
function pcAnchor(
  size: Vec3,
  posicao: PcPosition | undefined,
  surroundings: PcSurroundings,
  anchors: PcAnchors,
): SlotAnchor {
  if (posicao === "chao") {
    return floorAnchor(size, anchors, surroundings.drawersRight);
  }
  if (posicao !== undefined && deskBlocker(size, posicao, surroundings, anchors) === null) {
    return deskAnchor(posicao, anchors);
  }
  return deskBlocker(size, "mesa_direita", surroundings, anchors) === null
    ? anchors.pc
    : floorAnchor(size, anchors, surroundings.drawersRight);
}

/** O lugar do gabinete no tampo: à direita, o `socket_pc`; à esquerda, o simétrico (na `desk_l`, nunca no braço). */
function deskAnchor(posicao: PcDeskPosition, { pc, top }: PcAnchors): SlotAnchor {
  if (posicao === "mesa_direita") {
    return pc;
  }
  const [x, y, z] = pc.position;
  return { ...pc, position: [toNanometer(top.minX + top.maxX - x), y, z] };
}

/**
 * O gabinete centrado no lugar do lado cabe no tampo principal, com folga dos monitores e do braço, sem cobrir o
 * lugar do teclado e do mouse nem um extra. O primeiro que impede é o motivo.
 */
function deskBlocker(
  [width, , depth]: Vec3,
  posicao: PcDeskPosition,
  { monitors, arm, deskExtras }: PcSurroundings,
  anchors: PcAnchors,
): PcBlocker | null {
  const [x, , z] = deskAnchor(posicao, anchors).position;
  const area: TopRect = { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 };
  if (!contains(anchors.top, area)) {
    return "borda";
  }
  const besideMonitors =
    monitors === null ||
    (posicao === "mesa_direita"
      ? monitors.right + PC_MONITOR_GAP <= area.minX
      : area.maxX + PC_MONITOR_GAP <= monitors.left);
  if (!besideMonitors || (arm !== null && overlaps(area, grown(arm, PC_MONITOR_GAP)))) {
    return "monitor";
  }
  if (overlaps(area, baseArea(anchors.mouse, "mouse")) || overlaps(area, baseArea(anchors.keyboard, "keyboard"))) {
    return "teclado_mouse";
  }
  return deskExtras.some((extra) => overlaps(area, grown(extra, PC_EXTRA_GAP))) ? "extra" : null;
}

/**
 * O lugar do mouse-base ou do teclado completo, mais a folga: fixo, para o gabinete não pular de lugar quando muda o
 * mouse ou o teclado.
 */
function baseArea({ position: [x, , z] }: SlotAnchor, categoria: "mouse" | "keyboard"): TopRect {
  const [width, , depth] = boxSizeOf(categoria);
  return grown({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 }, PC_MOUSE_GAP);
}

function grown(rect: TopRect, gap: number): TopRect {
  return { minX: rect.minX - gap, maxX: rect.maxX + gap, minZ: rect.minZ - gap, maxZ: rect.maxZ + gap };
}

/**
 * No chão, no `pcFloor`, com a face de fora a `PC_LEG_GAP` da perna e a traseira sem passar da borda de trás do
 * tampo; com o gaveteiro à direita, no simétrico. Ao lado da `desk_160_drawers`, a face de dentro fica a
 * `PC_LEG_GAP` do gaveteiro e o mais largo cresce para fora.
 */
function floorAnchor(
  [width, , depth]: Vec3,
  { pcFloor, rightLegInnerX, pcBesideX, top }: PcAnchors,
  drawersRight: boolean,
): SlotAnchor {
  const [floorX, y, floorZ] = pcFloor.position;
  const x =
    pcBesideX === null ? Math.min(floorX, rightLegInnerX - PC_LEG_GAP - width / 2) : pcBesideX + PC_LEG_GAP + width / 2;
  const z = Math.max(floorZ, top.minZ + depth / 2);
  const movedX = Math.abs(floorX - x) > EPSILON;
  const movedZ = z - floorZ > EPSILON;
  if (drawersRight) {
    return { ...pcFloor, position: [toNanometer(top.minX + top.maxX - x), y, movedZ ? toNanometer(z) : floorZ] };
  }
  if (!movedX && !movedZ) {
    return pcFloor;
  }
  return { ...pcFloor, position: [movedX ? toNanometer(x) : floorX, y, movedZ ? toNanometer(z) : floorZ] };
}

/**
 * GPU máxima do gabinete desenhado (a do modelo da família, que cresce com a
 * escala z do gabinete, como o `socket_gpu`); `null` sem limite conhecido.
 */
function maxGpuLength(body: ItemBody): number | null {
  if (body.kind !== "model") {
    return null;
  }
  const spec = caseModelOf(body.model.id);
  return spec ? spec.maxGpuLength * body.scale[2] : null;
}

/** A GPU encurtada (escala x) até caber no gabinete; a que cabe fica como veio. */
function fittedGpu(params: ModelParams, maxLength: number | null): ModelParams {
  const scaleX = params.escala?.x ?? 1;
  if (maxLength === null || !Number.isFinite(scaleX)) {
    return params;
  }
  const maxScaleX = maxLength / GPU_BASE_LENGTH;
  return scaleX <= maxScaleX ? params : { ...params, escala: { ...params.escala, x: maxScaleX } };
}

function withRgbOff(body: ItemBody, off: boolean): ItemBody {
  return off && body.kind === "model" ? { ...body, rgbOff: true } : body;
}

/** `inner` inteiro dentro de `outer` (encostar na borda vale). */
function contains(outer: TopRect, inner: TopRect): boolean {
  return (
    inner.minX >= outer.minX - EPSILON &&
    inner.maxX <= outer.maxX + EPSILON &&
    inner.minZ >= outer.minZ - EPSILON &&
    inner.maxZ <= outer.maxZ + EPSILON
  );
}
