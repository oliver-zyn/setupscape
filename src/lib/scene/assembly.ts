import type { ModelManifest } from "@/lib/models/manifest";
import { SLOT_ANCHORS, type AnchorSurface, type SlotAnchor } from "./anchors";
import {
  findItem,
  placed,
  productOf,
  resolveBody,
  sizeOf,
  withColor,
  type AssembledItem,
  type DrawnCategory,
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { assembleExtras } from "./assembly-extras";
import { assemblePc } from "./assembly-pc";
import type { MainSlotId } from "./edit";
import type { Scene } from "./schema";
import type { SlotId } from "./slots";

export type {
  AssembledItem,
  BoxBody,
  ItemBody,
  ModelBody,
  ProductLookup,
} from "./assembly-body";
export { sizeOf } from "./assembly-body";
export { DESK_EXTRA_GAP } from "./assembly-extras";
export { GPU_ROTATION_Y, GPU_SOCKET, PC_MONITOR_GAP } from "./assembly-pc";

export interface AssembledScene {
  /** PC, monitor(es), teclado, mouse, cadeira e extras (mesa, chão, parede). */
  items: readonly AssembledItem[];
  /**
   * Onde a peça de cada slot está ou entraria (o PC no chão quando não cabe
   * na mesa; nos extras, a próxima superfície livre). Os marcadores apontam
   * para cá.
   */
  slotAnchors: Readonly<Record<SlotId, SlotAnchor>>;
  /** Superfícies com um extra desenhado. */
  usedExtraSurfaces: ReadonlySet<AnchorSurface>;
  /** Altura (y) do topo do monitor desenhado; `null` sem monitor. */
  monitorTop: number | null;
  /** Altura (y) do topo do gabinete desenhado, na mesa ou no chão; `null` sem gabinete. */
  pcTop: number | null;
}

/** Categoria esperada em cada slot de um item só; outra categoria não desenha. */
const SLOT_CATEGORIES = {
  pc: "pc_case",
  monitor: "monitor",
  teclado: "keyboard",
  mouse: "mouse",
  cadeira: "chair",
} as const satisfies Record<MainSlotId, DrawnCategory>;

/** Folga entre dois monitores lado a lado. */
export const MONITOR_GAP = 0.02;

/**
 * Monta a lista do que desenhar a partir da cena, das peças e do manifesto.
 * Mesa e quarto ficam de fora (são sempre desenhados). Peça que ainda não
 * está em `lookup` ou de categoria que não cabe no slot não aparece. Peça sem
 * modelo no manifesto (ou de outra categoria) vira a caixa da categoria.
 */
export function assembleScene(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledScene {
  const monitors = assembleMonitors(findItem(scene, "monitor"), lookup, manifest);
  const span = spanOf(monitors);
  const pc = assemblePc(findItem(scene, "pc"), lookup, manifest, span?.right ?? null);
  const extras = assembleExtras(scene, lookup, manifest, span?.left ?? null);
  return {
    items: [
      ...pc.items,
      ...monitors,
      ...assembleSimple("teclado", findItem(scene, "teclado"), lookup, manifest),
      ...assembleSimple("mouse", findItem(scene, "mouse"), lookup, manifest),
      ...assembleSimple("cadeira", findItem(scene, "cadeira"), lookup, manifest),
      ...extras.items,
    ],
    slotAnchors: {
      pc: pc.anchor,
      monitor: SLOT_ANCHORS.monitor[0],
      teclado: SLOT_ANCHORS.teclado[0],
      mouse: SLOT_ANCHORS.mouse[0],
      cadeira: SLOT_ANCHORS.cadeira[0],
      extra: extras.nextAnchor,
    },
    usedExtraSurfaces: extras.surfaces,
    monitorTop: span?.top ?? null,
    pcTop: pc.top,
  };
}

/** Um monitor no encaixe, ou dois lado a lado centrados nele. */
function assembleMonitors(
  item: ItemOf<"monitor"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledItem[] {
  const product = item && productOf(lookup, item.produto_id, "monitor");
  if (!item || !product) {
    return [];
  }
  const body = resolveBody("monitor", product.modelo_3d_id, product.params_3d, manifest);
  const [anchor] = SLOT_ANCHORS.monitor;
  const half = (sizeOf(body)[0] + MONITOR_GAP) / 2;
  const offsets = item.quantidade === 2 ? [-half, half] : [0];
  return offsets.map((dx, index) => {
    const [x, y, z] = anchor.position;
    return placed(`monitor-${index}`, "monitor", { ...anchor, position: [x + dx, y, z] }, body);
  });
}

function assembleSimple(
  slot: "teclado" | "mouse" | "cadeira",
  item: ItemOf<"teclado" | "mouse" | "cadeira"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledItem[] {
  const categoria = SLOT_CATEGORIES[slot];
  const product = item && productOf(lookup, item.produto_id, categoria);
  if (!item || !product) {
    return [];
  }
  const params = withColor(product.params_3d, item.cor);
  const body = resolveBody(categoria, product.modelo_3d_id, params, manifest);
  return [placed(slot, slot, SLOT_ANCHORS[slot][0], body)];
}

interface MonitorSpan {
  /** Menor x da borda esquerda. */
  left: number;
  /** Maior x da borda direita. */
  right: number;
  /** Altura (y) do topo. */
  top: number;
}

/** Bordas e topo dos monitores desenhados; `null` sem monitor. */
function spanOf(monitors: readonly AssembledItem[]): MonitorSpan | null {
  if (monitors.length === 0) {
    return null;
  }
  const bounds = monitors.map(({ position: [x, y], body }) => {
    const [width, height] = sizeOf(body);
    return { left: x - width / 2, right: x + width / 2, top: y + height };
  });
  return {
    left: Math.min(...bounds.map((bound) => bound.left)),
    right: Math.max(...bounds.map((bound) => bound.right)),
    top: Math.max(...bounds.map((bound) => bound.top)),
  };
}
