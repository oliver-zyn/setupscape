import type { ModelManifest } from "@/lib/models/manifest";
import {
  MONITOR_ARM,
  MONITOR_ARM_MODEL_OF,
  MONITOR_VESA,
  type MonitorArmKind,
} from "@/lib/models/monitor-arm-models";
import {
  BASE_MONITOR_MODEL,
  isMonitorModelId,
  MONITOR_MODELS,
  monitorModelOf,
} from "@/lib/models/monitor-models";
import { fixedPiece, monitorPiece, type Piece } from "@/lib/pieces/resolve";
import { DESK_ANCHORS, ROOM, type DeskAnchors, type SlotAnchor, type Vec3 } from "./anchors";
import {
  boxSizeOf,
  inPortrait,
  localBoxOf,
  MONITOR_PANEL,
  monitorBoxSize,
  pieceBody,
  placed,
  sizeOf,
  type AssembledItem,
  type ItemBody,
} from "./assembly-body";
import { clampCenter } from "./assembly-peripherals";
import { resolveDeskModel, toNanometer, type TopRect } from "./desks";
import {
  armBox,
  armJointPoses,
  solveArms,
  type ArmSegment,
  type ArmTarget,
  type MonitorBack,
} from "./monitor-arm";
import { inPortraitOnScene, monitorItems, secondMonitorSide, type ShownMonitor } from "./monitors";
import type { Scene } from "./schema";
import type { MonitorWallpaper, SecondMonitorSide } from "./slots";
import { screenAspectOf } from "./wallpaper";

/** Folga entre dois monitores lado a lado: da borda do principal à quina de dentro do segundo. */
export const MONITOR_GAP = 0.02;

/**
 * Giro do segundo monitor em torno da quina da frente de dentro, com a borda de fora virada para a cadeira
 * (`-SECOND_MONITOR_TURN` à direita do principal). 20° ficou melhor que 15° e 25° nas prints.
 */
export const SECOND_MONITOR_TURN = (20 * Math.PI) / 180;

type Toward = -1 | 1;

function towardOf(side: SecondMonitorSide): Toward {
  return side === "esquerda" ? -1 : 1;
}

/** Largura da base do pé sem escala (sem modelo, a do `monitor_27_flat`): cresce com a escala x e não gira. */
export function monitorStandWidth(modelId: string | null | undefined): number {
  return (monitorModelOf(modelId) ?? MONITOR_MODELS[BASE_MONITOR_MODEL]).standWidth;
}

/** Plano da parede da direita (o quarto acaba ali, aberto para a câmera). */
const RIGHT_WALL_X = ROOM.leftWallX + ROOM.width;

/** Diferença que não conta como sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

export const MONITOR_ARM_KEY = "monitor-arm";

/** Avanço dos monitores no braço até o cotovelo não bater na parede nem nas traseiras: de 5 em 5 mm, até 25 cm. */
const ARM_SHIFT_STEP = 0.005;
const ARM_MAX_SHIFT_STEPS = 50;

export interface AssembledMonitors {
  items: AssembledItem[];
  /** Centro do conjunto desenhado, onde o marcador aponta; sem monitor, o `socket_monitor`. */
  anchor: SlotAnchor;
  /** Todos os monitores da cena entraram; falso, só o principal foi desenhado. */
  fits: boolean;
  arm: AssembledItem | null;
  /** O braço que os monitores desenhados pedem e que alcança a placa de cada um; `null` sem braço. */
  armKind: MonitorArmKind | null;
  /** Chaves dos monitores presos no braço desenhado: não se apoiam no tampo. */
  onArm: readonly string[];
  /** Contorno do braço na pose, no plano do tampo (`armBox`); `null` sem braço. O gabinete na mesa não o cobre. */
  armArea: TopRect | null;
}

export type MonitorAnchors = Pick<DeskAnchors, "monitor" | "top" | "topY" | "keyboard" | "mouse">;

interface MonitorBody {
  key: string;
  body: ItemBody;
  /** Largura ocupada no tampo: a da tela em paisagem, a altura do painel em retrato. */
  width: number;
  standHalf: number;
  /** Metade do fundo da base do pé (a profundidade não escala). */
  standDepthHalf: number;
  /** Frente do painel na borda (z, relativa à origem): a tela, mais a flecha no curvo. */
  front: number;
  /** Traseira da carcaça (z, relativa à origem): o ponto VESA. */
  back: number;
  /** O 49" 32:9 (`monitor_superwide_curved`): dois deles nunca dividem a mesa. */
  superwide: boolean;
  armed: boolean;
  /** Ponto VESA relativo à origem do monitor, na escala e na orientação desenhadas. */
  vesa: Vec3;
  standless: () => ItemBody;
}

/** Dois superwide passam de 2,3 m de tela: o par não cabe em nenhuma mesa, e só o principal aparece. */
function pairAllowed(bodies: readonly MonitorBody[]): boolean {
  return bodies.filter((entry) => entry.superwide).length < 2;
}

/**
 * O principal no `socket_monitor`, reto; o segundo do `lado` dele, girado para a cadeira. O conjunto anda o mínimo
 * para caber; o par que girado não cabe fica lado a lado e, se nem assim cabe, só o principal aparece.
 */
export function assembleMonitors(
  scene: Scene,
  manifest: ModelManifest | null,
  anchors: MonitorAnchors,
): AssembledMonitors {
  const bodies = monitorItems(scene).map((item, index): MonitorBody => {
    const piece = monitorPiece(item);
    const portrait = inPortraitOnScene(item);
    const landscape = pieceBody(piece, manifest);
    const body = withWallpaper(portrait ? inPortrait(landscape) : landscape, item.papel_de_parede);
    const [boxWidth, boxHeight] = monitorBoxSize(piece.modelId);
    const scaleX = sizeOf(landscape)[0] / boxWidth;
    const scaleY = sizeOf(landscape)[1] / boxHeight;
    const model = monitorModelOf(piece.modelId) ?? MONITOR_MODELS[BASE_MONITOR_MODEL];
    return {
      key: `monitor-${index}`,
      body,
      width: sizeOf(body)[0],
      standHalf: (monitorStandWidth(piece.modelId) * scaleX) / 2,
      standDepthHalf: model.baseDepth / 2,
      front: model.front,
      back: vesaPoint(piece.modelId, scaleX, scaleY, portrait)[2],
      superwide: piece.modelId === "monitor_superwide_curved",
      armed: item.suporte === "braco",
      vesa: vesaPoint(piece.modelId, scaleX, scaleY, portrait),
      standless: () => withWallpaper(standlessBody(piece, portrait, manifest), item.papel_de_parede),
    };
  });
  const [first] = bodies;
  if (!first) {
    return { items: [], anchor: anchors.monitor, fits: true, arm: null, armKind: null, onArm: [], armArea: null };
  }
  const toward = towardOf(secondMonitorSide(scene));
  // Com dois, primeiro o segundo girado; reto, se girado não cabe ou o braço pedido não o alcança.
  const turns = bodies.length > 1 ? [SECOND_MONITOR_TURN, 0] : [0];
  let onStands: AssembledMonitors | null = null;
  for (const turn of pairAllowed(bodies) ? turns : []) {
    const set = placeSet(bodies, anchors, turn, toward);
    if (!set) continue;
    const assembled = withArm({ ...set, fits: true }, bodies, anchors, manifest, toward);
    if (assembled.arm || !bodies.some((entry) => entry.armed)) {
      return assembled;
    }
    onStands ??= assembled;
  }
  if (onStands) {
    return onStands;
  }
  const main = [first];
  const placedMain =
    placeSet(main, anchors, 0, toward) ?? placeAt(setPoses(main, 0, toward), preferredCenter(first, anchors), anchors);
  return withArm({ ...placedMain, fits: false }, main, anchors, manifest, toward);
}

/** O braço que a cena monta, pela mesma conta da montagem; `null` com os monitores no pé. */
export function monitorArmOf(scene: Scene): MonitorArmKind | null {
  const anchors: MonitorAnchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  return assembleMonitors(scene, null, anchors).armKind;
}

/** Todos os monitores cabem na mesa, como `assembleScene` os desenha; sem o manifesto, pela caixa genérica. */
export function monitorsFit(scene: Scene, manifest: ModelManifest | null = null): boolean {
  const anchors: MonitorAnchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  return assembleMonitors(scene, manifest, anchors).fits;
}

/** Os monitores como a montagem os desenha: o segundo que não cabe ao lado do principal não aparece. */
export function shownMonitors(scene: Scene): ShownMonitor[] {
  const fits = monitorsFit(scene);
  return monitorItems(scene).map((item, index) => ({
    item,
    portrait: inPortraitOnScene(item),
    shown: fits || index === 0,
  }));
}

type PlacedMonitors = Pick<AssembledMonitors, "items" | "anchor">;

type TopPoint = readonly [x: number, z: number];

/** Cada monitor no conjunto: a origem em relação à do principal e o giro em Y. */
interface SetPose {
  entry: MonitorBody;
  offset: TopPoint;
  rotationY: number;
}

/** O ponto (x, z) girado em Y, como o three.js gira a peça (`rotationY`). */
function turned([x, z]: TopPoint, angle: number): TopPoint {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos + z * sin, -x * sin + z * cos];
}

/**
 * O principal na origem do conjunto, reto; o segundo do lado `toward`, a `MONITOR_GAP` da borda do principal e
 * girado `turn` em torno da quina de dentro, então as telas nunca se cruzam, nem no curvo.
 */
function setPoses(bodies: readonly MonitorBody[], turn: number, toward: Toward): SetPose[] {
  const [main, second] = bodies;
  if (!main) return [];
  const first: SetPose = { entry: main, offset: [0, 0], rotationY: 0 };
  if (!second) return [first];
  if (turn === 0) {
    return [first, { entry: second, offset: [toward * (main.width / 2 + MONITOR_GAP + second.width / 2), 0], rotationY: 0 }];
  }
  // A pose da direita (girado -turn); à esquerda, espelhada.
  const [x, z] = turned([second.width / 2, -second.front], -turn);
  return [
    first,
    { entry: second, offset: [toward * (main.width / 2 + MONITOR_GAP + x), main.front + z], rotationY: -toward * turn },
  ];
}

function cornersOf({ offset, rotationY }: SetPose, halfX: number, minZ: number, maxZ: number): TopPoint[] {
  const corners: TopPoint[] = [
    [-halfX, minZ],
    [halfX, minZ],
    [halfX, maxZ],
    [-halfX, maxZ],
  ];
  return corners.map((corner) => {
    const [x, z] = turned(corner, rotationY);
    return [offset[0] + x, offset[1] + z];
  });
}

function standCorners(pose: SetPose): TopPoint[] {
  const { standHalf, standDepthHalf } = pose.entry;
  return cornersOf(pose, standHalf, -standDepthHalf, standDepthHalf);
}

/** O painel do monitor no conjunto: da traseira da carcaça à frente da tela, na largura toda. */
function panelCorners(pose: SetPose): TopPoint[] {
  const { width, back, front } = pose.entry;
  return cornersOf(pose, width / 2, back, front);
}

/**
 * A frente do tampo que é do teclado e do mouse, medida com o teclado completo para os monitores não mudarem com o
 * teclado. No braço, uma tela pode passar por cima dela, no ar.
 */
function peripheralZone({ keyboard, mouse, top }: MonitorAnchors): TopRect {
  const [keyboardWidth, , keyboardDepth] = boxSizeOf("keyboard");
  const [mouseWidth, , mouseDepth] = boxSizeOf("mouse");
  return {
    minX: keyboard.position[0] - keyboardWidth / 2,
    maxX: mouse.position[0] + mouseWidth / 2,
    minZ: Math.min(keyboard.position[2] - keyboardDepth / 2, mouse.position[2] - mouseDepth / 2),
    maxZ: top.maxZ,
  };
}

/** Os pontos (um retângulo girado) entram no retângulo alinhado `area`; encostar não conta. */
function entersArea(points: readonly TopPoint[], area: TopRect): boolean {
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  if (Math.max(...xs) <= area.minX + EPSILON || Math.min(...xs) >= area.maxX - EPSILON) return false;
  if (Math.max(...zs) <= area.minZ + EPSILON || Math.min(...zs) >= area.maxZ - EPSILON) return false;
  const corners: TopPoint[] = [
    [area.minX, area.minZ],
    [area.maxX, area.minZ],
    [area.maxX, area.maxZ],
    [area.minX, area.maxZ],
  ];
  // Os eixos dos lados do retângulo girado: separado num deles, não entra.
  return points.slice(0, 2).every((from, index) => {
    const to = points[index + 1] ?? from;
    const axis: TopPoint = [to[1] - from[1], from[0] - to[0]];
    const project = (list: readonly TopPoint[]) => list.map(([x, z]) => x * axis[0] + z * axis[1]);
    const [own, other] = [project(points), project(corners)];
    const reach = Math.hypot(...axis) * EPSILON;
    return Math.max(...own) > Math.min(...other) + reach && Math.max(...other) > Math.min(...own) + reach;
  });
}

/**
 * A caixa da peça vista de cima, girada com ela, entra em `area` (encostar não conta). No segundo monitor girado, é
 * mais justa que a caixa alinhada aos eixos.
 */
export function footprintEnters({ body, position, rotationY, mirrorX }: AssembledItem, area: TopRect): boolean {
  const { center, size } = localBoxOf(body);
  const x = mirrorX ? -center[0] : center[0];
  const [halfX, halfZ] = [size[0] / 2, size[2] / 2];
  const corners: TopPoint[] = [
    [x - halfX, center[2] - halfZ],
    [x + halfX, center[2] - halfZ],
    [x + halfX, center[2] + halfZ],
    [x - halfX, center[2] + halfZ],
  ];
  const placedCorners = corners.map((corner): TopPoint => {
    const [cornerX, cornerZ] = turned(corner, rotationY);
    return [position[0] + cornerX, position[2] + cornerZ];
  });
  return entersArea(placedCorners, area);
}

function preferredCenter(main: MonitorBody, { monitor, top }: MonitorAnchors): number {
  return clampCenter(monitor.position[0], main.width, top.minX, top.maxX);
}

/** O principal onde ficaria sozinho e o segundo ao lado, girado `turn`, andando em x o mínimo; `null` sem lugar. */
function placeSet(
  bodies: readonly MonitorBody[],
  anchors: MonitorAnchors,
  turn: number,
  toward: Toward,
): PlacedMonitors | null {
  const { top, monitor: socket } = anchors;
  const [main] = bodies;
  if (!main) return null;
  const set = setPoses(bodies, turn, toward);
  const z = socket.position[2];
  const stands = set.flatMap(standCorners);
  const panels = set.flatMap(panelCorners);
  const outOfDepth =
    stands.some(([, dz]) => z + dz < top.minZ - EPSILON || z + dz > top.maxZ + EPSILON) ||
    panels.some(([, dz]) => z + dz < ROOM.backWallZ - EPSILON || z + dz > top.maxZ + EPSILON);
  if (outOfDepth) {
    return null;
  }
  const xs = (points: readonly TopPoint[]) => points.map(([x]) => x);
  const low = Math.max(ROOM.leftWallX - Math.min(...xs(panels)), top.minX - Math.min(...xs(stands)));
  const high = Math.min(RIGHT_WALL_X - Math.max(...xs(panels)), top.maxX - Math.max(...xs(stands)));
  if (low > high + EPSILON) {
    return null;
  }
  const preferred = preferredCenter(main, anchors);
  const x = preferred < low - EPSILON ? low : preferred > high + EPSILON ? high : preferred;
  const zone = peripheralZone(anchors);
  const inPlace = (points: readonly TopPoint[]): TopPoint[] => points.map(([dx, dz]) => [x + dx, z + dz]);
  if (set.some((pose) => entersArea(inPlace(standCorners(pose)), zone) || entersArea(inPlace(panelCorners(pose)), zone))) {
    return null;
  }
  return placeAt(set, x, anchors);
}

/** O conjunto com o principal em `x`; o marcador aponta para o meio entre as bordas de fora das telas. */
function placeAt(set: readonly SetPose[], x: number, { monitor: socket }: MonitorAnchors): PlacedMonitors {
  const [socketX, y, z] = socket.position;
  const items = set.map(({ entry: { key, body }, offset: [dx, dz], rotationY }) =>
    placed(key, "monitor", { ...socket, position: [x + dx, y, z + dz], rotationY }, body),
  );
  const panels = set.length > 1 ? set.flatMap(panelCorners).map(([px]) => px) : [0];
  const center = x + (Math.min(...panels) + Math.max(...panels)) / 2;
  const anchor: SlotAnchor = center === socketX ? socket : { ...socket, position: [center, y, z] };
  return { items, anchor };
}

/**
 * Ponto VESA (tabela em docs/MODELOS_3D.md), relativo à origem do monitor: a altura escala com o y e a
 * profundidade não escala. Em retrato, o centro do painel girado, como `applyPanelPose` o põe.
 */
function vesaPoint(modelId: string | null, scaleX: number, scaleY: number, portrait: boolean): Vec3 {
  const id = isMonitorModelId(modelId) ? modelId : BASE_MONITOR_MODEL;
  const { y, z } = MONITOR_VESA[id];
  if (!portrait) {
    return [0, y * scaleY, z];
  }
  return [0, MONITOR_PANEL.lift * scaleY + (MONITOR_MODELS[id].width * scaleX) / 2, z];
}

/** O papel de parede escolhido na tela do modelo; sem papel ou na caixa genérica, o corpo fica como está. */
function withWallpaper(body: ItemBody, theme: MonitorWallpaper | undefined): ItemBody {
  if (theme === undefined || body.kind === "box") {
    return body;
  }
  return { ...body, wallpaper: { theme, aspect: screenAspectOf(body.model.id) } };
}

function standlessBody(piece: Piece, portrait: boolean, manifest: ModelManifest | null): ItemBody {
  const params = { ...piece.params, partes: { ...piece.params.partes, part_stand: false } };
  const landscape = pieceBody({ ...piece, params }, manifest);
  return portrait ? inPortrait(landscape) : landscape;
}

interface ArmMount {
  kind: MonitorArmKind;
  /** Origem do braço: eixo do poste, no topo do tampo, `edgeOffset` à frente da borda de trás. */
  origin: Vec3;
  shift: number;
  segments: ArmSegment[];
}

/**
 * Os monitores no braço, se pedido e se ele alcança: cada um com a placa VESA do braço no ponto VESA dele, avançando
 * o mínimo se o cotovelo bateria na parede ou nas traseiras. Sem pose, no pé.
 */
function withArm(
  set: Omit<AssembledMonitors, "arm" | "armKind" | "onArm" | "armArea">,
  bodies: readonly MonitorBody[],
  anchors: MonitorAnchors,
  manifest: ModelManifest | null,
  toward: Toward,
): AssembledMonitors {
  const onStand: AssembledMonitors = { ...set, arm: null, armKind: null, onArm: [], armArea: null };
  const mount = planArmMount(set.items, bodies, anchors, toward);
  if (!mount) {
    return onStand;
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
    arm: armItem(mount, anchors, manifest),
    armKind: mount.kind,
    onArm,
    armArea: armAreaOf(mount),
  };
}

function armAreaOf({ origin: [x, , z], segments }: ArmMount): TopRect {
  const { center, size } = armBox(segments);
  return {
    minX: x + center[0] - size[0] / 2,
    maxX: x + center[0] + size[0] / 2,
    minZ: z + center[2] - size[2] / 2,
    maxZ: z + center[2] + size[2] / 2,
  };
}

/**
 * Onde o poste do duplo pode ficar, na ordem de tentar: no meio do vão entre o principal e o segundo; senão
 * no x em que os dois punhos ficam à mesma distância dele, com o grampo inteiro no tampo.
 */
function doublePoles(
  main: { item: AssembledItem; body: MonitorBody },
  toward: Toward,
  wrists: readonly TopPoint[],
  originZ: number,
  top: TopRect,
): number[] {
  const gap = main.item.position[0] + toward * (main.body.width / 2 + MONITOR_GAP / 2);
  const [[a, za] = [gap, originZ], [b, zb] = [gap, originZ]] = wrists;
  if (Math.abs(b - a) < EPSILON) return [gap];
  const [dza, dzb] = [za - originZ, zb - originZ];
  const balanced = (b * b - a * a + dzb * dzb - dza * dza) / (2 * (b - a));
  const margin = MONITOR_ARM.clamp.halfWidth + 0.01;
  const pole = Math.min(top.maxX - margin, Math.max(top.minX + margin, balanced));
  return Math.abs(pole - gap) < EPSILON ? [gap] : [gap, pole];
}

/**
 * Onde o braço se prende e a pose dele, avançando os monitores de `ARM_SHIFT_STEP` até caber. O cotovelo vai para
 * fora do conjunto; com um monitor só, para a esquerda.
 */
function planArmMount(
  items: readonly AssembledItem[],
  bodies: readonly MonitorBody[],
  { top, topY }: MonitorAnchors,
  toward: Toward,
): ArmMount | null {
  const drawn = items.flatMap((item, index) => {
    const body = bodies[index];
    return body ? [{ item, body, index }] : [];
  });
  const armed = drawn.filter((entry) => entry.body.armed);
  const [main] = drawn;
  if (armed.length === 0 || !main) {
    return null;
  }
  const opposite: Toward = toward === 1 ? -1 : 1;
  const outward = ({ index }: (typeof drawn)[number]): Toward => (drawn.length < 2 ? -1 : index === 0 ? opposite : toward);
  const kind: MonitorArmKind = armed.length > 1 ? "double" : "single";
  const originZ = toNanometer(top.minZ + MONITOR_ARM.edgeOffset);
  for (let step = 0; step <= ARM_MAX_SHIFT_STEPS; step += 1) {
    const shift = step * ARM_SHIFT_STEP;
    const forward = (body: MonitorBody) => (body.armed ? shift : 0);
    // Avançar mais só leva a tela mais para a frente: passou da borda da frente do tampo, não há pose.
    if (armed.some(({ item, body }) => frontOf(item, body) + shift > top.maxZ + EPSILON)) {
      return null;
    }
    // No mundo: o ponto VESA de cada monitor (girado com ele) e o punho, `headReach` atrás da placa.
    const vesaOf = ({ item, body }: (typeof drawn)[number]): Vec3 => {
      const [x, y, z] = item.position;
      const [tx, tz] = turned([body.vesa[0], body.vesa[2]], item.rotationY);
      return [x + tx, y + body.vesa[1], z + forward(body) + tz];
    };
    const wristOf = (entry: (typeof drawn)[number]): TopPoint => {
      const [x, , z] = vesaOf(entry);
      const yaw = entry.item.rotationY;
      return [x - MONITOR_ARM.headReach * Math.sin(yaw), z - MONITOR_ARM.headReach * Math.cos(yaw)];
    };
    const poles =
      kind === "double"
        ? doublePoles(main, toward, armed.map(wristOf), originZ, top)
        : [armed[0]?.item.position[0] ?? 0];
    for (const poleX of poles) {
      const origin: Vec3 = [poleX, topY, originZ];
      const targets: ArmTarget[] = armed.map((entry) => {
        const [x, y, z] = vesaOf(entry);
        return {
          vesa: [x - origin[0], y - origin[1], z - origin[2]],
          yaw: entry.item.rotationY,
          side: outward(entry),
        };
      });
      // A traseira de cada monitor (o plano do ponto VESA, girado com ele), da ponta da esquerda à da direita.
      const backs: MonitorBack[] = drawn.map(({ item, body }) => {
        const [x, , z] = item.position;
        const [from, to] = [-body.width / 2, body.width / 2]
          .map((dx) => turned([dx, body.back], item.rotationY))
          .map(([bx, bz]) => [x + bx - origin[0], z + forward(body) + bz - origin[2]] as const)
          .sort(([ax], [bx]) => ax - bx);
        return { left: from ?? [0, 0], right: to ?? [0, 0] };
      });
      const segments = solveArms(targets, backs);
      if (segments) {
        return { kind, origin, shift, segments };
      }
    }
  }
  return null;
}

/** O z da frente da tela do monitor no lugar, girada com ele (a quina de fora, no segundo). */
function frontOf({ position: [x, , z], rotationY }: AssembledItem, body: MonitorBody): number {
  return Math.max(...panelCorners({ entry: body, offset: [x, z], rotationY }).map(([, pz]) => pz));
}

/** O braço na cena: o modelo posado ou, sem ele, a caixa do poste na cor da categoria. */
function armItem(
  { kind, origin, segments }: ArmMount,
  anchors: MonitorAnchors,
  manifest: ModelManifest | null,
): AssembledItem {
  const body = pieceBody(fixedPiece(MONITOR_ARM_MODEL_OF[kind]), manifest);
  const posed: ItemBody =
    body.kind === "model"
      ? { ...body, pose: { joints: armJointPoses(segments), box: armBox(segments) } }
      : body;
  return placed(MONITOR_ARM_KEY, "monitor", { ...anchors.monitor, position: origin, rotationY: 0 }, posed);
}
