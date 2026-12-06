import type { ModelManifest } from "@/lib/models/manifest";
import { ROOM, type Vec3 } from "./anchors";
import {
  localBoxOf,
  productOf,
  resolveBody,
  withColor,
  type AssembledItem,
  type BoxBody,
  type DrawnCategory,
  type ItemBody,
  type ProductLookup,
} from "./assembly-body";
import { DESK_LAYOUTS, DRAWERS_DESK, deskSocket, mainTopRect, toNanometer, type DeskModelId } from "./desks";
import { itemBox, placedBox, type SubjectBox } from "./framing-subject";
import type { AssembledStrip, GlowDecal, LedStripAssembly } from "./led-strips";
import { ROOM_DECOR_PIECES, type RoomDecorPiece, type Scene } from "./schema";
import type { AssembledWallPiece, WallShelfAssembly } from "./wall-shelf";

/**
 * O quarto vestido (`decoracao` da cena), por funções puras: onde o tapete
 * felpudo, o banquinho e o painel ripado ficam (`placeRoomDecor`), o que
 * desenhar (`assembleRoomDecor`) e o que passa a ficar montado nas ripas
 * (`mountOnSlatPanel`). As medidas seguem o STYLE_KIT ("Rodada 3b: quarto
 * vestido e apoio de pulso"). Nada aqui empurra outra peça: o tapete fica sob
 * o que está no chão (afunda no pelo), o banquinho procura o vão livre e o
 * painel sobe acima do que encosta na parede.
 */

/** As peças do catálogo (`data/catalog/manual.json`) que a montagem usa, pelo id fixo. */
export const ROOM_DECOR_PRODUCT_IDS: Readonly<Record<RoomDecorPiece, string>> = {
  tapete: "tapete-felpudo",
  banquinho: "banquinho",
  painel_ripado: "painel-ripado",
};

const CATEGORY_OF: Readonly<Record<RoomDecorPiece, DrawnCategory>> = {
  tapete: "rug",
  banquinho: "stool",
  painel_ripado: "slat_panel",
};

/** O `rug_fluffy` sem escala: largura (x), altura do pelo (y) e fundo (z). */
export const RUG_SIZE = { width: 1.622, height: 0.015, depth: 1.122 } as const;
/** Escala do tapete (x e z) que ainda não deixa os cantos tortos. */
const RUG_SCALE = { min: 0.6, max: 1 } as const;
/** Do centro do tampo principal ao centro do tapete (z): sob a cadeira e a metade da frente da mesa. */
const RUG_FROM_TOP_CENTER = 0.5;
/** Folga do tapete até as paredes. */
const RUG_WALL_GAP = 0.02;

/** O `stool` (pufe): diâmetro na barriga e altura. */
export const STOOL_SIZE = { diameter: 0.386, height: 0.42 } as const;
/** Do centro do vão sob a mesa ao centro do banquinho (x), de cada lado, como no contexto do STYLE_KIT. */
const STOOL_SIDE_OFFSET = 0.26;
/** Do encaixe da cadeira ao centro do banquinho (z): z = -0,03 na `desk_120`, longe da cadeira. */
const STOOL_FROM_CHAIR = -0.58;
/** Folga do banquinho até as pernas, o gaveteiro, o gabinete e o resto no chão. */
const STOOL_GAP = 0.02;
/** O gaveteiro da `desk_120_drawers`, à esquerda (x relativo à origem), do chão ao tampo. */
const DRAWERS_X = { min: -0.555, max: -0.155 } as const;
const DRAWERS_TOP = 0.75;

/** O `slat_panel` sem escala: largura, altura e espessura (frente das ripas a 3 cm da parede). */
export const SLAT_PANEL_SIZE = { width: 1.2, height: 1, depth: 0.03 } as const;
/** Largura que a montagem usa (escala x de 0,75 a 1,5): a do tampo principal, dentro disso. */
export const SLAT_PANEL_WIDTH = { min: 0.9, max: 1.8 } as const;
/** Borda de baixo: acima do tampo e dos grampos que passam atrás da borda dele. */
export const SLAT_PANEL_BOTTOM = 0.8;
/** Folga entre o topo do que encosta na parede e a borda de baixo do painel. */
const SLAT_PANEL_CLEARANCE = 0.02;
/** O painel não passa disso (o alto da parede fica para o brilho e as estrelas). */
const SLAT_PANEL_MAX_TOP = ROOM.wallHeight - 0.3;

/** Encosta na parede de fundo: a caixa começa a menos disso do plano dela. */
const ON_WALL = 0.005;
/** O decalque mais longe que isso da parede de fundo não está nela. */
const ON_BACK_WALL = 0.01;
const EPSILON = 1e-9;

export interface RugPlacement {
  /** Origem do `rug_fluffy`: no chão, no centro. */
  position: Vec3;
  /** Escala x e z (1, salvo se o quarto não comporta). */
  scale: { x: number; z: number };
}

export interface SlatPanelPlacement {
  /** Origem do `slat_panel`: no plano da parede de fundo, no centro da face de trás. */
  position: Vec3;
  width: number;
  height: number;
}

/** Onde cada peça do quarto vestido cabe (pedida ou não); `null` sem lugar. */
export interface RoomDecorLayout {
  rug: RugPlacement;
  /** Origem do `stool` (centro da base, no chão); `null`: o vão sob a mesa está tomado. */
  stool: Vec3 | null;
  /** `null`: o que encosta na parede atrás da mesa sobe demais. */
  slatPanel: SlatPanelPlacement | null;
}

/**
 * Onde o quarto vestido fica, a partir das peças já montadas (`items`): o
 * tapete sob a cadeira e a frente da mesa; o banquinho sob a mesa, do lado
 * sem o gaveteiro (o direito, salvo com ele à direita), no outro lado se
 * esse está tomado (o gabinete no chão) e, por fim, no vão livre mais perto
 * do meio; o painel ripado atrás da mesa, acima do que encosta na parede.
 * `clamped` são as peças presas na borda do tampo (o braço do monitor, o
 * microfone): o grampo delas passa atrás da borda abaixo do painel.
 */
export function placeRoomDecor(
  desk: DeskModelId,
  drawersRight: boolean,
  items: readonly AssembledItem[],
  clamped: ReadonlySet<string>,
): RoomDecorLayout {
  const standing = items.filter((item) => !clamped.has(item.key) && !onBackWall(item)).map(itemBox);
  return {
    rug: placeRug(desk),
    stool: placeStool(desk, drawersRight, items.map(itemBox)),
    slatPanel: placeSlatPanel(desk, standing),
  };
}

/** O que está pendurado na parede de fundo (os pôsteres): vai para as ripas, não as empurra. */
function onBackWall(item: AssembledItem): boolean {
  return item.slot === "extra" && itemBox(item).min[2] <= ROOM.backWallZ + ON_WALL;
}

/** O tapete centrado no tampo principal (x) e sob a cadeira (z), menor só se o quarto não comporta. */
export function placeRug(desk: DeskModelId): RugPlacement {
  const top = mainTopRect(DESK_LAYOUTS[desk]);
  const x = toNanometer((top.minX + top.maxX) / 2);
  const z = toNanometer((top.minZ + top.maxZ) / 2 + RUG_FROM_TOP_CENTER);
  const halfX = Math.min(x - ROOM.leftWallX, ROOM.leftWallX + ROOM.width - x) - RUG_WALL_GAP;
  const halfZ = Math.min(z - ROOM.backWallZ, ROOM.backWallZ + ROOM.depth - z) - RUG_WALL_GAP;
  return { position: [x, 0, z], scale: { x: rugScale(halfX, RUG_SIZE.width), z: rugScale(halfZ, RUG_SIZE.depth) } };
}

function rugScale(half: number, size: number): number {
  return toNanometer(Math.min(RUG_SCALE.max, Math.max(RUG_SCALE.min, (2 * half) / size)));
}

/**
 * O banquinho sob a mesa, entre as pernas, sem encostar em nada do chão
 * (`obstacles`) nem no gaveteiro. `null` se o vão está tomado.
 */
export function placeStool(desk: DeskModelId, drawersRight: boolean, obstacles: readonly SubjectBox[]): Vec3 | null {
  const layout = DESK_LAYOUTS[desk];
  const [chairX, , chairZ] = deskSocket(layout, "chair");
  const z = toNanometer(chairZ + STOOL_FROM_CHAIR);
  const radius = STOOL_SIZE.diameter / 2;
  const range = {
    min: layout.origin[0] - layout.rightLegInnerX + STOOL_GAP + radius,
    max: layout.origin[0] + layout.rightLegInnerX - STOOL_GAP - radius,
  };
  const blocked = [...obstacles, ...drawersBox(desk, drawersRight)]
    .filter(
      (box) =>
        box.min[1] < STOOL_SIZE.height - EPSILON &&
        box.max[1] > EPSILON &&
        box.min[2] < z + radius + STOOL_GAP - EPSILON &&
        box.max[2] > z - radius - STOOL_GAP + EPSILON,
    )
    .map((box) => ({ min: box.min[0] - STOOL_GAP - radius, max: box.max[0] + STOOL_GAP + radius }));
  const free = (x: number) =>
    x >= range.min - EPSILON &&
    x <= range.max + EPSILON &&
    blocked.every((block) => x <= block.min + EPSILON || x >= block.max - EPSILON);
  const side = drawersRight ? -1 : 1;
  const candidates = [
    chairX + side * STOOL_SIDE_OFFSET,
    chairX - side * STOOL_SIDE_OFFSET,
    // Os dois lados tomados: o centro livre mais perto do meio, entre o que está lá.
    ...[range.min, range.max, ...blocked.flatMap((block) => [block.min, block.max])].sort(
      (a, b) => Math.abs(a - chairX) - Math.abs(b - chairX),
    ),
  ];
  const x = candidates.find(free);
  return x === undefined ? null : [toNanometer(x), 0, z];
}

/** O gaveteiro da `desk_120_drawers` (espelhado com ele à direita); nas outras mesas, nada. */
function drawersBox(desk: DeskModelId, drawersRight: boolean): SubjectBox[] {
  if (desk !== DRAWERS_DESK) return [];
  const layout = DESK_LAYOUTS[desk];
  const top = mainTopRect(layout);
  const [ox] = layout.origin;
  const [minX, maxX] = drawersRight ? [-DRAWERS_X.max, -DRAWERS_X.min] : [DRAWERS_X.min, DRAWERS_X.max];
  return [{ min: [ox + minX, 0, top.minZ], max: [ox + maxX, DRAWERS_TOP, top.maxZ] }];
}

/**
 * O painel ripado atrás da mesa, centrado no tampo principal, da largura
 * dele (de 0,9 a 1,8 m), com a borda de baixo a 0,80 m ou acima do topo do
 * que entra nas ripas (`obstacles`, as peças em pé, não as penduradas).
 * `null` se ele passaria do alto da parede.
 */
export function placeSlatPanel(desk: DeskModelId, obstacles: readonly SubjectBox[]): SlatPanelPlacement | null {
  const top = mainTopRect(DESK_LAYOUTS[desk]);
  const width = toNanometer(Math.min(SLAT_PANEL_WIDTH.max, Math.max(SLAT_PANEL_WIDTH.min, top.maxX - top.minX)));
  const centerX = toNanometer((top.minX + top.maxX) / 2);
  const front = ROOM.backWallZ + SLAT_PANEL_SIZE.depth;
  const highest = Math.max(
    Number.NEGATIVE_INFINITY,
    ...obstacles
      .filter(
        (box) =>
          box.min[2] < front - EPSILON &&
          box.min[0] < centerX + width / 2 - EPSILON &&
          box.max[0] > centerX - width / 2 + EPSILON &&
          box.max[1] > SLAT_PANEL_BOTTOM + EPSILON,
      )
      .map((box) => box.max[1]),
  );
  const bottom = toNanometer(Math.max(SLAT_PANEL_BOTTOM, highest + SLAT_PANEL_CLEARANCE));
  const height = SLAT_PANEL_SIZE.height;
  if (bottom + height > SLAT_PANEL_MAX_TOP + EPSILON) return null;
  return { position: [centerX, toNanometer(bottom + height / 2), ROOM.backWallZ], width, height };
}

/** O que a cena desenha do quarto vestido: pedido e com lugar. */
export type RoomDecorShown = Readonly<Record<RoomDecorPiece, boolean>>;

export function roomDecorShownOf(scene: Scene, layout: RoomDecorLayout): RoomDecorShown {
  const asked = scene.decoracao;
  return {
    tapete: asked?.tapete !== undefined,
    banquinho: asked?.banquinho !== undefined && layout.stool !== null,
    painel_ripado: asked?.painel_ripado !== undefined && layout.slatPanel !== null,
  };
}

/** As peças do quarto vestido (para o cache), quando a cena as pede. */
export function roomDecorProductIds(scene: Scene): string[] {
  const asked = scene.decoracao;
  if (!asked) return [];
  return ROOM_DECOR_PIECES.filter((piece) => asked[piece] !== undefined).map((piece) => ROOM_DECOR_PRODUCT_IDS[piece]);
}

export interface RoomDecorAssembly {
  /** Onde cada peça cabe (ou não), pedida ou não na cena. */
  layout: RoomDecorLayout;
  rug: AssembledWallPiece | null;
  stool: AssembledWallPiece | null;
  slatPanel: AssembledWallPiece | null;
}

/** O quarto vestido da cena: só o que ela pede, cabe e tem a peça no cache. */
export function assembleRoomDecor(
  scene: Scene,
  layout: RoomDecorLayout,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): RoomDecorAssembly {
  const piece = (name: RoomDecorPiece, position: Vec3, escala?: { x?: number; y?: number; z?: number }) => {
    const request = scene.decoracao?.[name];
    const product = request && productOf(lookup, ROOM_DECOR_PRODUCT_IDS[name], CATEGORY_OF[name]);
    if (!request || !product) return null;
    const params = withColor(product.params_3d, request.cor);
    const body = resolveBody(CATEGORY_OF[name], product.modelo_3d_id, escala ? { ...params, escala } : params, manifest);
    return { key: `decoracao-${name.replace("_", "-")}`, position, body } satisfies AssembledWallPiece;
  };
  const { rug, stool, slatPanel } = layout;
  const rugScaled = rug.scale.x !== 1 || rug.scale.z !== 1;
  const panel = slatPanel
    ? piece("painel_ripado", slatPanel.position, {
        x: toNanometer(slatPanel.width / SLAT_PANEL_SIZE.width),
        y: toNanometer(slatPanel.height / SLAT_PANEL_SIZE.height),
      })
    : null;
  return {
    layout,
    rug: piece("tapete", rug.position, rugScaled ? rug.scale : undefined),
    stool: stool ? piece("banquinho", stool) : null,
    slatPanel: panel && { ...panel, body: againstWall(panel.body) },
  };
}

/** O painel cresce da parede para a frente (+Z): a caixa genérica, centrada na origem, vem para a frente dela. */
function againstWall(body: ItemBody): ItemBody {
  return body.kind === "box" ? wallBox(body) : { ...body, fallback: wallBox(body.fallback) };
}

function wallBox(box: BoxBody): BoxBody {
  return { ...box, center: [box.center[0], 0, box.size[2] / 2] };
}

/** O que fica na parede de fundo e pode ir para as ripas do painel. */
export interface WallMounts {
  items: readonly AssembledItem[];
  /** As peças sobre a prateleira e penduradas nela: vão junto com ela. */
  shelfItemKeys: ReadonlySet<string>;
  wallShelf: WallShelfAssembly;
  ledStrips: LedStripAssembly;
}

/**
 * Com o painel ripado na parede, o que está pendurado na parede de fundo
 * sobre ele (pôsteres, apanhador, prateleira com o que vai nela e a fita da
 * borda, painel hexagonal e os brilhos da parede) passa a ficar montado nas
 * ripas, `SLAT_PANEL_SIZE.depth` à frente, sem atravessá-las. A prateleira
 * e o painel hexagonal sob ela andam juntos: basta um estar sobre as ripas
 * para os dois virem à frente, sem degrau entre eles. O resto fica igual;
 * sem o painel ripado, nada muda.
 */
export function mountOnSlatPanel(panel: SlatPanelPlacement | null, mounts: WallMounts): WallMounts {
  if (panel === null) return mounts;
  const covers = (box: SubjectBox) => box.min[2] <= ROOM.backWallZ + ON_WALL && overlapsPanel(panel, box);
  const { wallShelf, ledStrips, shelfItemKeys } = mounts;
  const shelfMoves = [wallShelf.shelf, wallShelf.panel].some((piece) => piece !== null && covers(pieceBox(piece)));
  const moves = (item: AssembledItem) =>
    (shelfMoves && shelfItemKeys.has(item.key)) || (item.slot === "extra" && covers(itemBox(item)));
  const decal = (glow: GlowDecal): GlowDecal => (decalOnPanel(panel, glow) ? { ...glow, position: forward(glow.position) } : glow);
  const strip = (item: AssembledStrip): AssembledStrip =>
    shelfMoves && item.place === "prateleira" ? { ...item, position: forward(item.position) } : item;
  const shelfPiece = (piece: AssembledWallPiece | null) =>
    shelfMoves && piece ? { ...piece, position: forward(piece.position) } : piece;
  return {
    items: mounts.items.map((item) => (moves(item) ? { ...item, position: forward(item.position) } : item)),
    shelfItemKeys,
    wallShelf: {
      ...wallShelf,
      shelf: shelfPiece(wallShelf.shelf),
      panel: shelfPiece(wallShelf.panel),
      glow: wallShelf.glow.map(decal),
    },
    ledStrips: { items: ledStrips.items.map(strip), glow: ledStrips.glow.map(decal) },
  };
}

function forward([x, y, z]: Vec3): Vec3 {
  return [x, y, toNanometer(z + SLAT_PANEL_SIZE.depth)];
}

/**
 * A caixa de uma peça posta sozinha (sem giro) no mundo. Vale a caixa
 * genérica dela, que já tem as medidas do modelo e a origem dele (encostada
 * na parede, na prateleira e nos painéis); a do modelo comum supõe a origem
 * no centro da base.
 */
export function pieceBox({ position, body }: AssembledWallPiece): SubjectBox {
  return placedBox({ position, rotationY: 0, mirrorX: false }, localBoxOf(body.kind === "box" ? body : body.fallback));
}

/** O retângulo do painel visto de frente cruza o da caixa (x e y). */
function overlapsPanel({ position: [x, y], width, height }: SlatPanelPlacement, box: SubjectBox): boolean {
  return (
    box.min[0] < x + width / 2 - EPSILON &&
    box.max[0] > x - width / 2 + EPSILON &&
    box.min[1] < y + height / 2 - EPSILON &&
    box.max[1] > y - height / 2 + EPSILON
  );
}

/** Um decalque plano, na parede de fundo, sobre o painel. */
function decalOnPanel(panel: SlatPanelPlacement, { position: [x, y, z], rotation, size: [width, height] }: GlowDecal): boolean {
  const flat = rotation.every((angle) => Math.abs(angle) < EPSILON);
  if (!flat || Math.abs(z - ROOM.backWallZ) >= ON_BACK_WALL) return false;
  return overlapsPanel(panel, { min: [x - width / 2, y - height / 2, z], max: [x + width / 2, y + height / 2, z] });
}
