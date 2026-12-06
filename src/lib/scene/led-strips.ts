import { DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import { SCALE_MAX, SCALE_MIN } from "@/lib/models/contract";
import type { ModelManifest } from "@/lib/models/manifest";
import { MONITOR_VESA } from "@/lib/models/monitor-arm-models";
import {
  BASE_MONITOR_MODEL,
  isMonitorModelId,
  MONITOR_MODELS,
  type MonitorModelId,
} from "@/lib/models/monitor-models";
import { ROOM, type Vec3 } from "./anchors";
import {
  MONITOR_PANEL,
  productOf,
  resolveBody,
  type AssembledItem,
  type BoxBody,
  type ItemBody,
  type ProductLookup,
} from "./assembly-body";
import {
  DESK_LAYOUTS,
  DESK_TOP_Y,
  DRAWERS_DESK,
  drawersOnRight,
  mainTopRect,
  toNanometer,
  type DeskModelId,
} from "./desks";
import { monitorItems } from "./monitors";
import type { Scene } from "./schema";
import { WALL_SHELF_SIZE, WALL_SHELF_SOCKETS, type ShelfPlacement } from "./wall-shelf";

/**
 * Fitas de LED da cena (`fitas`), por funções puras: onde cada fita fica
 * (sob o tampo, atrás de cada monitor desenhado e sob a borda da frente da
 * prateleira), o modelo `led_strip`
 * esticado no comprimento dela e os decalques de brilho que ela acende no
 * chão e na parede. As medidas seguem o STYLE_KIT ("Rodada 3b: fita de LED
 * e barra de luz do monitor"). Nenhuma luz nova: o brilho é o `emissive_strip`
 * do modelo, o bloom e os decalques.
 */

/** A peça do catálogo (`data/catalog/manual.json`) que a montagem usa, pelo id fixo. */
export const LED_STRIP_PRODUCT_ID = "fita-de-led";

export const LED_STRIP_PLACES = ["mesa", "monitor", "prateleira"] as const;

/** Onde vai uma fita: sob o tampo principal, atrás dos monitores ou na borda da prateleira. */
export type LedStripPlace = (typeof LED_STRIP_PLACES)[number];

export function isLedStripPlace(value: unknown): value is LedStripPlace {
  return typeof value === "string" && (LED_STRIP_PLACES as readonly string[]).includes(value);
}

/** Alguma fita acesa (o campo pode existir com tudo desligado, vindo de fora). */
export function ledStripsOn(scene: Scene): boolean {
  return scene.fitas?.mesa === true || scene.fitas?.monitor === true || scene.fitas?.prateleira === true;
}

/**
 * A cor das fitas: a própria, senão a da luz do quarto, senão o roxo
 * padrão da luz do quarto. `null` sem fita acesa.
 */
export function ledStripColor(scene: Scene): string | null {
  if (!ledStripsOn(scene)) return null;
  return scene.fitas?.cor ?? scene.ambiente?.cor ?? DEFAULT_ROOM_LIGHT_COLOR;
}

/**
 * A fita atrás do monitor acesa numa cena sem monitor: ela fica guardada,
 * mas não aparece até um monitor voltar.
 */
export function monitorStripWithoutMonitor(scene: Scene): boolean {
  return scene.fitas?.monitor === true && monitorItems(scene).length === 0;
}

/**
 * A fita da prateleira acesa numa cena sem prateleira (vinda de fora): ela
 * fica guardada, mas não aparece.
 */
export function shelfStripWithoutShelf(scene: Scene): boolean {
  return scene.fitas?.prateleira === true && scene.prateleira === undefined;
}

/**
 * A peça da fita (para o cache, a lista e o card), quando alguma fita pode
 * ser desenhada: a da mesa, a de trás do monitor com monitor na cena ou a da
 * prateleira com prateleira na cena.
 */
export function ledStripProductIds(scene: Scene): string[] {
  const drawable =
    scene.fitas?.mesa === true ||
    (scene.fitas?.monitor === true && !monitorStripWithoutMonitor(scene)) ||
    (scene.fitas?.prateleira === true && !shelfStripWithoutShelf(scene));
  return drawable ? [LED_STRIP_PRODUCT_ID] : [];
}

/**
 * Quantas fitas a cena desenha: a da mesa, uma atrás de cada monitor que
 * aparece (`shownMonitors`: o que não coube na mesa não ganha fita) e a da
 * prateleira, quando ela aparece (`wallShelfShown(...).strip`).
 */
export function ledStripQuantity(scene: Scene, shownMonitorCount: number, shelfStripShown = false): number {
  return (
    (scene.fitas?.mesa === true ? 1 : 0) +
    (scene.fitas?.monitor === true ? shownMonitorCount : 0) +
    (shelfStripShown ? 1 : 0)
  );
}

/** Giro das fitas: ordem dos ângulos de Euler de `AssembledStrip.rotation` (Y, depois Z, depois X). */
export const LED_STRIP_ROTATION_ORDER = "YZX";

/** Uma fita a desenhar. */
export interface AssembledStrip {
  /** Estável entre montagens: serve de `key` no React. */
  key: string;
  place: LedStripPlace;
  /** Origem do modelo: o centro da face de fixação. */
  position: Vec3;
  /**
   * Giro em ângulos de Euler, na ordem `LED_STRIP_ROTATION_ORDER`: x deita a
   * fita na traseira do monitor (luz para a parede), z acompanha o painel em
   * retrato e y, o giro do monitor.
   */
  rotation: Vec3;
  /** Comprimento, em metros (a escala x do modelo). */
  length: number;
  /** O `led_strip` esticado, ou a caixa fina pendurada na face de fixação. */
  body: ItemBody;
}

/**
 * Plano de brilho aditivo, colado no chão ou na parede: o mesmo formato dos
 * decalques da luz do quarto (`RoomGlowDecal`).
 */
export interface GlowDecal {
  name: string;
  position: Vec3;
  /** Ângulos de Euler (ordem XYZ), em radianos; o plano nasce virado para +Z. */
  rotation: Vec3;
  size: readonly [width: number, height: number];
  /** Fração da força do brilho das fitas neste plano. */
  weight: number;
}

export interface LedStripAssembly {
  items: readonly AssembledStrip[];
  /** Os decalques que as fitas acendem (a qualidade Baixa não os desenha). */
  glow: readonly GlowDecal[];
}

export const NO_LED_STRIPS: LedStripAssembly = { items: [], glow: [] };

/** Espessura do tampo de todas as mesas do contrato (de 0,72 a 0,75). */
const DESK_TOP_THICKNESS = 0.03;
/**
 * Da borda de trás do tampo ao eixo da fita: logo à frente da travessa de
 * trás (de 0,03 a 0,05 da borda), com 4 mm de folga para a fita de 12 mm.
 */
export const DESK_STRIP_BACK_INSET = 0.06;
/** Da borda do lado ao fim da fita: as pernas vão de 0,03 a 0,075 da borda, mais 1 cm. */
const DESK_STRIP_SIDE_INSET = 0.085;
/** Lado direito do gaveteiro da `desk_120_drawers` (x, relativo à origem), mais 1 cm de folga. */
const DRAWERS_RIGHT_X = -0.155 + 0.01;

/** Da face de fixação até a carcaça: meio milímetro, sem briga de profundidade. */
const MONITOR_STRIP_GAP = 0.0005;
/** Altura da fita sobre o centro do painel, sem escala: acima do pescoço (0,04) e dentro da carcaça (0,119). */
const MONITOR_STRIP_ABOVE_CENTER = 0.08;
/** A carcaça tem 0,78 da largura do painel; a fita, 0,8 da carcaça. */
const CARCASS_SHARE = 0.78;
const MONITOR_STRIP_SHARE = 0.8;
/**
 * Raio da curva dos monitores curvos (STYLE_KIT, "Rodada 3c"), sem escala.
 * A fita é reta e encosta no meio da carcaça, o ponto mais de trás: nas
 * pontas a carcaça vem para a frente e a fita se afasta dela.
 */
const CURVE_RADIUS: Readonly<Partial<Record<MonitorModelId, number>>> = {
  monitor_27_curved: 1.5,
  monitor_ultrawide_curved: 1.8,
  monitor_superwide_curved: 1,
};
/** Quanto a ponta da fita pode ficar afastada da carcaça curva. */
const CURVE_MAX_GAP = 0.02;

/** Fita da prateleira: até 2 cm antes de cada ponta da tábua (STYLE_KIT). */
const SHELF_STRIP_END_INSET = 0.02;
/** O degradê sob a prateleira: centro abaixo da face de baixo, largura além da fita e altura. */
const SHELF_GLOW = { below: 0.12, extraWidth: 0.3, height: 0.4, weight: 0.6 } as const;

/** Afastamento dos decalques: o mesmo da luz do quarto (fora das sombras de contato). */
const WALL_GAP = 0.003;
const FLOOR_GAP = 0.001;
const BACK_Z = ROOM.backWallZ + WALL_GAP;
const QUARTER_TURN = Math.PI / 2;

/** O halo passa das bordas do painel: quanto a mais na largura e na altura. */
const HALO_MARGIN = { x: 0.5, y: 0.45 } as const;

/**
 * As fitas acesas e os decalques delas, a partir das peças já montadas (os
 * monitores no lugar final, no pé ou no braço) e da prateleira desenhada
 * (`shelf`; `null` sem ela). Sem a peça da fita no cache, nada aparece, como
 * as outras peças.
 */
export function assembleLedStrips(
  scene: Scene,
  desk: DeskModelId,
  items: readonly AssembledItem[],
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  shelf: ShelfPlacement | null = null,
): LedStripAssembly {
  const product = ledStripsOn(scene) ? productOf(lookup, LED_STRIP_PRODUCT_ID, "led_strip") : undefined;
  if (!product) {
    return NO_LED_STRIPS;
  }
  const body = (length: number): ItemBody =>
    hangingBody(resolveBody("led_strip", product.modelo_3d_id, { ...product.params_3d, escala: { x: length } }, manifest));
  const strips: AssembledStrip[] = [];
  const glow: GlowDecal[] = [];
  if (scene.fitas?.mesa === true) {
    const strip = deskStrip(desk, drawersOnRight(desk, scene.mesa.gaveteiro));
    strips.push({ ...strip, body: body(strip.length) });
    glow.push(...deskGlow(strip));
  }
  if (scene.fitas?.monitor === true) {
    for (const monitor of items.filter(isDrawnMonitor)) {
      const { strip, panel } = monitorStrip(monitor);
      strips.push({ ...strip, body: body(strip.length) });
      glow.push(monitorHalo(strip, panel));
    }
  }
  if (scene.fitas?.prateleira === true && shelf !== null) {
    const strip = shelfStrip(shelf);
    strips.push({ ...strip, body: body(strip.length) });
    glow.push(shelfGlow(strip));
  }
  return { items: strips, glow };
}

type StripPlacement = Omit<AssembledStrip, "body">;

/** Os monitores desenhados (`monitor-<i>`), sem o braço que os segura (`monitor-arm`). */
const DRAWN_MONITOR_KEY = /^monitor-\d+$/;

function isDrawnMonitor(item: AssembledItem): boolean {
  return item.slot === "monitor" && DRAWN_MONITOR_KEY.test(item.key);
}

/**
 * Sob o tampo principal, perto da borda de trás, entre as pernas (na
 * `desk_120_drawers`, ao lado do gaveteiro: à direita dele, ou à esquerda
 * com ele à direita, `drawersRight`), com a face de fixação na face de baixo
 * do tampo e a luz para o chão.
 */
export function deskStrip(desk: DeskModelId, drawersRight = false): StripPlacement {
  const layout = DESK_LAYOUTS[desk];
  const top = mainTopRect(layout);
  const drawers = desk === DRAWERS_DESK;
  const left = Math.max(
    top.minX + DESK_STRIP_SIDE_INSET,
    drawers && !drawersRight ? layout.origin[0] + DRAWERS_RIGHT_X : Number.NEGATIVE_INFINITY,
  );
  const right = Math.min(
    top.maxX - DESK_STRIP_SIDE_INSET,
    drawers && drawersRight ? layout.origin[0] - DRAWERS_RIGHT_X : Number.POSITIVE_INFINITY,
  );
  return {
    key: "fita-mesa",
    place: "mesa",
    position: [
      toNanometer((left + right) / 2),
      toNanometer(DESK_TOP_Y - DESK_TOP_THICKNESS),
      toNanometer(top.minZ + DESK_STRIP_BACK_INSET),
    ],
    rotation: [0, 0, 0],
    length: clampLength(right - left),
  };
}

/** O degradê no chão sob a mesa, mais forte perto da fita, e um mais suave no pé da parede. */
function deskGlow({ position: [x, , z], length }: StripPlacement): GlowDecal[] {
  return [
    {
      name: "brilho_fita_chao",
      position: [x, FLOOR_GAP, z + 0.12],
      rotation: [-QUARTER_TURN, 0, 0],
      size: [length + 0.6, 1.2],
      weight: 1,
    },
    {
      name: "brilho_fita_pe_da_parede",
      position: [x, 0.36, BACK_Z],
      rotation: [0, 0, 0],
      size: [length + 0.4, 0.8],
      weight: 0.6,
    },
  ];
}

/** O monitor como desenhado: modelo da família, escala e orientação. */
interface MonitorFrame {
  modelId: MonitorModelId;
  scaleX: number;
  scaleY: number;
  portrait: boolean;
}

/**
 * Lido do corpo montado. A caixa genérica (sem GLB) vale como o monitor-base
 * nas medidas dela; de pé (mais alta que larga), é a caixa do retrato.
 */
function monitorFrameOf(body: ItemBody): MonitorFrame {
  if (body.kind === "model") {
    const [scaleX, scaleY] = body.scale;
    const modelId = isMonitorModelId(body.model.id) ? body.model.id : BASE_MONITOR_MODEL;
    return { modelId, scaleX, scaleY, portrait: body.portrait };
  }
  const [width, height] = body.size;
  const base = MONITOR_MODELS[BASE_MONITOR_MODEL];
  if (height > width) {
    const scaleY = width / MONITOR_PANEL.height;
    return {
      modelId: BASE_MONITOR_MODEL,
      scaleX: (height - MONITOR_PANEL.lift * scaleY) / base.width,
      scaleY,
      portrait: true,
    };
  }
  return { modelId: BASE_MONITOR_MODEL, scaleX: width / base.width, scaleY: height / base.height, portrait: false };
}

/**
 * Na traseira da carcaça, acima do pescoço (e da placa do braço), deitada
 * com a luz para a parede. Em retrato gira com o painel: fica de pé, ao lado
 * do centro. O comprimento é 0,8 da carcaça; no curvo, até onde a ponta fica
 * a `CURVE_MAX_GAP` da carcaça. Devolve também o tamanho do painel no mundo
 * (largura e altura), para o halo.
 */
export function monitorStrip(monitor: AssembledItem): { strip: StripPlacement; panel: readonly [number, number] } {
  const { modelId, scaleX, scaleY, portrait } = monitorFrameOf(monitor.body);
  const panelWidth = MONITOR_MODELS[modelId].width * scaleX;
  const panelHeight = MONITOR_PANEL.height * scaleY;
  const vesa = MONITOR_VESA[modelId];
  const z = vesa.z - MONITOR_STRIP_GAP;
  const local: Vec3 = portrait
    ? [-MONITOR_STRIP_ABOVE_CENTER * scaleY, MONITOR_PANEL.lift * scaleY + panelWidth / 2, z]
    : [0, (vesa.y + MONITOR_STRIP_ABOVE_CENTER) * scaleY, z];
  const radius = CURVE_RADIUS[modelId];
  const curveLimit =
    radius === undefined
      ? Number.POSITIVE_INFINITY
      : 2 * Math.sqrt(2 * radius * CURVE_MAX_GAP - CURVE_MAX_GAP * CURVE_MAX_GAP) * scaleX;
  const angle = monitor.rotationY;
  const [lx, ly, lz] = local;
  const [ox, oy, oz] = monitor.position;
  return {
    strip: {
      key: `fita-${monitor.key}`,
      place: "monitor",
      position: [
        toNanometer(ox + lx * Math.cos(angle) + lz * Math.sin(angle)),
        toNanometer(oy + ly),
        toNanometer(oz - lx * Math.sin(angle) + lz * Math.cos(angle)),
      ],
      rotation: [QUARTER_TURN, angle, portrait ? QUARTER_TURN : 0],
      length: clampLength(Math.min(CARCASS_SHARE * MONITOR_STRIP_SHARE * panelWidth, curveLimit)),
    },
    panel: portrait ? [panelHeight, panelWidth] : [panelWidth, panelHeight],
  };
}

/** O halo na parede de fundo atrás do monitor, centrado na fita e maior que o painel. */
function monitorHalo({ key, position: [x, y] }: StripPlacement, [width, height]: readonly [number, number]): GlowDecal {
  return {
    name: `brilho_${key.replace(/-/g, "_")}`,
    position: [x, y, BACK_Z],
    rotation: [0, 0, 0],
    size: [width + HALO_MARGIN.x, height + HALO_MARGIN.y],
    weight: 1,
  };
}

/**
 * No `socket_strip` da prateleira, sem giro (como sob o tampo): colada na
 * face de baixo, perto da borda da frente, com a luz para o chão. Vai até 2
 * cm antes de cada ponta da tábua.
 */
export function shelfStrip(shelf: ShelfPlacement): StripPlacement {
  const [x, y, z] = shelf.position;
  const [sx, sy, sz] = WALL_SHELF_SOCKETS.socket_strip;
  const scale = shelf.width / WALL_SHELF_SIZE.width;
  return {
    key: "fita-prateleira",
    place: "prateleira",
    position: [toNanometer(x + sx * scale), toNanometer(y + sy), toNanometer(z + sz)],
    rotation: [0, 0, 0],
    length: clampLength(shelf.width - 2 * SHELF_STRIP_END_INSET),
  };
}

/** O degradê na parede logo abaixo da prateleira, mais forte perto da fita. */
function shelfGlow({ position: [x, y], length }: StripPlacement): GlowDecal {
  return {
    name: "brilho_fita_prateleira",
    position: [x, toNanometer(y - SHELF_GLOW.below), BACK_Z],
    rotation: [0, 0, 0],
    size: [length + SHELF_GLOW.extraWidth, SHELF_GLOW.height],
    weight: SHELF_GLOW.weight,
  };
}

function clampLength(length: number): number {
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, length));
}

/**
 * A fita pende da face de fixação (y de -0,006 a 0): a caixa genérica, que
 * nasce em pé sobre a origem, desce para o mesmo lugar do modelo.
 */
function hangingBody(body: ItemBody): ItemBody {
  return body.kind === "box" ? hangingBox(body) : { ...body, fallback: hangingBox(body.fallback) };
}

function hangingBox(box: BoxBody): BoxBody {
  return { ...box, center: [box.center[0], -box.size[1] / 2, box.center[2]] };
}
