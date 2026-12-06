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
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { assembleExtras } from "./assembly-extras";
import { assembleMonitors, MONITOR_ARM_KEY } from "./assembly-monitors";
import { assemblePc, pcDeskBlockers, type PcBlocker, type PcSurroundings } from "./assembly-pc";
import { assemblePeripherals, footprint, raiseOverDeskmat } from "./assembly-peripherals";
import { drawersOnRight, resolveDeskModel, type TopRect } from "./desks";
import { assembleLedStrips, type LedStripAssembly } from "./led-strips";
import type { Scene } from "./schema";
import type { PcDeskPosition, SlotId } from "./slots";
import {
  assembleWallShelf,
  placeWallShelf,
  wallShelfShownOf,
  type WallShelfAssembly,
  type WallShelfLayout,
  type WallShelfShown,
} from "./wall-shelf";

/** Diferença de altura que ainda conta como apoiado no tampo. */
const ON_TOP_EPSILON = 1e-9;

export type {
  AssembledItem,
  BoxBody,
  ItemBody,
  ModelBody,
  ModelPose,
  ProductLookup,
} from "./assembly-body";
export { localBoxOf, sizeOf } from "./assembly-body";
export { DESK_EXTRA_GAP } from "./assembly-extras";
export {
  MONITOR_ARM_KEY,
  MONITOR_GAP,
  monitorArmOf,
  monitorStandWidth,
  monitorsFit,
  shownMonitors,
} from "./assembly-monitors";
export { GPU_ROTATION_Y, GPU_SOCKET, PC_MONITOR_GAP } from "./assembly-pc";
export type { PcBlocker } from "./assembly-pc";
export { KEYBOARD_MOUSE_GAP, MOUSEPAD_MAX_WIDTH } from "./assembly-peripherals";

export interface AssembledScene {
  /**
   * PC, monitor(es) e o braço deles, teclado, mouse, tapete, cadeira e
   * extras (mesa, chão, parede). O que se apoia no tampo e cruza o tapete já
   * subiu a espessura dele; o braço, preso na borda, e os monitores que ele
   * segura não sobem.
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
  /** Altura (y) do topo do monitor desenhado (sem o braço); `null` sem monitor. */
  monitorTop: number | null;
  /** Altura (y) do topo do gabinete desenhado, na mesa ou no chão; `null` sem gabinete. */
  pcTop: number | null;
  /**
   * Fitas de LED acesas (`fitas`): sob o tampo e atrás de cada monitor
   * desenhado, com os decalques de brilho delas. Fora de `items`: não são
   * peças escolhidas nem têm marcador.
   */
  ledStrips: LedStripAssembly;
  /**
   * A prateleira na parede e o painel hexagonal sob ela (`prateleira`), com
   * o lugar que cabe (ou o motivo) e o halo do painel. Fora de `items`,
   * como as fitas.
   */
  wallShelf: WallShelfAssembly;
}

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
  const { monitors, extras, surroundings } = beforeCase(scene, lookup, manifest);
  const pc = assemblePc(findItem(scene, "pc"), lookup, manifest, surroundings, anchors);
  const peripherals = assemblePeripherals(scene, lookup, manifest, anchors, caseOnTop(pc.items));
  const items = raiseOverDeskmat(
    [
      ...pc.items,
      ...monitors.items,
      ...(monitors.arm ? [monitors.arm] : []),
      ...peripherals.items,
      ...assembleChair(findItem(scene, "cadeira"), lookup, manifest, anchors.cadeira),
      ...extras.items,
    ],
    anchors.topY,
    new Set([...monitors.onArm, MONITOR_ARM_KEY]),
  );
  const wallShelf = assembleWallShelf(scene, desk, items, lookup, manifest);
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
    monitorTop: topOf(
      items.filter((item) => item.key !== MONITOR_ARM_KEY),
      "monitor",
    ),
    pcTop: topOf(items, "pc"),
    ledStrips: assembleLedStrips(
      scene,
      desk,
      items,
      lookup,
      manifest,
      wallShelf.shelf ? wallShelf.layout.shelf : null,
    ),
    wallShelf,
  };
}

/**
 * Onde a prateleira e o painel caberiam na cena como ela está (ou por que
 * não), pedidos ou não: o painel da cena usa para bloquear o interruptor que
 * não cabe e dizer o motivo.
 */
export function wallShelfFit(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null = null,
): WallShelfLayout {
  const desk = resolveDeskModel(scene.mesa.modelo);
  return placeWallShelf(desk, assembleScene(scene, lookup, manifest).items, { panel: true });
}

/**
 * O que a cena desenha da prateleira (ela, o painel e a fita na borda), para
 * a lista de peças e o card. Sem o manifesto: as caixas têm as medidas dos
 * modelos, e a decisão é a mesma da cena.
 */
export function wallShelfShown(scene: Scene, lookup: ProductLookup): WallShelfShown {
  if (scene.prateleira === undefined) {
    return { shelf: false, panel: false, strip: false };
  }
  return wallShelfShownOf(scene, assembleScene(scene, lookup, null).wallShelf.layout);
}

/**
 * O que a montagem põe antes do gabinete (monitores, o braço deles e os
 * extras) e o que disso o gabinete na mesa não pode cobrir.
 */
function beforeCase(scene: Scene, lookup: ProductLookup, manifest: ModelManifest | null) {
  const desk = resolveDeskModel(scene.mesa.modelo);
  const anchors = DESK_ANCHORS[desk];
  const monitors = assembleMonitors(scene, lookup, manifest, anchors);
  const span = spanOf(monitors.items);
  const extras = assembleExtras(scene, lookup, manifest, span?.left ?? null, anchors);
  const surroundings: PcSurroundings = {
    monitors: span,
    arm: monitors.armArea,
    deskExtras: extras.items
      .filter((item) => Math.abs(item.position[1] - anchors.topY) < ON_TOP_EPSILON)
      .map(footprint),
    drawersRight: drawersOnRight(desk, scene.mesa.gaveteiro),
  };
  return { monitors, extras, surroundings };
}

/**
 * Por que o gabinete da cena não cabe em cada lado do tampo (`null`: cabe),
 * como `assembleScene` decide; `null` sem gabinete carregado. O painel usa
 * para bloquear a posição que não cabe e dizer o motivo.
 */
export function pcDeskFit(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null = null,
): Readonly<Record<PcDeskPosition, PcBlocker | null>> | null {
  const anchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  const { surroundings } = beforeCase(scene, lookup, manifest);
  return pcDeskBlockers(findItem(scene, "pc"), lookup, manifest, surroundings, anchors);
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
  const categoria = "chair";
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
