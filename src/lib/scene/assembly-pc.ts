import type { ModelManifest } from "@/lib/models/manifest";
import type { ModelParams } from "@/lib/models/params";
import { PC_FLOOR_ANCHOR, SLOT_ANCHORS, type SlotAnchor } from "./anchors";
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

export const GPU_SOCKET = "socket_gpu";
/** A GPU corre ao longo do gabinete, da traseira para a frente. */
export const GPU_ROTATION_Y = -Math.PI / 2;
/** Folga mínima entre a borda direita do(s) monitor(es) e o gabinete na mesa. */
export const PC_MONITOR_GAP = 0.01;

export interface AssembledPc {
  /** O gabinete (com a GPU presa nele), ou nada sem PC carregado. */
  items: AssembledItem[];
  /** Onde o gabinete está ou entraria: o marcador do PC aponta para lá. */
  anchor: SlotAnchor;
  /** Altura (y) do topo do gabinete desenhado; `null` sem gabinete. */
  top: number | null;
}

/**
 * Gabinete espelhado em X, para o vidro (lateral -X) ficar virado para a
 * câmera 3/4. Fica no `socket_pc` se couber à direita do(s) monitor(es);
 * senão vai para o chão, embaixo da mesa. A GPU entra no `socket_gpu` do
 * modelo; sem o modelo do gabinete, a caixa opaca já a esconderia, então ela
 * não aparece.
 */
export function assemblePc(
  item: ItemOf<"pc"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  monitorRight: number | null,
): AssembledPc {
  const product = item && productOf(lookup, item.produto_id, "pc_case");
  if (!item || !product) {
    return { items: [], anchor: pcAnchor(boxSizeOf("pc_case")[0], monitorRight), top: null };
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
              body: resolveBody("gpu", gpu.modelo_3d_id, gpu.params_3d, manifest),
            },
          ],
        }
      : body;
  const [width, height] = sizeOf(body);
  const anchor = pcAnchor(width, monitorRight);
  return {
    items: [placed("pc", "pc", anchor, withGpu, { mirrorX: true })],
    anchor,
    top: anchor.position[1] + height,
  };
}

/**
 * Na mesa se a face esquerda do gabinete (largura já escalada, centrada no
 * `socket_pc`) fica a pelo menos `PC_MONITOR_GAP` da borda direita do(s)
 * monitor(es); senão no chão, embaixo do lado direito da mesa.
 */
function pcAnchor(caseWidth: number, monitorRight: number | null): SlotAnchor {
  const [deskAnchor] = SLOT_ANCHORS.pc;
  if (monitorRight === null) {
    return deskAnchor;
  }
  const caseLeft = deskAnchor.position[0] - caseWidth / 2;
  return monitorRight + PC_MONITOR_GAP <= caseLeft ? deskAnchor : PC_FLOOR_ANCHOR;
}

/**
 * Vidro e tampa sólida ocupam a mesma lateral: sempre um ou outro. O vidro
 * aparece a menos que o catálogo diga que não há vidro; a tampa, só sem ele.
 */
function casePanels(partes: ModelParams["partes"]): ModelParams["partes"] {
  const glass = partes?.part_glass_panel !== false;
  return { ...partes, part_glass_panel: glass, part_side_panel: !glass };
}
