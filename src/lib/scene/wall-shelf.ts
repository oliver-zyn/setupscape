import { DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import type { ModelManifest } from "@/lib/models/manifest";
import { ROOM, type Vec3 } from "./anchors";
import {
  productOf,
  resolveBody,
  withColor,
  type AssembledItem,
  type BoxBody,
  type ItemBody,
  type ProductLookup,
} from "./assembly-body";
import { DESK_LAYOUTS, mainTopRect, toNanometer, type DeskModelId } from "./desks";
import { itemBox, type SubjectBox } from "./framing-subject";
import type { GlowDecal } from "./led-strips";
import { HEX_PANEL_FOLLOWS_ROOM, type Scene } from "./schema";

/**
 * Prateleira flutuante na parede de fundo e painel hexagonal de LED sob ela
 * (`prateleira` da cena), por funções puras: onde cada um cabe na parede
 * (`placeWallShelf`), os encaixes da prateleira (`wallShelfSockets`) e o que
 * desenhar (`assembleWallShelf`). As medidas seguem o STYLE_KIT ("Rodada 3b:
 * prateleira flutuante e painel hexagonal de LED"). Nenhuma luz nova: o
 * painel acende pelo `emissive_hex`, o bloom e o halo na parede.
 */

/** As peças do catálogo (`data/catalog/manual.json`) que a montagem usa, pelo id fixo. */
export const WALL_SHELF_PRODUCT_ID = "prateleira-flutuante";
export const HEX_PANEL_PRODUCT_ID = "painel-hexagonal-de-led";

/** O `wall_shelf` sem escala: largura (x), espessura (y) e fundo (z). */
export const WALL_SHELF_SIZE = { width: 0.8, thickness: 0.025, depth: 0.2 } as const;
/** A largura que a montagem usa: a do modelo, ou até 0,6 m (escala 0,75) quando um pôster toma a parede. */
export const WALL_SHELF_WIDTH = { min: 0.6, max: 0.8 } as const;
/** Altura da face de baixo da prateleira (STYLE_KIT): acima de um 27" com pé (topo a 1,216 m). */
export const SHELF_BOTTOM = { min: 1.45, max: 1.6 } as const;
/**
 * Até onde a prateleira sobe por causa do painel: sem lado livre, ele vai
 * inteiro para cima dos monitores e do braço, e ela sobe junto. Sem o
 * painel, ela fica em `SHELF_BOTTOM`.
 */
export const SHELF_BOTTOM_WITH_PANEL = 1.85;
/** Folga entre o topo dos monitores, do braço e das peças junto da parede e a face de baixo da prateleira. */
export const SHELF_CLEARANCE = 0.05;
/** Altura reservada para os objetos sobre a prateleira (até ~0,25 m, STYLE_KIT). */
const SHELF_ITEMS_HEIGHT = 0.25;
/** Folga entre a prateleira e um pôster, de lado. */
const WALL_ITEM_GAP = 0.05;
/** Folga até a parede da esquerda (a da janela). */
const SIDE_WALL_GAP = 0.05;
/** Peça que encosta na parede de fundo (o pôster): a caixa dela começa a menos disso do plano. */
const ON_WALL = 0.005;
/** O que fica a menos disso da parede de fundo está embaixo da prateleira: o fundo dela e mais 5 cm. */
const SHELF_COLUMN = WALL_SHELF_SIZE.depth + 0.05;
/**
 * Quanto os ramos da planta pendente descem abaixo da face de cima da
 * prateleira (STYLE_KIT, `plant_hanging`): com ela, a prateleira sobe (até
 * `SHELF_BOTTOM.max`) para as pontas pararem no topo do que está embaixo.
 */
const HANGING_DROP = 0.36;

/** O `hex_panel`: largura, altura e espessura do conjunto, sem escala (`scale_axes` vazio). */
export const HEX_PANEL_SIZE = { width: 0.508, height: 0.328, depth: 0.012 } as const;
/** Do topo do painel à face de baixo da prateleira: o de sempre e o mínimo do STYLE_KIT. */
export const HEX_PANEL_GAP = { usual: 0.05, min: 0.03 } as const;
/**
 * Folga do painel até um monitor, o braço, um pôster ou uma peça junto da
 * parede: de lado, em cima, e entre o topo deles e o painel quando ele passa
 * por cima (`over`).
 */
export const HEX_PANEL_CLEARANCE = { side: 0.03, above: 0.02, over: 0.05 } as const;
/** O centro do painel fica à esquerda do centro da prateleira, como na prévia do STYLE_KIT. */
const HEX_PANEL_OFFSET_X = -0.12;
/** Quanto do painel, no mínimo, fica sob a prateleira (em x): longe dela, ele parece solto. */
const HEX_PANEL_MIN_OVERLAP = 0.05;

/** O halo do painel passa das bordas dele: quanto a mais na largura e na altura. */
const HEX_HALO_MARGIN = { x: 0.5, y: 0.45 } as const;
/** Afastamento dos decalques da parede: o mesmo da luz do quarto e das fitas. */
const DECAL_WALL_GAP = 0.003;

const EPSILON = 1e-9;

/**
 * Encaixes do `wall_shelf` (STYLE_KIT), relativos à origem, na escala 1: os
 * quatro objetos sobre a tábua, as duas plantas pendentes nas quinas da
 * frente e a fita sob a borda da frente.
 */
export const WALL_SHELF_SOCKETS = {
  socket_item_1: [-0.3, 0.025, 0.1],
  socket_item_2: [-0.1, 0.025, 0.1],
  socket_item_3: [0.1, 0.025, 0.1],
  socket_item_4: [0.3, 0.025, 0.1],
  socket_hang_left: [-0.35, 0, 0.2],
  socket_hang_right: [0.35, 0, 0.2],
  socket_strip: [0, 0, 0.185],
} as const satisfies Readonly<Record<string, Vec3>>;

export type WallShelfSocket = keyof typeof WALL_SHELF_SOCKETS;

/** Largura útil de cada `socket_item_*` na escala 1 (um quarto da tábua). */
const SHELF_ITEM_WIDTH = 0.2;

/** A prateleira na parede. */
export interface ShelfPlacement {
  /** Origem do `wall_shelf`: no plano da parede, no centro da borda de trás, na face de baixo. */
  position: Vec3;
  /** Largura da tábua; a escala x do modelo é `width / WALL_SHELF_SIZE.width`. */
  width: number;
}

/** O painel hexagonal na parede. */
export interface PanelPlacement {
  /** Origem do `hex_panel`: no plano da parede, no centro do conjunto. */
  position: Vec3;
}

/**
 * Por que a prateleira não cabe: `poster`, um pôster deixa menos de 0,6 m de
 * parede sobre o tampo; `altura`, os monitores (ou o braço, ou uma peça
 * junto da parede) sobem demais e a face de baixo passaria de 1,60 m.
 */
export type WallShelfBlocker = "poster" | "altura";

/**
 * Por que o painel não cabe: `prateleira`, ela mesma não cabe; `espaco`, sob
 * a prateleira não sobra parede fora dos monitores, do braço e do pôster.
 */
export type HexPanelBlocker = "prateleira" | "espaco";

export interface WallShelfLayout {
  shelf: ShelfPlacement | null;
  /** `null` quando a prateleira cabe. */
  shelfBlocker: WallShelfBlocker | null;
  /** `null` sem o painel pedido ou quando ele não cabe. */
  panel: PanelPlacement | null;
  /** `null` quando o painel cabe ou não foi pedido. */
  panelBlocker: HexPanelBlocker | null;
}

/** Trecho de x livre na parede. */
interface Span {
  minX: number;
  maxX: number;
}

/**
 * Onde a prateleira (e, com `panel`, o painel sob ela) fica na parede de
 * fundo, a partir das peças já montadas:
 *
 * - em x, no meio do maior trecho de parede sobre o tampo principal (na L,
 *   sem o braço) livre de pôster, com 0,8 m (ou até 0,6 m, se o pôster deixa
 *   menos), longe da parede da esquerda;
 * - em y, a face de baixo a 1,45 m, ou mais alta até 1,60 m para ficar
 *   `SHELF_CLEARANCE` acima do topo dos monitores e do braço (sempre) e das
 *   peças junto da parede sob ela;
 * - o painel, `HEX_PANEL_GAP.usual` abaixo dela, à esquerda do centro, ou
 *   deslocado para o lado livre, sem ficar atrás de um monitor, do braço, de
 *   um pôster ou de uma peça junto da parede, e com parte dele sob a
 *   prateleira; se não houver lado livre, a prateleira sobe (até 1,60 m e,
 *   se preciso, até 1,85 m, `SHELF_BOTTOM_WITH_PANEL`) para o painel ficar
 *   inteiro acima do topo do que está embaixo, com 5 cm de folga.
 *
 * O que não cabe fica `null`, com o motivo.
 */
export function placeWallShelf(
  desk: DeskModelId,
  items: readonly AssembledItem[],
  { panel, hanging = false }: { panel: boolean; hanging?: boolean },
): WallShelfLayout {
  const boxes = items.map((item) => ({ item, box: itemBox(item) }));
  const isOnWall = ({ item, box }: { item: AssembledItem; box: SubjectBox }) =>
    item.slot === "extra" && box.min[2] <= ROOM.backWallZ + ON_WALL;
  const onWall = boxes.filter(isOnWall).map(({ box }) => box);
  // Monitores e braço contam sempre; o resto, só junto da parede (sob a prateleira).
  const below = boxes
    .filter((entry) => !isOnWall(entry))
    .filter(({ item, box }) => item.slot === "monitor" || box.min[2] < ROOM.backWallZ + SHELF_COLUMN)
    .map(({ item, box }) => ({ box, always: item.slot === "monitor" }));

  const span = shelfSpan(desk, onWall);
  if (span === null) {
    return refused("poster");
  }
  const highest = Math.max(
    Number.NEGATIVE_INFINITY,
    ...below.filter(({ box, always }) => always || crossesX(box, span)).map(({ box }) => box.max[1]),
  );
  const bottom = toNanometer(Math.max(SHELF_BOTTOM.min, highest + SHELF_CLEARANCE));
  if (bottom > SHELF_BOTTOM.max + EPSILON) {
    return refused("altura");
  }
  if (hanging) {
    // Com a planta pendente, sobe o que puder para os ramos não cruzarem os monitores.
    const forPlant = toNanometer(Math.min(SHELF_BOTTOM.max, highest + HANGING_DROP - WALL_SHELF_SIZE.thickness));
    return placeShelfAndPanel(span, Math.max(bottom, forPlant), panel, onWall, below);
  }
  return placeShelfAndPanel(span, bottom, panel, onWall, below);
}

function placeShelfAndPanel(
  span: Span,
  bottom: number,
  panel: boolean,
  onWall: readonly SubjectBox[],
  below: readonly { box: SubjectBox }[],
): WallShelfLayout {
  const shelfAt = (y: number): ShelfPlacement => ({
    position: [toNanometer((span.minX + span.maxX) / 2), y, ROOM.backWallZ],
    width: toNanometer(span.maxX - span.minX),
  });
  if (!panel) {
    return { shelf: shelfAt(bottom), shelfBlocker: null, panel: null, panelBlocker: null };
  }
  const obstacles = [...onWall, ...below.map(({ box }) => box)];
  const placed = placePanel(span, bottom, onWall, obstacles);
  return placed === null
    ? { shelf: shelfAt(bottom), shelfBlocker: null, panel: null, panelBlocker: "espaco" }
    : { shelf: shelfAt(placed.bottom), shelfBlocker: null, panel: placed.panel, panelBlocker: null };
}

function refused(shelfBlocker: WallShelfBlocker): WallShelfLayout {
  return { shelf: null, shelfBlocker, panel: null, panelBlocker: "prateleira" };
}

/**
 * O trecho da parede sobre o tampo principal, sem os pôsteres (com folga)
 * que cruzam a faixa da prateleira e dos objetos sobre ela: o maior deles,
 * com a prateleira no meio; `null` se nenhum tem 0,6 m.
 */
function shelfSpan(desk: DeskModelId, onWall: readonly SubjectBox[]): Span | null {
  const top = mainTopRect(DESK_LAYOUTS[desk]);
  const band = {
    min: SHELF_BOTTOM.min,
    max: SHELF_BOTTOM_WITH_PANEL + WALL_SHELF_SIZE.thickness + SHELF_ITEMS_HEIGHT,
  };
  let free: Span[] = [{ minX: Math.max(top.minX, ROOM.leftWallX + SIDE_WALL_GAP), maxX: top.maxX }];
  for (const box of onWall) {
    if (box.min[1] < band.max && box.max[1] > band.min) {
      free = free.flatMap((span) => without(span, box.min[0] - WALL_ITEM_GAP, box.max[0] + WALL_ITEM_GAP));
    }
  }
  const widest = free.reduce<Span | null>(
    (best, span) => (best === null || span.maxX - span.minX > best.maxX - best.minX ? span : best),
    null,
  );
  if (widest === null || widest.maxX - widest.minX < WALL_SHELF_WIDTH.min - EPSILON) {
    return null;
  }
  const width = Math.min(WALL_SHELF_WIDTH.max, widest.maxX - widest.minX);
  const center = (widest.minX + widest.maxX) / 2;
  return { minX: center - width / 2, maxX: center + width / 2 };
}

/** O trecho sem o intervalo de `from` a `to` (zero, uma ou duas partes). */
function without(span: Span, from: number, to: number): Span[] {
  if (to <= span.minX || from >= span.maxX) return [span];
  const parts: Span[] = [];
  if (from > span.minX) parts.push({ minX: span.minX, maxX: from });
  if (to < span.maxX) parts.push({ minX: to, maxX: span.maxX });
  return parts;
}

function crossesX(box: SubjectBox, span: Span): boolean {
  return box.min[0] < span.maxX - EPSILON && box.max[0] > span.minX + EPSILON;
}

/**
 * O painel sob a prateleira na altura `bottom`; se não há lado livre, a
 * prateleira sobe até o painel ficar inteiro acima das peças que não estão
 * na parede (com `HEX_PANEL_CLEARANCE.over`) e que ele cruza em x, sem
 * passar de `SHELF_BOTTOM_WITH_PANEL`. A subida é a menor possível: até
 * 1,60 m quando dá, além disso só quando precisa. O pôster continua
 * bloqueando de lado.
 */
function placePanel(
  span: Span,
  bottom: number,
  onWall: readonly SubjectBox[],
  obstacles: readonly SubjectBox[],
): { bottom: number; panel: PanelPlacement } | null {
  const usual = panelAt(span, bottom, HEX_PANEL_GAP.usual, obstacles);
  if (usual !== null) {
    return { bottom, panel: usual };
  }
  const reach = panelReach(span);
  const underneath = obstacles.filter((box) => !onWall.includes(box) && crossesX(box, reach));
  // Uma altura por topo, do mais baixo ao mais alto: o painel passa por cima
  // dos mais baixos e desvia de lado dos mais altos; vale a primeira que cabe.
  const tops = [...new Set(underneath.map((box) => box.max[1]))].sort((a, b) => a - b);
  for (const top of tops) {
    const raised = toNanometer(top + HEX_PANEL_CLEARANCE.over + HEX_PANEL_SIZE.height + HEX_PANEL_GAP.min);
    if (raised > SHELF_BOTTOM_WITH_PANEL + EPSILON) break;
    if (!(raised > bottom)) continue;
    const above = panelAt(span, raised, HEX_PANEL_GAP.min, obstacles);
    if (above !== null) return { bottom: raised, panel: above };
  }
  return null;
}

/** Onde as bordas do painel podem ir para ele ficar com parte sob a prateleira. */
function panelReach(span: Span): Span {
  return {
    minX: span.minX - HEX_PANEL_SIZE.width + HEX_PANEL_MIN_OVERLAP,
    maxX: span.maxX + HEX_PANEL_SIZE.width - HEX_PANEL_MIN_OVERLAP,
  };
}

/**
 * O painel com o topo `gap` abaixo da prateleira: no lugar preferido ou
 * encostado (com folga) ao lado de algo que o cruza na altura, o mais perto
 * do preferido; `null` se todo lugar cruza alguma coisa.
 */
function panelAt(span: Span, shelfBottom: number, gap: number, obstacles: readonly SubjectBox[]): PanelPlacement | null {
  const half = HEX_PANEL_SIZE.width / 2;
  const top = shelfBottom - gap;
  const bottom = top - HEX_PANEL_SIZE.height;
  const blocking = obstacles.filter(
    (box) => box.min[1] < top + HEX_PANEL_CLEARANCE.above && box.max[1] > bottom - HEX_PANEL_CLEARANCE.above,
  );
  const preferred = (span.minX + span.maxX) / 2 + HEX_PANEL_OFFSET_X;
  const reach = panelReach(span);
  const minCenter = Math.max(reach.minX + half, ROOM.leftWallX + SIDE_WALL_GAP + half);
  const maxCenter = reach.maxX - half;
  const side = HEX_PANEL_CLEARANCE.side;
  const free = (x: number) =>
    x >= minCenter - EPSILON &&
    x <= maxCenter + EPSILON &&
    blocking.every((box) => x + half <= box.min[0] - side + EPSILON || x - half >= box.max[0] + side - EPSILON);
  const best = [preferred, ...blocking.flatMap((box) => [box.min[0] - side - half, box.max[0] + side + half])]
    .filter(free)
    .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0];
  return best === undefined
    ? null
    : { position: [toNanometer(best), toNanometer(top - HEX_PANEL_SIZE.height / 2), ROOM.backWallZ] };
}

/**
 * Os encaixes da prateleira no mundo: a posição de cada `socket_*` com a
 * escala x da tábua (y e z não escalam). Para os objetos e plantas sobre a
 * prateleira (T86 e T87) e a fita na borda.
 */
export function wallShelfSockets({ position: [x, y, z], width }: ShelfPlacement): Readonly<Record<WallShelfSocket, Vec3>> {
  const scale = width / WALL_SHELF_SIZE.width;
  const sockets = {} as Record<WallShelfSocket, Vec3>;
  for (const [name, [sx, sy, sz]] of Object.entries(WALL_SHELF_SOCKETS) as [WallShelfSocket, Vec3][]) {
    sockets[name] = [toNanometer(x + sx * scale), toNanometer(y + sy), toNanometer(z + sz)];
  }
  return sockets;
}

/** Largura útil de cada `socket_item_*` na prateleira montada. */
export function wallShelfItemWidth({ width }: ShelfPlacement): number {
  return toNanometer((SHELF_ITEM_WIDTH * width) / WALL_SHELF_SIZE.width);
}

/**
 * A cor do painel hexagonal: a própria, senão a da luz do quarto, senão o
 * roxo padrão da luz do quarto. `null` sem o painel pedido.
 */
export function hexPanelColor(scene: Scene): string | null {
  const shelf = scene.prateleira;
  if (shelf?.painel !== true) return null;
  const own = shelf.cor_painel;
  return own !== undefined && own !== HEX_PANEL_FOLLOWS_ROOM ? own : (scene.ambiente?.cor ?? DEFAULT_ROOM_LIGHT_COLOR);
}

/** As peças da prateleira (para o cache), quando a cena a pede: ela e, com o painel ligado, ele. */
export function wallShelfProductIds(scene: Scene): string[] {
  const shelf = scene.prateleira;
  if (!shelf) return [];
  return shelf.painel === true ? [WALL_SHELF_PRODUCT_ID, HEX_PANEL_PRODUCT_ID] : [WALL_SHELF_PRODUCT_ID];
}

/** O que a cena desenha da prateleira: ela, o painel e a fita na borda. */
export interface WallShelfShown {
  shelf: boolean;
  panel: boolean;
  strip: boolean;
}

/** Pedido na cena e com lugar na parede (`layout` da mesma montagem). */
export function wallShelfShownOf(scene: Scene, layout: WallShelfLayout): WallShelfShown {
  const shelf = scene.prateleira !== undefined && layout.shelf !== null;
  return {
    shelf,
    panel: shelf && scene.prateleira?.painel === true && layout.panel !== null,
    strip: shelf && scene.fitas?.prateleira === true,
  };
}

/** Uma peça de parede a desenhar, fora dos itens escolhidos (sem marcador). */
export interface AssembledWallPiece {
  /** Estável entre montagens: serve de `key` no React. */
  key: string;
  /** Origem do modelo, no plano da parede. */
  position: Vec3;
  /** O modelo, ou a caixa da categoria encostada na parede como ele. */
  body: ItemBody;
}

export interface WallShelfAssembly {
  /** Onde a prateleira e o painel cabem (ou o motivo), pedidos ou não na cena. */
  layout: WallShelfLayout;
  shelf: AssembledWallPiece | null;
  panel: AssembledWallPiece | null;
  /** O halo do painel na parede (a qualidade Baixa não o desenha). */
  glow: readonly GlowDecal[];
}

/**
 * A prateleira e o painel da cena, a partir das peças já montadas: só o que
 * a cena pede, cabe na parede e tem a peça no cache, como as outras peças.
 * Com uma planta pendente nela (`hanging`), a prateleira sobe para os ramos.
 */
export function assembleWallShelf(
  scene: Scene,
  desk: DeskModelId,
  items: readonly AssembledItem[],
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  hanging = false,
): WallShelfAssembly {
  const request = scene.prateleira;
  const layout = placeWallShelf(desk, items, { panel: request?.painel === true, hanging });
  const shelfProduct = request && layout.shelf ? productOf(lookup, WALL_SHELF_PRODUCT_ID, "wall_shelf") : undefined;
  if (!request || !layout.shelf || !shelfProduct) {
    return { layout, shelf: null, panel: null, glow: [] };
  }
  const params = withColor(shelfProduct.params_3d, request.cor);
  const escala = { x: layout.shelf.width / WALL_SHELF_SIZE.width };
  const shelf: AssembledWallPiece = {
    key: "prateleira",
    position: layout.shelf.position,
    body: againstWall(resolveBody("wall_shelf", shelfProduct.modelo_3d_id, { ...params, escala }, manifest), "base"),
  };
  const panelProduct = layout.panel ? productOf(lookup, HEX_PANEL_PRODUCT_ID, "hex_panel") : undefined;
  if (!layout.panel || !panelProduct) {
    return { layout, shelf, panel: null, glow: [] };
  }
  const panel: AssembledWallPiece = {
    key: "painel-hexagonal",
    position: layout.panel.position,
    body: againstWall(resolveBody("hex_panel", panelProduct.modelo_3d_id, panelProduct.params_3d, manifest), "center"),
  };
  return { layout, shelf, panel, glow: [hexHalo(layout.panel)] };
}

/** O halo na parede atrás do painel, centrado nele e maior que ele. */
function hexHalo({ position: [x, y] }: PanelPlacement): GlowDecal {
  return {
    name: "brilho_painel_hexagonal",
    position: [x, y, ROOM.backWallZ + DECAL_WALL_GAP],
    rotation: [0, 0, 0],
    size: [HEX_PANEL_SIZE.width + HEX_HALO_MARGIN.x, HEX_PANEL_SIZE.height + HEX_HALO_MARGIN.y],
    weight: 1,
  };
}

/**
 * Os dois modelos crescem da parede para a frente (+Z): a caixa genérica, que
 * nasce centrada na origem em z, vem para a frente da parede. A da prateleira
 * fica em pé sobre a origem (`base`, a face de baixo); a do painel, centrada
 * nela em y (`center`).
 */
function againstWall(body: ItemBody, origin: "base" | "center"): ItemBody {
  return body.kind === "box" ? wallBox(body, origin) : { ...body, fallback: wallBox(body.fallback, origin) };
}

function wallBox(box: BoxBody, origin: "base" | "center"): BoxBody {
  const [, height, depth] = box.size;
  return { ...box, center: [box.center[0], origin === "base" ? height / 2 : 0, depth / 2] };
}
