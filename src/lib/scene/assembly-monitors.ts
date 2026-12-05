import type { ModelManifest } from "@/lib/models/manifest";
import { BASE_MONITOR_MODEL, MONITOR_MODELS, monitorModelOf } from "@/lib/models/monitor-models";
import { DESK_ANCHORS, ROOM, type DeskAnchors, type SlotAnchor } from "./anchors";
import {
  inPortrait,
  monitorBoxSize,
  placed,
  productOf,
  resolveBody,
  sizeOf,
  type AssembledItem,
  type ItemBody,
  type ProductLookup,
} from "./assembly-body";
import { clampCenter } from "./assembly-peripherals";
import { resolveDeskModel } from "./desks";
import { allowsPortrait, monitorItems, type ShownMonitor } from "./monitors";
import type { Scene } from "./schema";

/** Folga entre dois monitores lado a lado. */
export const MONITOR_GAP = 0.02;

/**
 * Largura da base do pé sem escala, pelo modelo da família (0,26 m nos 27",
 * 0,30 m nos ultrawide, 0,38 m no superwide; sem modelo da família, a do
 * `monitor_27_flat`): cresce com a largura do monitor (escala x) e não gira
 * no retrato.
 */
export function monitorStandWidth(modelId: string | null | undefined): number {
  return (monitorModelOf(modelId) ?? MONITOR_MODELS[BASE_MONITOR_MODEL]).standWidth;
}

/** Plano da parede da direita (o quarto acaba ali, aberto para a câmera). */
const RIGHT_WALL_X = ROOM.leftWallX + ROOM.width;

/** Diferença que não conta como sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

export interface AssembledMonitors {
  /** Os monitores desenhados, `monitor-0` (o principal) e `monitor-1`. */
  items: AssembledItem[];
  /** Centro do conjunto desenhado, onde o marcador aponta; sem monitor, o `socket_monitor`. */
  anchor: SlotAnchor;
  /**
   * Todos os monitores da cena entraram: nenhum pé fora do tampo nem tela
   * além das paredes. Falso, só o principal foi desenhado.
   */
  fits: boolean;
}

/** O encaixe do monitor e o tampo principal da mesa. */
export type MonitorAnchors = Pick<DeskAnchors, "monitor" | "top">;

interface MonitorBody {
  key: string;
  body: ItemBody;
  /** Largura ocupada no tampo: a da tela em paisagem, a altura do painel em retrato. */
  width: number;
  /** Metade da largura da base do pé. */
  standHalf: number;
  /** O 49" 32:9 (`monitor_superwide_curved`): dois deles nunca dividem a mesa. */
  superwide: boolean;
}

/**
 * Dois superwide passam de 2,3 m de tela: mesmo com os pés no tampo da mesa
 * de 1,60 m, ficam sobrando para os lados. Como antes da família (T38), o
 * par não cabe em nenhuma mesa e só o principal aparece.
 */
function pairAllowed(bodies: readonly MonitorBody[]): boolean {
  return bodies.filter((entry) => entry.superwide).length < 2;
}

/**
 * Um monitor no `socket_monitor`, ou dois lado a lado (o segundo à direita
 * do principal, com `MONITOR_GAP` de folga), com o centro do conjunto puxado
 * em x para dentro do tampo principal (na `desk_l`, o encaixe fica 0,10 m à
 * direita). Mais largo que o tampo, o conjunto fica centrado nele. Se assim
 * um pé sai do tampo ou uma tela passa das paredes, o conjunto anda o mínimo
 * para caber; se nem assim cabe (dois 49"), só o principal aparece.
 * Ultrawide ou curvo em retrato (cena vinda de fora) fica em paisagem.
 */
export function assembleMonitors(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  anchors: MonitorAnchors,
): AssembledMonitors {
  const bodies = monitorItems(scene).flatMap((item, index): MonitorBody[] => {
    const product = productOf(lookup, item.produto_id, "monitor");
    if (!product) {
      return [];
    }
    const landscape = resolveBody("monitor", product.modelo_3d_id, product.params_3d, manifest);
    const portrait = item.orientacao === "retrato" && allowsPortrait(product);
    const body = portrait ? inPortrait(landscape) : landscape;
    const scaleX = sizeOf(landscape)[0] / monitorBoxSize(product.modelo_3d_id)[0];
    return [
      {
        key: `monitor-${index}`,
        body,
        width: sizeOf(body)[0],
        standHalf: (monitorStandWidth(product.modelo_3d_id) * scaleX) / 2,
        superwide: product.modelo_3d_id === "monitor_superwide_curved",
      },
    ];
  });
  if (bodies.length === 0) {
    return { items: [], anchor: anchors.monitor, fits: true };
  }
  const all = pairAllowed(bodies) ? placeSet(bodies, anchors) : null;
  if (all) {
    return { ...all, fits: true };
  }
  const main = bodies.slice(0, 1);
  const placedMain = placeSet(main, anchors) ?? placeAt(main, preferredCenter(main, anchors), anchors);
  return { ...placedMain, fits: false };
}

/**
 * Todos os monitores da cena cabem na mesa dela (pés no tampo, telas entre as
 * paredes), como `assembleScene` os desenha. Sem o manifesto, vale a caixa
 * genérica, que tem as mesmas medidas do modelo em paisagem e em retrato.
 */
export function monitorsFit(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null = null,
): boolean {
  const anchors: MonitorAnchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  return assembleMonitors(scene, lookup, manifest, anchors).fits;
}

/**
 * Os monitores da cena como a montagem os desenha: o segundo que não cabe
 * ao lado do principal não aparece, e o ultrawide e o curvo ficam em paisagem. A lista
 * de peças, o card e o marcador contam a partir daqui.
 */
export function shownMonitors(scene: Scene, lookup: ProductLookup): ShownMonitor[] {
  const fits = monitorsFit(scene, lookup);
  return monitorItems(scene).map((item, index) => {
    const product = productOf(lookup, item.produto_id, "monitor");
    const portrait =
      item.orientacao === "retrato" && (product === undefined || allowsPortrait(product));
    return { item, portrait, shown: fits || index === 0 };
  });
}

/** Cada monitor com o centro dele em relação ao centro do conjunto, da esquerda para a direita. */
function withOffsets(bodies: readonly MonitorBody[]): { entry: MonitorBody; offset: number }[] {
  const [left, right] = bodies;
  if (!left || !right) {
    return bodies.map((entry) => ({ entry, offset: 0 }));
  }
  const distance = (left.width + right.width) / 2 + MONITOR_GAP;
  const first = -(distance + (right.width - left.width) / 2) / 2;
  return [
    { entry: left, offset: first },
    { entry: right, offset: first + distance },
  ];
}

function setWidthOf(bodies: readonly MonitorBody[]): number {
  return bodies.reduce((total, entry) => total + entry.width, 0) + (bodies.length - 1) * MONITOR_GAP;
}

/** Onde o conjunto ficaria sem olhar pés e paredes: no encaixe, puxado para dentro do tampo. */
function preferredCenter(bodies: readonly MonitorBody[], { monitor, top }: MonitorAnchors): number {
  return clampCenter(monitor.position[0], setWidthOf(bodies), top.minX, top.maxX);
}

/**
 * O conjunto no centro preferido, ou o mais perto dele com todos os pés no
 * tampo e as telas entre as paredes; `null` se não há lugar assim.
 */
function placeSet(
  bodies: readonly MonitorBody[],
  anchors: MonitorAnchors,
): Omit<AssembledMonitors, "fits"> | null {
  const { top } = anchors;
  const placedBodies = withOffsets(bodies);
  const half = setWidthOf(bodies) / 2;
  const low = Math.max(
    ROOM.leftWallX + half,
    ...placedBodies.map(({ entry, offset }) => top.minX + entry.standHalf - offset),
  );
  const high = Math.min(
    RIGHT_WALL_X - half,
    ...placedBodies.map(({ entry, offset }) => top.maxX - entry.standHalf - offset),
  );
  if (low > high + EPSILON) {
    return null;
  }
  const preferred = preferredCenter(bodies, anchors);
  const x = preferred < low - EPSILON ? low : preferred > high + EPSILON ? high : preferred;
  return placeAt(bodies, x, anchors);
}

function placeAt(
  bodies: readonly MonitorBody[],
  x: number,
  { monitor: socket }: MonitorAnchors,
): Omit<AssembledMonitors, "fits"> {
  const [socketX, y, z] = socket.position;
  const anchor: SlotAnchor = x === socketX ? socket : { ...socket, position: [x, y, z] };
  const items = withOffsets(bodies).map(({ entry: { key, body }, offset }) =>
    placed(key, "monitor", { ...socket, position: [x + offset, y, z] }, body),
  );
  return { items, anchor };
}
