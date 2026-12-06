import type { PublicProduct } from "@/lib/catalog/api";
import type { ModelManifest } from "@/lib/models/manifest";
import {
  MONITOR_ARM,
  MONITOR_VESA,
  type MonitorArmKind,
} from "@/lib/models/monitor-arm-models";
import {
  BASE_MONITOR_MODEL,
  isMonitorModelId,
  MONITOR_MODELS,
  monitorModelOf,
} from "@/lib/models/monitor-models";
import { DESK_ANCHORS, ROOM, type DeskAnchors, type SlotAnchor, type Vec3 } from "./anchors";
import {
  inPortrait,
  MONITOR_PANEL,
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
import { resolveDeskModel, toNanometer, type TopRect } from "./desks";
import {
  armBox,
  armJointPoses,
  MONITOR_ARM_PRODUCT_IDS,
  solveArms,
  type ArmSegment,
  type ArmTarget,
} from "./monitor-arm";
import { allowsPortrait, monitorItems, type ShownMonitor } from "./monitors";
import type { Scene } from "./schema";
import type { MonitorWallpaper } from "./slots";
import { screenAspectOf } from "./wallpaper";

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

/** Chave do braço do monitor na cena montada (slot do monitor). */
export const MONITOR_ARM_KEY = "monitor-arm";

/**
 * Passo e limite do avanço dos monitores no braço: quando o braço não
 * alcança o monitor no lugar de sempre sem o cotovelo bater na parede ou na
 * traseira dele, os monitores no braço vêm para a frente o mínimo, de 5 em
 * 5 mm, até 25 cm.
 */
const ARM_SHIFT_STEP = 0.005;
const ARM_MAX_SHIFT_STEPS = 50;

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
  /** O braço desenhado (`MONITOR_ARM_KEY`), ou `null` com os monitores no pé. */
  arm: AssembledItem | null;
  /**
   * O braço que os monitores desenhados pedem (`suporte: "braco"`) e que
   * alcança a placa de cada um, mesmo antes de a peça do braço carregar;
   * `null` sem monitor no braço ou se o braço não alcança.
   */
  armKind: MonitorArmKind | null;
  /** Chaves dos monitores presos no braço desenhado: não se apoiam no tampo. */
  onArm: readonly string[];
  /**
   * Contorno, no plano do tampo, do braço desenhado na pose (grampo, poste,
   * cotovelos e cabeças, `armBox`), com ou sem o modelo; `null` sem braço.
   * O gabinete na mesa não o cobre.
   */
  armArea: TopRect | null;
}

/** O encaixe do monitor e o tampo principal da mesa (com a altura dele, onde o braço se prende). */
export type MonitorAnchors = Pick<DeskAnchors, "monitor" | "top" | "topY">;

interface MonitorBody {
  key: string;
  body: ItemBody;
  /** Largura ocupada no tampo: a da tela em paisagem, a altura do painel em retrato. */
  width: number;
  /** Metade da largura da base do pé. */
  standHalf: number;
  /** O 49" 32:9 (`monitor_superwide_curved`): dois deles nunca dividem a mesa. */
  superwide: boolean;
  /** Pede o braço (`suporte: "braco"`). */
  armed: boolean;
  /** Ponto VESA relativo à origem do monitor, na escala e na orientação desenhadas. */
  vesa: Vec3;
  /** O mesmo monitor sem o pé (`part_stand` escondido pelo `params_3d.partes`), para o braço. */
  standless: () => ItemBody;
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
    const portrait = item.orientacao === "retrato" && allowsPortrait(product);
    const landscape = resolveBody("monitor", product.modelo_3d_id, product.params_3d, manifest);
    const body = withWallpaper(portrait ? inPortrait(landscape) : landscape, item.papel_de_parede);
    const [boxWidth, boxHeight] = monitorBoxSize(product.modelo_3d_id);
    const scaleX = sizeOf(landscape)[0] / boxWidth;
    const scaleY = sizeOf(landscape)[1] / boxHeight;
    return [
      {
        key: `monitor-${index}`,
        body,
        width: sizeOf(body)[0],
        standHalf: (monitorStandWidth(product.modelo_3d_id) * scaleX) / 2,
        superwide: product.modelo_3d_id === "monitor_superwide_curved",
        armed: item.suporte === "braco",
        vesa: vesaPoint(product.modelo_3d_id, scaleX, scaleY, portrait),
        standless: () => withWallpaper(standlessBody(product, portrait, manifest), item.papel_de_parede),
      },
    ];
  });
  if (bodies.length === 0) {
    return { items: [], anchor: anchors.monitor, fits: true, arm: null, armKind: null, onArm: [], armArea: null };
  }
  const all = pairAllowed(bodies) ? placeSet(bodies, anchors) : null;
  if (all) {
    return withArm({ ...all, fits: true }, bodies, anchors, lookup, manifest);
  }
  const main = bodies.slice(0, 1);
  const placedMain = placeSet(main, anchors) ?? placeAt(main, preferredCenter(main, anchors), anchors);
  return withArm({ ...placedMain, fits: false }, main, anchors, lookup, manifest);
}

/**
 * O braço que a cena monta (o simples ou o duplo), pela mesma conta da
 * montagem; `null` com os monitores no pé. A lista de peças e o card contam
 * a partir daqui.
 */
export function monitorArmOf(scene: Scene, lookup: ProductLookup): MonitorArmKind | null {
  const anchors: MonitorAnchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  return assembleMonitors(scene, lookup, null, anchors).armKind;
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

/** Os monitores no lugar, antes do braço. */
type PlacedMonitors = Pick<AssembledMonitors, "items" | "anchor">;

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
): PlacedMonitors | null {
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
): PlacedMonitors {
  const [socketX, y, z] = socket.position;
  const anchor: SlotAnchor = x === socketX ? socket : { ...socket, position: [x, y, z] };
  const items = withOffsets(bodies).map(({ entry: { key, body }, offset }) =>
    placed(key, "monitor", { ...socket, position: [x + offset, y, z] }, body),
  );
  return { items, anchor };
}

/**
 * Ponto VESA do monitor (tabela do STYLE_KIT), relativo à origem dele: a
 * altura escala com o y do catálogo e a profundidade não escala. Em retrato,
 * o centro do painel girado, como `applyPanelPose` o põe: a borda de baixo
 * na folga de sempre e a largura do painel na vertical. Sem modelo da
 * família, o do `monitor_27_flat`.
 */
function vesaPoint(modelId: string | null, scaleX: number, scaleY: number, portrait: boolean): Vec3 {
  const id = isMonitorModelId(modelId) ? modelId : BASE_MONITOR_MODEL;
  const { y, z } = MONITOR_VESA[id];
  if (!portrait) {
    return [0, y * scaleY, z];
  }
  return [0, MONITOR_PANEL.lift * scaleY + (MONITOR_MODELS[id].width * scaleX) / 2, z];
}

/**
 * O papel de parede escolhido na tela do modelo, na proporção da família
 * dele. Sem papel, ou na caixa genérica, o corpo fica como está (sem o campo).
 */
function withWallpaper(body: ItemBody, theme: MonitorWallpaper | undefined): ItemBody {
  if (theme === undefined || body.kind === "box") {
    return body;
  }
  return { ...body, wallpaper: { theme, aspect: screenAspectOf(body.model.id) } };
}

/** O monitor no braço: o mesmo corpo, com o `part_stand` escondido pelo `params_3d.partes`. */
function standlessBody(
  product: PublicProduct,
  portrait: boolean,
  manifest: ModelManifest | null,
): ItemBody {
  const params = {
    ...product.params_3d,
    partes: { ...product.params_3d.partes, part_stand: false },
  };
  const landscape = resolveBody("monitor", product.modelo_3d_id, params, manifest);
  return portrait ? inPortrait(landscape) : landscape;
}

/** Onde o braço se prende e como fica, antes de saber se a peça dele carregou. */
interface ArmMount {
  kind: MonitorArmKind;
  /** Origem do braço: eixo do poste, no topo do tampo, `edgeOffset` à frente da borda de trás. */
  origin: Vec3;
  /** Quanto os monitores no braço vêm para a frente. */
  shift: number;
  segments: ArmSegment[];
}

/**
 * Os monitores no braço, se pedido e se o braço alcança: o simples com o
 * poste atrás do centro do monitor; o duplo com o poste no meio do vão entre
 * os dois. Cada monitor fica no mesmo x e na mesma altura de antes, com a
 * placa VESA do braço no ponto VESA dele; se o cotovelo bateria na parede
 * ou na traseira dos monitores, os monitores no braço avançam o mínimo.
 * Sem pose possível (um par largo demais para o alcance), ficam no pé.
 */
function withArm(
  set: Omit<AssembledMonitors, "arm" | "armKind" | "onArm" | "armArea">,
  bodies: readonly MonitorBody[],
  anchors: MonitorAnchors,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): AssembledMonitors {
  const onStand: AssembledMonitors = { ...set, arm: null, armKind: null, onArm: [], armArea: null };
  const mount = planArmMount(set.items, bodies, anchors);
  if (!mount) {
    return onStand;
  }
  const product = productOf(lookup, MONITOR_ARM_PRODUCT_IDS[mount.kind], "monitor_arm");
  if (!product) {
    return { ...onStand, armKind: mount.kind };
  }
  const onArm: string[] = [];
  const items = set.items.map((item, index) => {
    const entry = bodies[index];
    if (!entry?.armed) {
      return item;
    }
    onArm.push(item.key);
    const [x, y, z] = item.position;
    return { ...item, position: [x, y, toNanometer(z + mount.shift)] as Vec3, body: entry.standless() };
  });
  const [mainX, mainY, mainZ] = set.anchor.position;
  const anchor: SlotAnchor =
    bodies[0]?.armed && mount.shift > 0
      ? { ...set.anchor, position: [mainX, mainY, toNanometer(mainZ + mount.shift)] }
      : set.anchor;
  return {
    ...set,
    items,
    anchor,
    arm: armItem(product, mount, anchors, manifest),
    armKind: mount.kind,
    onArm,
    armArea: armAreaOf(mount),
  };
}

/** A caixa do braço na pose (`armBox`, relativa à origem dele) no plano do tampo. */
function armAreaOf({ origin: [x, , z], segments }: ArmMount): TopRect {
  const { center, size } = armBox(segments);
  return {
    minX: x + center[0] - size[0] / 2,
    maxX: x + center[0] + size[0] / 2,
    minZ: z + center[2] - size[2] / 2,
    maxZ: z + center[2] + size[2] / 2,
  };
}

function planArmMount(
  items: readonly AssembledItem[],
  bodies: readonly MonitorBody[],
  { top, topY }: MonitorAnchors,
): ArmMount | null {
  const drawn = items.flatMap((item, index) => {
    const body = bodies[index];
    return body ? [{ item, body, index }] : [];
  });
  const armed = drawn.filter((entry) => entry.body.armed);
  const [left, right] = drawn;
  if (armed.length === 0 || !left) {
    return null;
  }
  const kind: MonitorArmKind = armed.length > 1 ? "double" : "single";
  const poleX =
    kind === "double" && right
      ? (left.item.position[0] + left.body.width / 2 + right.item.position[0] - right.body.width / 2) / 2
      : (armed[0]?.item.position[0] ?? 0);
  const origin: Vec3 = [poleX, topY, toNanometer(top.minZ + MONITOR_ARM.edgeOffset)];
  for (let step = 0; step <= ARM_MAX_SHIFT_STEPS; step += 1) {
    const shift = step * ARM_SHIFT_STEP;
    const relative = (entry: (typeof drawn)[number]): Vec3 => {
      const [x, y, z] = entry.item.position;
      const [vx, vy, vz] = entry.body.vesa;
      const forward = entry.body.armed ? shift : 0;
      return [x + vx - origin[0], y + vy - origin[1], z + forward + vz - origin[2]];
    };
    const targets: ArmTarget[] = armed.map((entry) => ({
      vesa: relative(entry),
      side: entry.index === 0 ? -1 : 1,
    }));
    // Traseira dos monitores = o ponto VESA (o ponto mais de trás da carcaça, no centro).
    const backZ = Math.min(...drawn.map((entry) => relative(entry)[2]));
    const segments = solveArms(targets, backZ);
    if (segments) {
      return { kind, origin, shift, segments };
    }
  }
  return null;
}

/** O braço na cena: o modelo posado ou, sem ele, a caixa do poste na cor da categoria. */
function armItem(
  product: PublicProduct,
  { origin, segments }: ArmMount,
  anchors: MonitorAnchors,
  manifest: ModelManifest | null,
): AssembledItem {
  const body = resolveBody("monitor_arm", product.modelo_3d_id, product.params_3d, manifest);
  const posed: ItemBody =
    body.kind === "model"
      ? { ...body, pose: { joints: armJointPoses(segments), box: armBox(segments) } }
      : body;
  return placed(MONITOR_ARM_KEY, "monitor", { ...anchors.monitor, position: origin, rotationY: 0 }, posed);
}
