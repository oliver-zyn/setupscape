import type { ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS, type AnchorSurface, type SlotAnchor } from "./anchors";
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
  clampCenter,
  footprint,
  raiseOverDeskmat,
} from "./assembly-peripherals";
import { resolveDeskModel, type TopRect } from "./desks";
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
 * Monta a lista do que desenhar a partir da cena, das peças e do manifesto,
 * nos encaixes da mesa da cena (`mesa.modelo`; a `desk_120` se o site não a
 * conhece). Mesa e quarto ficam de fora (são sempre desenhados). Peça que
 * ainda não está em `lookup` ou de categoria que não cabe no slot não
 * aparece. Peça sem modelo no manifesto (ou de outra categoria) vira a caixa
 * da categoria.
 */
export function assembleScene(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledScene {
  const desk = resolveDeskModel(scene.mesa.modelo);
  const anchors = DESK_ANCHORS[desk];
  const monitors = assembleMonitors(findItem(scene, "monitor"), lookup, manifest, anchors);
  const span = spanOf(monitors.items);
  const pc = assemblePc(findItem(scene, "pc"), lookup, manifest, span?.right ?? null, anchors);
  const peripherals = assemblePeripherals(scene, lookup, manifest, anchors, caseOnTop(pc.items));
  const extras = assembleExtras(scene, lookup, manifest, span?.left ?? null, anchors);
  const items = raiseOverDeskmat(
    [
      ...pc.items,
      ...monitors.items,
      ...peripherals.items,
      ...assembleChair(findItem(scene, "cadeira"), lookup, manifest, anchors.cadeira),
      ...extras.items,
    ],
    anchors.topY,
  );
  return {
    items,
    slotAnchors: {
      pc: pc.anchor,
      monitor: monitors.anchor,
      ...peripherals.anchors,
      cadeira: anchors.cadeira,
      extra: extras.nextAnchor,
    },
    usedExtraSurfaces: extras.surfaces,
    monitorTop: topOf(items, "monitor"),
    pcTop: topOf(items, "pc"),
  };
}

interface AssembledMonitors {
  items: AssembledItem[];
  /** Centro do monitor ou do par, onde o marcador aponta; sem monitor, o `socket_monitor`. */
  anchor: SlotAnchor;
}

/**
 * Um monitor no `socket_monitor`, ou dois lado a lado centrados nele. O
 * conjunto é puxado em x para dentro do tampo principal (na `desk_l`, o
 * encaixe fica 0,10 m à direita); mais largo que o tampo (dois ultrawide),
 * fica centrado nele, com as telas além da borda e os pés no tampo.
 */
function assembleMonitors(
  item: ItemOf<"monitor"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  { monitor: socket, top }: { monitor: SlotAnchor; top: TopRect },
): AssembledMonitors {
  const product = item && productOf(lookup, item.produto_id, "monitor");
  if (!item || !product) {
    return { items: [], anchor: socket };
  }
  const body = resolveBody("monitor", product.modelo_3d_id, product.params_3d, manifest);
  const width = sizeOf(body)[0];
  const half = (width + MONITOR_GAP) / 2;
  const offsets = item.quantidade === 2 ? [-half, half] : [0];
  const [socketX, y, z] = socket.position;
  const setWidth = offsets.length * width + (offsets.length - 1) * MONITOR_GAP;
  const x = clampCenter(socketX, setWidth, top.minX, top.maxX);
  const anchor: SlotAnchor = x === socketX ? socket : { ...socket, position: [x, y, z] };
  const items = offsets.map((dx, index) =>
    placed(`monitor-${index}`, "monitor", { ...socket, position: [x + dx, y, z] }, body),
  );
  return { items, anchor };
}

/** O contorno do gabinete desenhado no tampo; `null` sem gabinete ou com ele no chão. */
function caseOnTop(pcItems: readonly AssembledItem[]): TopRect | null {
  const drawn = pcItems.find((item) => item.slot === "pc" && item.position[1] > 0);
  return drawn ? footprint(drawn) : null;
}

function assembleChair(
  item: ItemOf<"cadeira"> | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  anchor: SlotAnchor,
): AssembledItem[] {
  const categoria = SLOT_CATEGORIES.cadeira;
  const product = item && productOf(lookup, item.produto_id, categoria);
  if (!item || !product) {
    return [];
  }
  const params = withColor(product.params_3d, item.cor);
  const body = resolveBody(categoria, product.modelo_3d_id, params, manifest);
  return [placed("cadeira", "cadeira", anchor, body)];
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
