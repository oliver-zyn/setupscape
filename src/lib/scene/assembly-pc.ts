import { caseModelOf } from "@/lib/models/case-models";
import type { ModelManifest } from "@/lib/models/manifest";
import type { ModelParams } from "@/lib/models/params";
import type { DeskAnchors, SlotAnchor, Vec3 } from "./anchors";
import {
  boxSizeOf,
  placed,
  productOf,
  resolveBody,
  sizeOf,
  withColor,
  type AssembledItem,
  type ItemBody,
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { overlaps } from "./assembly-peripherals";
import { toNanometer, type TopRect } from "./desks";

export const GPU_SOCKET = "socket_gpu";
/** A GPU corre ao longo do gabinete, da traseira para a frente. */
export const GPU_ROTATION_Y = -Math.PI / 2;
/** Folga mínima entre a borda direita do(s) monitor(es) e o gabinete na mesa. */
export const PC_MONITOR_GAP = 0.01;
/** Folga mínima entre o gabinete na mesa e o lugar do mouse. */
export const PC_MOUSE_GAP = 0.01;
/** Folga mínima entre o gabinete no chão e a face interna das pernas da direita. */
export const PC_LEG_GAP = 0.01;

/** Comprimento da GPU-base do contrato (`gpu_2fan`, `gpu_3fan`): a escala do catálogo vale sobre ele. */
const GPU_BASE_LENGTH = boxSizeOf("gpu")[0];

/** Diferença que não conta como sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

export interface AssembledPc {
  /** O gabinete (com a GPU presa nele), ou nada sem PC carregado. */
  items: AssembledItem[];
  /** Onde o gabinete está ou entraria: o marcador do PC aponta para lá. */
  anchor: SlotAnchor;
}

/**
 * O que decide o lugar do gabinete numa mesa: o `socket_pc` no tampo, o lugar
 * no chão e a perna da direita, e o tampo e o mouse, que o gabinete na mesa
 * não cobre.
 */
export type PcAnchors = Pick<DeskAnchors, "pc" | "pcFloor" | "rightLegInnerX" | "top" | "mouse">;

/**
 * Gabinete espelhado em X, para o vidro (lateral -X) ficar virado para a
 * câmera 3/4. Fica no `socket_pc` da mesa se couber lá (`fitsOnDesk`); senão
 * vai para o chão, embaixo do lado direito da mesa (`floorAnchor`). A GPU
 * entra no `socket_gpu` do modelo, no máximo do comprimento que o modelo
 * aceita; sem o modelo do gabinete, a caixa opaca já a esconderia, então ela
 * não aparece.
 */
export function assemblePc(
  item: ItemOf<"pc"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  monitorRight: number | null,
  anchors: PcAnchors,
): AssembledPc {
  const product = item && productOf(lookup, item.produto_id, "pc_case");
  if (!item || !product) {
    return { items: [], anchor: pcAnchor(boxSizeOf("pc_case"), monitorRight, anchors) };
  }
  const params: ModelParams = {
    ...withColor(product.params_3d, item.config.cor),
    partes: casePanels(product.params_3d.partes),
  };
  const body = resolveBody("pc_case", product.modelo_3d_id, params, manifest);
  const gpu = item.config.gpu ? productOf(lookup, item.config.gpu, "gpu") : undefined;
  const withGpu: ItemBody =
    body.kind === "model" && gpu && body.model.sockets.includes(GPU_SOCKET)
      ? {
          ...body,
          attachments: [
            {
              key: "gpu",
              socket: GPU_SOCKET,
              rotationY: GPU_ROTATION_Y,
              body: resolveBody("gpu", gpu.modelo_3d_id, fittedGpu(gpu.params_3d, maxGpuLength(body)), manifest),
            },
          ],
        }
      : body;
  const anchor = pcAnchor(sizeOf(body), monitorRight, anchors);
  return { items: [placed("pc", "pc", anchor, withGpu, { mirrorX: true })], anchor };
}

/** Gabinete de medidas `size` (já escaladas): no tampo se couber, senão no chão. */
function pcAnchor(size: Vec3, monitorRight: number | null, anchors: PcAnchors): SlotAnchor {
  return fitsOnDesk(size, monitorRight, anchors) ? anchors.pc : floorAnchor(size, anchors);
}

/**
 * Centrado no `socket_pc`, o gabinete cabe inteiro no tampo principal, com a
 * face esquerda a pelo menos `PC_MONITOR_GAP` da borda direita do(s)
 * monitor(es) e sem cobrir o lugar do mouse (`mouseArea`).
 */
function fitsOnDesk(
  [width, , depth]: Vec3,
  monitorRight: number | null,
  { pc, top, mouse }: PcAnchors,
): boolean {
  const [x, , z] = pc.position;
  const caseLeft = x - width / 2;
  if (monitorRight !== null && monitorRight + PC_MONITOR_GAP > caseLeft) {
    return false;
  }
  const area: TopRect = { minX: caseLeft, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 };
  return contains(top, area) && !overlaps(area, mouseArea(mouse));
}

/**
 * O mouse-base no `socket_mouse`, mais a folga: o mouse nunca vai além dele
 * (com um teclado menor, chega mais perto do centro). Fixo, para o gabinete
 * não pular da mesa para o chão quando muda o mouse ou o teclado.
 */
function mouseArea({ position: [x, , z] }: SlotAnchor): TopRect {
  const [width, , depth] = boxSizeOf("mouse");
  const halfX = width / 2 + PC_MOUSE_GAP;
  const halfZ = depth / 2 + PC_MOUSE_GAP;
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
}

/**
 * No chão, no lugar do contrato (`pcFloor`, o do `pc_case_mid`), mas com a
 * face direita a pelo menos `PC_LEG_GAP` da perna (o gabinete mais largo anda
 * para a esquerda) e a traseira sem passar da borda de trás do tampo (o mais
 * fundo anda para a frente, longe da parede e do rodapé).
 */
function floorAnchor([width, , depth]: Vec3, { pcFloor, rightLegInnerX, top }: PcAnchors): SlotAnchor {
  const [floorX, y, floorZ] = pcFloor.position;
  const x = Math.min(floorX, rightLegInnerX - PC_LEG_GAP - width / 2);
  const z = Math.max(floorZ, top.minZ + depth / 2);
  const movedX = floorX - x > EPSILON;
  const movedZ = z - floorZ > EPSILON;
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

/**
 * Vidro e tampa sólida ocupam a mesma lateral: sempre um ou outro. O vidro
 * aparece a menos que o catálogo diga que não há vidro; a tampa, só sem ele.
 * As outras partes (ventoinhas, frente de madeira) ficam como o catálogo diz.
 */
function casePanels(partes: ModelParams["partes"]): ModelParams["partes"] {
  const glass = partes?.part_glass_panel !== false;
  return { ...partes, part_glass_panel: glass, part_side_panel: !glass };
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
