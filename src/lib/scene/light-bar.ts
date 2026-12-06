import { ACCESSORY_BOXES, centerAndSize } from "@/lib/models/accessory-models";
import { SCALE_MIN } from "@/lib/models/contract";
import type { ModelManifest } from "@/lib/models/manifest";
import { isMonitorModelId, MONITOR_MODELS } from "@/lib/models/monitor-models";
import { DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import { monitorTopAnchor } from "./accessory-spots";
import type { Vec3 } from "./anchors";
import {
  MONITOR_PANEL,
  placed,
  productOf,
  resolveBody,
  sizeOf,
  type AssembledItem,
  type ItemBody,
  type ProductLookup,
} from "./assembly-body";
import { DESK_LAYOUTS, DESK_TOP_Y, mainTopRect, toNanometer, type DeskModelId } from "./desks";
import type { GlowDecal } from "./led-strips";
import { monitorItems } from "./monitors";
import { LIGHT_BAR_FOLLOWS_ROOM, type Scene } from "./schema";

/**
 * A barra de luz no topo do monitor 1 (`barra_luz`), por funções puras: a
 * peça no ponto de apoio do monitor (o mesmo da webcam, que vai para o lado
 * ou some), a escala dela na borda de cima, a cor e a luz que ela joga no
 * tampo (o spot e a poça de luz). As medidas seguem o STYLE_KIT ("Barra de
 * luz do monitor").
 */

/** A peça do catálogo (`data/catalog/manual.json`) que a montagem usa, pelo id fixo. */
export const LIGHT_BAR_PRODUCT_ID = "barra-de-luz-para-monitor";
/** A chave da barra entre as peças desenhadas: estável, fora das dos monitores (`monitor-<i>`). */
export const LIGHT_BAR_KEY = "monitor:barra_luz";
/** A luz da barra sem cor escolhida: a branca quente da emissão do GLB (STYLE_KIT). */
export const DEFAULT_LIGHT_BAR_COLOR = "#fff1d6";

/** Comprimento da barra sem escala (o `monitor_light_bar`). */
const LIGHT_BAR_LENGTH = 0.45;
/** Folga da barra até as pontas da borda de cima: 1 cm de cada lado. */
const LIGHT_BAR_EDGE_MARGIN = 0.02;
/** Centro da face de luz, relativo à origem da barra (o ponto de apoio). */
const LIGHT_BAR_FACE: Readonly<{ y: number; z: number }> = { y: 0.0125, z: 0.0164 };
/** A face de luz olha para baixo, inclinada 35° da vertical para a frente. */
export const LIGHT_BAR_FACE_TILT = (35 * Math.PI) / 180;

/** Meia largura da webcam (`ACCESSORY_BOXES.webcam`). */
const WEBCAM_HALF_WIDTH = centerAndSize(ACCESSORY_BOXES.webcam).size[0] / 2;
/** Folga entre a ponta da barra e a webcam ao lado dela. */
const WEBCAM_BAR_GAP = 0.005;
/**
 * Com a barra, a webcam só cabe ao lado dela em monitores com pelo menos esta
 * meia largura na borda de cima (os ultrawide e o superwide, STYLE_KIT).
 */
const WEBCAM_BESIDE_BAR_MIN_HALF_WIDTH = 0.32;

/**
 * A poça de luz no tampo: largura além da barra e fundo. Fica 3,5 mm acima
 * do tampo: sobre o desk mat (3 mm) e abaixo da câmera da sombra de contato
 * da mesa (4 mm), que não a vê.
 */
const POOL = { extraWidth: 0.3, depth: 0.45, lift: 0.0035, weight: 1 } as const;
/** A poça menor que isso, cortada pela borda do tampo, não vale o plano. */
const POOL_MIN_SIDE = 0.05;
const QUARTER_TURN = Math.PI / 2;
const EPSILON = 1e-9;

/** A cena pede a barra e tem um monitor para ela (o 1º). */
export function lightBarAsked(scene: Scene): boolean {
  return scene.barra_luz !== undefined && monitorItems(scene).length > 0;
}

/**
 * A cor da luz da barra: a escolhida; com `ambiente`, a da luz do quarto,
 * senão o roxo padrão dela (como as fitas); sem escolha, a branca quente.
 * `null` sem barra na cena (ou sem monitor para ela).
 */
export function lightBarColor(scene: Scene): string | null {
  if (!lightBarAsked(scene)) return null;
  const cor = scene.barra_luz?.cor;
  if (cor === undefined) return DEFAULT_LIGHT_BAR_COLOR;
  return cor === LIGHT_BAR_FOLLOWS_ROOM ? (scene.ambiente?.cor ?? DEFAULT_ROOM_LIGHT_COLOR) : cor;
}

/** A peça da barra (para o cache, a lista e o card), quando ela aparece. */
export function lightBarProductIds(scene: Scene): string[] {
  return lightBarAsked(scene) ? [LIGHT_BAR_PRODUCT_ID] : [];
}

/**
 * Largura da borda de cima do monitor desenhado: a do painel em paisagem e a
 * altura dele em retrato (a lateral fica em cima). Na caixa genérica, a
 * largura dela (a de pé já tem a medida do retrato).
 */
export function monitorTopEdgeWidth(body: ItemBody): number {
  if (body.kind === "box" || !isMonitorModelId(body.model.id)) return sizeOf(body)[0];
  const [scaleX, scaleY] = body.scale;
  return body.portrait ? MONITOR_PANEL.height * scaleY : MONITOR_MODELS[body.model.id].width * scaleX;
}

/**
 * Escala x da barra numa borda de cima: inteira (0,45 m) com 1 cm de folga
 * de cada lado; mais curta numa borda estreita (o retrato). Nunca alonga.
 */
export function lightBarScaleX(edgeWidth: number): number {
  const scale = (edgeWidth - LIGHT_BAR_EDGE_MARGIN) / LIGHT_BAR_LENGTH;
  return toNanometer(Math.min(1, Math.max(SCALE_MIN, scale)));
}

/**
 * Onde a webcam fica, ao longo da borda de cima do monitor 1, com a barra
 * no topo dele: logo à direita da barra, se a borda tem meia largura para
 * isso (`WEBCAM_BESIDE_BAR_MIN_HALF_WIDTH`); senão `null` (ela não aparece).
 */
export function webcamShiftBesideBar(monitor: AssembledItem): number | null {
  const edge = monitorTopEdgeWidth(monitor.body);
  if (edge / 2 < WEBCAM_BESIDE_BAR_MIN_HALF_WIDTH - EPSILON) return null;
  return toNanometer((LIGHT_BAR_LENGTH * lightBarScaleX(edge)) / 2 + WEBCAM_BAR_GAP + WEBCAM_HALF_WIDTH);
}

/**
 * A barra no ponto de apoio do monitor 1 (`monitorTopAnchor`), com o giro
 * dele, na escala da borda de cima. `null` sem barra pedida, sem o monitor
 * ou sem a peça no cache.
 */
export function placeLightBar(
  scene: Scene,
  monitor: AssembledItem | undefined,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledItem | null {
  if (scene.barra_luz === undefined || !monitor) return null;
  const product = productOf(lookup, LIGHT_BAR_PRODUCT_ID, "monitor_light_bar");
  if (!product) return null;
  const escala = { x: lightBarScaleX(monitorTopEdgeWidth(monitor.body)) };
  const body = resolveBody("monitor_light_bar", product.modelo_3d_id, { ...product.params_3d, escala }, manifest);
  return placed(LIGHT_BAR_KEY, "monitor", monitorTopAnchor(monitor), body);
}

/** A luz que a barra joga no tampo. */
export interface LightBarGlow {
  /** Centro da face de luz, no mundo: de onde sai o spot. */
  source: Vec3;
  /** Onde o eixo da face (35° da vertical, para a frente) chega ao tampo: para onde o spot aponta. */
  target: Vec3;
  /** A poça de luz no tampo, à frente do monitor (vazia se a borda do tampo a corta toda). */
  pool: readonly GlowDecal[];
}

/**
 * O spot e a poça de luz da barra desenhada (`bar`), na mesa `desk`: o eixo
 * da face chega ao tampo a tan(35°) × a altura dela à frente (STYLE_KIT,
 * ~0,34 m num 27" com pé). A poça fica centrada ali, cortada pelas bordas do
 * tampo principal (não passa da borda da frente).
 */
export function lightBarGlow(bar: AssembledItem, desk: DeskModelId): LightBarGlow {
  const cos = Math.cos(bar.rotationY);
  const sin = Math.sin(bar.rotationY);
  const [x, y, z] = bar.position;
  const source: Vec3 = [
    toNanometer(x + LIGHT_BAR_FACE.z * sin),
    toNanometer(y + LIGHT_BAR_FACE.y),
    toNanometer(z + LIGHT_BAR_FACE.z * cos),
  ];
  const reach = Math.max(0, source[1] - DESK_TOP_Y) * Math.tan(LIGHT_BAR_FACE_TILT);
  const target: Vec3 = [toNanometer(source[0] + reach * sin), DESK_TOP_Y, toNanometer(source[2] + reach * cos)];
  return { source, target, pool: poolOn(target, sizeOf(bar.body)[0] + POOL.extraWidth, bar.rotationY, desk) };
}

/** O plano da poça centrado em `center`, cortado pelo tampo principal. */
function poolOn(center: Vec3, width: number, rotationY: number, desk: DeskModelId): GlowDecal[] {
  const top = mainTopRect(DESK_LAYOUTS[desk]);
  const minX = Math.max(top.minX, center[0] - width / 2);
  const maxX = Math.min(top.maxX, center[0] + width / 2);
  const minZ = Math.max(top.minZ, center[2] - POOL.depth / 2);
  const maxZ = Math.min(top.maxZ, center[2] + POOL.depth / 2);
  if (maxX - minX < POOL_MIN_SIDE || maxZ - minZ < POOL_MIN_SIDE) return [];
  return [
    {
      name: "brilho_barra_de_luz",
      position: [toNanometer((minX + maxX) / 2), toNanometer(DESK_TOP_Y + POOL.lift), toNanometer((minZ + maxZ) / 2)],
      rotation: [-QUARTER_TURN, 0, rotationY],
      size: [toNanometer(maxX - minX), toNanometer(maxZ - minZ)],
      weight: POOL.weight,
    },
  ];
}
