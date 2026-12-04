import type { ModelManifest } from "@/lib/models/manifest";
import { DESK, SLOT_ANCHORS, type AnchorSurface, type SlotAnchor } from "./anchors";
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
import {
  assemblePeripherals,
  raiseOverDeskmat,
  type PeripheralSockets,
} from "./assembly-peripherals";
import { DESK_LAYOUTS, mainTopRect } from "./desks";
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
export { KEYBOARD_MOUSE_GAP, MOUSEPAD_MAX_WIDTH } from "./assembly-peripherals";

export interface AssembledScene {
  /**
   * PC, monitor(es), teclado, mouse, tapete, cadeira e extras (mesa, chão,
   * parede). O que se apoia no tampo e cruza o tapete já subiu a espessura dele.
   */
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
  tapete: "deskmat",
  cadeira: "chair",
} as const satisfies Record<MainSlotId, DrawnCategory>;

/** Folga entre dois monitores lado a lado. */
export const MONITOR_GAP = 0.02;

/**
 * Os periféricos usam os encaixes da `desk_120`, como os outros slots
 * (`SLOT_ANCHORS`); `peripheralSockets` dá os de qualquer mesa do contrato.
 */
const PERIPHERAL_SOCKETS: PeripheralSockets = {
  keyboard: SLOT_ANCHORS.teclado[0],
  mouse: SLOT_ANCHORS.mouse[0],
  deskmat: SLOT_ANCHORS.tapete[0],
  top: mainTopRect(DESK_LAYOUTS.desk_120),
};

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
  const peripherals = assemblePeripherals(scene, lookup, manifest, PERIPHERAL_SOCKETS);
  const extras = assembleExtras(scene, lookup, manifest, span?.left ?? null);
  const items = raiseOverDeskmat(
    [
      ...pc.items,
      ...monitors,
      ...peripherals.items,
      ...assembleChair(findItem(scene, "cadeira"), lookup, manifest),
      ...extras.items,
    ],
    DESK.topHeight,
  );
  return {
    items,
    slotAnchors: {
      pc: pc.anchor,
      monitor: SLOT_ANCHORS.monitor[0],
      ...peripherals.anchors,
      cadeira: SLOT_ANCHORS.cadeira[0],
      extra: extras.nextAnchor,
    },
    usedExtraSurfaces: extras.surfaces,
    monitorTop: topOf(items, "monitor"),
    pcTop: topOf(items, "pc"),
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

function assembleChair(
  item: ItemOf<"cadeira"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledItem[] {
  const categoria = SLOT_CATEGORIES.cadeira;
  const product = item && productOf(lookup, item.produto_id, categoria);
  if (!item || !product) {
    return [];
  }
  const params = withColor(product.params_3d, item.cor);
  const body = resolveBody(categoria, product.modelo_3d_id, params, manifest);
  return [placed("cadeira", "cadeira", SLOT_ANCHORS.cadeira[0], body)];
}

interface MonitorSpan {
  /** Menor x da borda esquerda. */
  left: number;
  /** Maior x da borda direita. */
  right: number;
}

/** Bordas dos monitores desenhados; `null` sem monitor. */
function spanOf(monitors: readonly AssembledItem[]): MonitorSpan | null {
  if (monitors.length === 0) {
    return null;
  }
  const bounds = monitors.map(({ position: [x], body }) => {
    const [width] = sizeOf(body);
    return { left: x - width / 2, right: x + width / 2 };
  });
  return {
    left: Math.min(...bounds.map((bound) => bound.left)),
    right: Math.max(...bounds.map((bound) => bound.right)),
  };
}

/** Altura (y) do topo mais alto das peças do slot; `null` sem nenhuma. */
function topOf(items: readonly AssembledItem[], slot: SlotId): number | null {
  const tops = items
    .filter((item) => item.slot === slot)
    .map(({ position: [, y], body }) => y + sizeOf(body)[1]);
  return tops.length > 0 ? Math.max(...tops) : null;
}
