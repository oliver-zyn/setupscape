import { Euler, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { ROOM, type Vec3 } from "@/lib/scene/anchors";
import type { SolidBox } from "@/lib/scene/desk-solids";
import { ROOM_PATCHES, SURROUND_PATCHES, type RoomPatch } from "@/lib/scene/room-surfaces";
import type { StageInsets, StageSize } from "@/lib/ui/stage-insets";
import {
  applyPose,
  CAMERA_FAR,
  CAMERA_NEAR,
  MIN_NEAR,
  nearBeforeBox,
  poseInStage,
  type CameraPose,
  type CameraView,
} from "./camera";

/*
 * A câmera livre: a pessoa gira em volta de um ponto (o pivô) e aproxima
 * para onde aponta, sem nunca ver o lado de fora do quarto. A câmera fica
 * numa órbita em volta do pivô e sempre olha para ele; o campo de visão e o
 * deslocamento da imagem (cartão aberto) são os da vista de partida
 * (`poseInStage`). Toda pose nova é conferida por raios contra as
 * superfícies do quarto, com a continuação dele (`ROOM_PATCHES` e
 * `SURROUND_PATCHES`, as mesmas do `room-coverage.test.ts`): um movimento
 * que mostraria o lado de fora para no último ponto que cabe (bissecção),
 * sem pular nem tremer.
 */

/** A câmera em volta do pivô, olhando para ele. */
export interface FreeOrbit {
  /** O ponto em volta do qual a câmera gira e para onde ela olha. */
  pivot: Vec3;
  /** Azimute da câmera em volta do pivô, em radianos: 0 na frente (+Z), positivo para a direita (+X). */
  yaw: number;
  /** Elevação da câmera sobre o pivô, em radianos: positiva de cima. */
  pitch: number;
  /** Distância da câmera ao pivô, em metros. */
  distance: number;
}

/** A órbita que reproduz a vista: o pivô no alvo, a câmera na posição dela. */
export function orbitOfView({ position, target }: Pick<CameraView, "position" | "target">): FreeOrbit {
  const [dx, dy, dz] = [position[0] - target[0], position[1] - target[1], position[2] - target[2]];
  const distance = Math.hypot(dx, dy, dz);
  return {
    pivot: target,
    yaw: Math.atan2(dx, dz),
    pitch: distance === 0 ? 0 : Math.asin(MathUtils.clamp(dy / distance, -1, 1)),
    distance,
  };
}

/** Onde a câmera fica na órbita. */
export function orbitPosition({ pivot, yaw, pitch, distance }: FreeOrbit): Vec3 {
  const horizontal = Math.cos(pitch) * distance;
  return [
    pivot[0] + horizontal * Math.sin(yaw),
    pivot[1] + Math.sin(pitch) * distance,
    pivot[2] + horizontal * Math.cos(yaw),
  ];
}

/** O caminho em linha reta entre duas órbitas (o giro pelo lado mais curto); `progress` de 0 a 1. */
export function lerpOrbit(from: FreeOrbit, to: FreeOrbit, progress: number): FreeOrbit {
  return {
    pivot: lerpVec3(from.pivot, to.pivot, progress),
    yaw: from.yaw + wrapAngle(to.yaw - from.yaw) * progress,
    pitch: MathUtils.lerp(from.pitch, to.pitch, progress),
    distance: MathUtils.lerp(from.distance, to.distance, progress),
  };
}

/** As duas órbitas dão (quase) a mesma pose: menos de meio milímetro e de um centésimo de grau. */
export function sameOrbit(a: FreeOrbit, b: FreeOrbit): boolean {
  const angle = 2e-4;
  return (
    Math.abs(wrapAngle(a.yaw - b.yaw)) < angle &&
    Math.abs(a.pitch - b.pitch) < angle &&
    Math.abs(a.distance - b.distance) < 5e-4 &&
    Math.hypot(a.pivot[0] - b.pivot[0], a.pivot[1] - b.pivot[1], a.pivot[2] - b.pivot[2]) < 5e-4
  );
}

/** O ângulo entre -π e π. */
function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function lerpVec3(from: Vec3, to: Vec3, progress: number): Vec3 {
  return [
    MathUtils.lerp(from[0], to[0], progress),
    MathUtils.lerp(from[1], to[1], progress),
    MathUtils.lerp(from[2], to[2], progress),
  ];
}

const LEFT_X = ROOM.leftWallX;
const RIGHT_X = ROOM.leftWallX + ROOM.width;
const BACK_Z = ROOM.backWallZ;
const FRONT_Z = ROOM.backWallZ + ROOM.depth;

/**
 * Onde a câmera pode ficar: dentro do quarto (4 × 4 m), com folga das
 * paredes de fundo e da esquerda e do chão, e abaixo de uma altura máxima
 * (as paredes têm 2,8 m). A frente e a direita são abertas: o limite ali é a
 * borda do quarto. O pivô fica no quarto e acima do chão.
 */
export const CAMERA_ROOM = {
  wallClearance: 0.2,
  floorClearance: 0.12,
  maxHeight: 2.6,
  pivotFloor: 0.02,
} as const;

/** A câmera nesse ponto fica dentro do quarto, com as folgas de `CAMERA_ROOM`. */
export function cameraInRoom([x, y, z]: Vec3): boolean {
  return (
    x >= LEFT_X + CAMERA_ROOM.wallClearance &&
    x <= RIGHT_X &&
    z >= BACK_Z + CAMERA_ROOM.wallClearance &&
    z <= FRONT_Z &&
    y >= CAMERA_ROOM.floorClearance &&
    y <= CAMERA_ROOM.maxHeight
  );
}

/** O ponto levado para dentro do quarto, acima do chão (onde o pivô pode ficar). */
export function clampToRoom([x, y, z]: Vec3): Vec3 {
  return [
    MathUtils.clamp(x, LEFT_X, RIGHT_X),
    MathUtils.clamp(y, CAMERA_ROOM.pivotFloor, ROOM.wallHeight),
    MathUtils.clamp(z, BACK_Z, FRONT_Z),
  ];
}

/** O ponto onde o pivô pode ficar: no quarto, sem a folga da câmera. */
function pivotInRoom(point: Vec3): boolean {
  return clampToRoom(point).every((value, axis) => Math.abs(value - point[axis]!) <= LIMIT_EPSILON);
}

/** A caixa de uma peça: o centro e os três semieixos. */
export interface SubjectBox {
  center: Vec3;
  axes: readonly [Vec3, Vec3, Vec3];
}

/** Até onde a câmera vai, além do quarto. */
export interface CameraLimits {
  /** Distância da câmera ao pivô (e ao ponto apontado, no zoom), em metros. */
  distance: readonly [number, number];
  /** Elevação, em radianos. */
  pitch: readonly [number, number];
  /** Azimute, em radianos (no "Por dentro", só do lado do vidro); sem ele, a volta toda. */
  yaw?: readonly [number, number];
  /** A câmera fica do lado para onde aponta `normal` do plano por `point` (o vidro do gabinete). */
  side?: { point: Vec3; normal: Vec3 };
  /**
   * A peça vista de perto ("Por dentro"): o plano de corte da frente vai até
   * logo antes dela (o que fica entre ela e a câmera some), mas nunca além
   * da parede ou do chão mais perto.
   */
  subject?: SubjectBox;
  /** As peças em que a câmera não entra (no "Por dentro": a mesa, as pernas, a cadeira), com `SOLID_CLEARANCE`. */
  obstacles?: readonly SolidBox[];
}

/** Folga da câmera às peças de `CameraLimits.obstacles`. */
export const SOLID_CLEARANCE = 0.04;

/** A câmera nesse ponto fica fora de todas as peças, com a folga. */
export function outsideSolids([x, y, z]: Vec3, solids: readonly SolidBox[] = []): boolean {
  const gap = SOLID_CLEARANCE;
  return solids.every(
    ({ min, max }) =>
      x < min[0] - gap || x > max[0] + gap || y < min[1] - gap || y > max[1] + gap || z < min[2] - gap || z > max[2] + gap,
  );
}

/** O zoom chega a 35 cm do ponto apontado (e do pivô): perto o bastante para ver as teclas. */
export const MIN_ZOOM_DISTANCE = 0.35;

/** O zoom para longe vai um pouco além da vista de partida. */
export const FAR_ZOOM = 1.12;

/** A elevação na vista principal: do nível do pivô até quase de cima. */
export const MAIN_PITCH: readonly [number, number] = [0, MathUtils.degToRad(80)];

const limitsOfView = new WeakMap<CameraView, CameraLimits>();

/**
 * Os limites da vista principal (Frente, 3/4): o zoom de 35 cm a um pouco
 * além da vista. A mesma vista dá o mesmo objeto.
 */
export function viewLimits(view: CameraView): CameraLimits {
  const cached = limitsOfView.get(view);
  if (cached) return cached;
  const limits: CameraLimits = { distance: [MIN_ZOOM_DISTANCE, orbitOfView(view).distance * FAR_ZOOM], pitch: MAIN_PITCH };
  limitsOfView.set(view, limits);
  return limits;
}

/** Onde a câmera está: a vista de partida, o tamanho do canvas, a interface por cima e os limites. */
export interface OrbitStage {
  view: CameraView;
  size: StageSize;
  insets: StageInsets;
  limits: CameraLimits;
}

/**
 * A pose da órbita no palco: o campo de visão e o deslocamento da vista de
 * partida (`poseInStage`); com uma peça de perto (`limits.subject`), o
 * plano de corte da frente logo antes dela e antes da parede mais perto.
 */
export function orbitPose(orbit: FreeOrbit, { view, size, insets, limits }: OrbitStage): CameraPose {
  const position = orbitPosition(orbit);
  const pose = poseInStage({ ...view, position, target: orbit.pivot, subject: undefined }, size, insets);
  const { subject } = limits;
  if (!subject) return pose;
  const forward = new Vector3(...orbit.pivot).sub(new Vector3(...position)).normalize();
  const beforeSubject = nearBeforeBox(position, forward, subject.center, subject.axes);
  const beforeRoom = nearestRoomDepth(pose, size) * ROOM_NEAR_SHARE;
  return { ...pose, near: Math.max(MIN_NEAR, Math.min(beforeSubject, beforeRoom)) };
}

/**
 * A pose da vista de partida, sem a pessoa mexer: a de sempre
 * (`poseInStage`); com uma peça de perto, a da órbita, para o plano de
 * corte também parar antes da parede.
 */
export function startPose(stage: OrbitStage): CameraPose {
  return stage.limits.subject
    ? orbitPose(orbitOfView(stage.view), stage)
    : poseInStage(stage.view, stage.size, stage.insets);
}

/** O plano de corte da frente fica um pouco antes da parede ou do chão mais perto. */
const ROOM_NEAR_SHARE = 0.9;

/** Margem dos limites (distância e ângulos) contra o erro de arredondamento. */
const LIMIT_EPSILON = 1e-6;

/** A órbita cabe: nos limites, com a câmera e o pivô no quarto e a imagem só com o quarto. */
export function orbitFits(orbit: FreeOrbit, stage: OrbitStage): boolean {
  const { distance, pitch, yaw, side } = stage.limits;
  if (orbit.distance < distance[0] - LIMIT_EPSILON || orbit.distance > distance[1] + LIMIT_EPSILON) return false;
  if (orbit.pitch < pitch[0] - LIMIT_EPSILON || orbit.pitch > pitch[1] + LIMIT_EPSILON) return false;
  if (yaw && Math.abs(clampYaw(orbit.yaw, yaw) - orbit.yaw) > LIMIT_EPSILON) return false;
  if (!pivotInRoom(orbit.pivot)) return false;
  const position = orbitPosition(orbit);
  if (!cameraInRoom(position)) return false;
  if (!outsideSolids(position, stage.limits.obstacles)) return false;
  if (side) {
    const along =
      (position[0] - side.point[0]) * side.normal[0] +
      (position[1] - side.point[1]) * side.normal[1] +
      (position[2] - side.point[2]) * side.normal[2];
    if (along < 0) return false;
  }
  return showsOnlyRoom(orbitPose(orbit, stage), stage.size);
}

/** O azimute dentro da faixa (pelo lado mais perto). */
function clampYaw(yaw: number, [min, max]: readonly [number, number]): number {
  const middle = (min + max) / 2;
  const half = (max - min) / 2;
  const offset = wrapAngle(yaw - middle);
  return yaw + MathUtils.clamp(offset, -half, half) - offset;
}

/** Passos da bissecção: a câmera para a menos de 1/4096 do trecho em que o limite está. */
const SEARCH_STEPS = 12;
/**
 * O maior trecho conferido de uma vez (radianos, ou o logaritmo da escala
 * do zoom): um passo grande não atravessa uma região proibida estreita.
 */
const MAX_STRIDE = 0.05;

/**
 * Anda pelo caminho (`path(0)` é onde a câmera está, e cabe) até o fim, se
 * couber; senão, até o último ponto que cabe antes do primeiro limite, por
 * trechos de até `MAX_STRIDE` (`length` é o tamanho do caminho nessa
 * medida) e, no trecho do limite, por bissecção.
 */
function furthest(path: (progress: number) => FreeOrbit, length: number, stage: OrbitStage): FreeOrbit {
  const strides = Math.max(1, Math.ceil(Math.abs(length) / MAX_STRIDE));
  let low = 0;
  for (let stride = 1; stride <= strides; stride += 1) {
    const high = stride / strides;
    if (!orbitFits(path(high), stage)) {
      if (low === 0 && !orbitFits(path(0), stage)) return firstFitting(path, stride + 1, strides, stage);
      return path(bisect(path, low, high, stage));
    }
    low = high;
  }
  return path(1);
}

/**
 * A órbita de agora já não cabe (um palco em que nem a vista cabe): em vez
 * de travar, o movimento vai até o primeiro passo do caminho que cabe; sem
 * nenhum, fica onde está.
 */
function firstFitting(path: (progress: number) => FreeOrbit, from: number, strides: number, stage: OrbitStage): FreeOrbit {
  for (let stride = from; stride <= strides; stride += 1) {
    const orbit = path(stride / strides);
    if (orbitFits(orbit, stage)) return orbit;
  }
  return path(0);
}

/** Entre `low` (cabe) e `high` (não cabe), o ponto mais longe que ainda cabe. */
function bisect(path: (progress: number) => FreeOrbit, low: number, high: number, stage: OrbitStage): number {
  let fits = low;
  let fails = high;
  for (let step = 0; step < SEARCH_STEPS; step += 1) {
    const middle = (fits + fails) / 2;
    if (orbitFits(path(middle), stage)) fits = middle;
    else fails = middle;
  }
  return fits;
}

/**
 * Gira a câmera em volta do pivô: o azimute e a elevação, cada um até o
 * limite dele (um travado não segura o outro, e a câmera desliza no limite).
 */
export function rotateOrbit(orbit: FreeOrbit, yawDelta: number, pitchDelta: number, stage: OrbitStage): FreeOrbit {
  const { yaw, pitch } = stage.limits;
  let next = orbit;
  if (yawDelta !== 0) {
    const start = next;
    const end = yaw ? clampYaw(start.yaw + yawDelta, yaw) : start.yaw + yawDelta;
    next = furthest((progress) => ({ ...start, yaw: MathUtils.lerp(start.yaw, end, progress) }), end - start.yaw, stage);
  }
  if (pitchDelta !== 0) {
    const start = next;
    const end = MathUtils.clamp(start.pitch + pitchDelta, pitch[0], pitch[1]);
    next = furthest(
      (progress) => ({ ...start, pitch: MathUtils.lerp(start.pitch, end, progress) }),
      end - start.pitch,
      stage,
    );
  }
  return next;
}

/**
 * Aproxima (`factor` < 1) ou afasta (> 1) em direção ao ponto `focus`, como
 * num mapa: a câmera e o pivô andam juntos para ele (ou dele), e ele fica
 * no mesmo lugar da imagem. Sem ponto, em direção ao pivô. Para a
 * `MIN_ZOOM_DISTANCE` do ponto e do pivô, e no limite de longe.
 */
export function zoomOrbit(orbit: FreeOrbit, factor: number, focus: Vec3 | null, stage: OrbitStage): FreeOrbit {
  const center = focus ? clampToRoom(focus) : orbit.pivot;
  const [x, y, z] = orbitPosition(orbit);
  const toCenter = Math.hypot(x - center[0], y - center[1], z - center[2]);
  const [near, far] = stage.limits.distance;
  let scale = factor;
  if (factor < 1) {
    scale = Math.max(scale, near / orbit.distance, toCenter > 0 ? near / toCenter : 1);
    if (scale >= 1) return orbit;
  } else if (factor > 1) {
    scale = Math.min(scale, far / orbit.distance);
    if (scale <= 1) return orbit;
  } else {
    return orbit;
  }
  return furthest((progress) => scaledOrbit(orbit, center, MathUtils.lerp(1, scale, progress)), Math.log(scale), stage);
}

/** A órbita escalada em volta de `center`: o pivô anda para ele (ou dele) e a distância escala junto. */
function scaledOrbit(orbit: FreeOrbit, center: Vec3, scale: number): FreeOrbit {
  return {
    ...orbit,
    pivot: clampToRoom(lerpVec3(center, orbit.pivot, scale)),
    distance: orbit.distance * scale,
  };
}

/**
 * A órbita que cabe no palco de agora: a mesma, se couber; senão (o cartão
 * abriu, a janela mudou), o ponto mais perto dela no caminho que vem da
 * vista de partida, que sempre cabe.
 */
export function settleOrbit(orbit: FreeOrbit, stage: OrbitStage): FreeOrbit {
  if (orbitFits(orbit, stage)) return orbit;
  const start = orbitOfView(stage.view);
  if (!orbitFits(start, stage)) return start;
  const length = Math.max(
    Math.abs(wrapAngle(orbit.yaw - start.yaw)),
    Math.abs(orbit.pitch - start.pitch),
    Math.abs(Math.log(orbit.distance / start.distance)),
    Math.hypot(orbit.pivot[0] - start.pivot[0], orbit.pivot[1] - start.pivot[1], orbit.pivot[2] - start.pivot[2]),
  );
  return furthest((progress) => lerpOrbit(start, orbit, progress), length, stage);
}

/** Passos da busca da câmera no caminho até o alvo, em `viewInRoom`. */
const ENTRY_STEPS = 64;

/**
 * A vista com a câmera dentro do quarto e fora das peças: se ela fica fora
 * (o "Por dentro" com o gabinete perto da parede) ou dentro de uma peça (a
 * perna da mesa), chega mais perto do alvo, até `minDistance` dele, e o
 * campo de visão abre na mesma medida, para a peça continuar inteira.
 */
export function viewInRoom(view: CameraView, solids: readonly SolidBox[] = [], minDistance = 0): CameraView {
  const fits = (point: Vec3) => cameraInRoom(point) && outsideSolids(point, solids);
  if (fits(view.position)) return view;
  // O alvo vale como o pivô: no quarto, sem a folga da câmera (o gabinete baixo no chão, perto da parede).
  if (!pivotInRoom(view.target)) return view;
  const at = (share: number) => lerpVec3(view.target, view.position, share);
  const distance = Math.hypot(...view.position.map((value, axis) => value - view.target[axis]!));
  const closest = distance > 0 ? Math.min(1, minDistance / distance) : 1;
  // Do lugar da vista para o alvo, o primeiro ponto que cabe; depois, a bissecção até o que não cabe.
  let low = 0;
  let high = 1;
  for (let step = 1; step <= ENTRY_STEPS; step += 1) {
    const share = 1 - (step / ENTRY_STEPS) * (1 - closest);
    if (fits(at(share))) {
      low = share;
      break;
    }
    high = share;
  }
  if (low === 0) return view;
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (fits(at(middle))) low = middle;
    else high = middle;
  }
  const widen = (fov: number) =>
    MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) / low));
  return { ...view, position: at(low), fov: widen(view.fov), minHorizontalFov: widen(view.minHorizontalFov) };
}

/** Um retângulo do quarto para os raios: o centro, a face e os dois eixos com as metades. */
interface RoomSurface {
  center: Vector3;
  normal: Vector3;
  u: Vector3;
  v: Vector3;
  halfU: number;
  halfV: number;
}

function surfaceOf({ position, rotation, size }: RoomPatch): RoomSurface {
  const turn = new Euler(...rotation);
  return {
    center: new Vector3(...position),
    normal: new Vector3(0, 0, 1).applyEuler(turn),
    u: new Vector3(1, 0, 0).applyEuler(turn),
    v: new Vector3(0, 1, 0).applyEuler(turn),
    halfU: size[0] / 2,
    halfV: size[1] / 2,
  };
}

/** O quarto e a continuação dele, como a cena desenha. */
const ROOM_SURFACES: readonly RoomSurface[] = [...ROOM_PATCHES, ...SURROUND_PATCHES].map(surfaceOf);

/** Tolerância na borda de um retângulo: as emendas do quarto não deixam fresta. */
const EDGE_EPSILON = 1e-6;

const hit = new Vector3();

/**
 * Distância, ao longo do raio (`direction` unitário), até a face da frente
 * da primeira superfície do quarto; `Infinity` se não acerta nenhuma (o
 * lado de fora). Uma face virada para trás não conta, como na cena.
 */
export function roomHitDistance(origin: Vector3, direction: Vector3): number {
  let nearest = Infinity;
  for (const surface of ROOM_SURFACES) {
    const facing = direction.dot(surface.normal);
    if (facing >= 0) continue;
    const distance = hit.copy(surface.center).sub(origin).dot(surface.normal) / facing;
    if (distance <= 0 || distance >= nearest) continue;
    hit.copy(direction).multiplyScalar(distance).add(origin).sub(surface.center);
    if (Math.abs(hit.dot(surface.u)) > surface.halfU + EDGE_EPSILON) continue;
    if (Math.abs(hit.dot(surface.v)) > surface.halfV + EDGE_EPSILON) continue;
    nearest = distance;
  }
  return nearest;
}

/** Pontos por lado da grade de raios (a mesma do `room-coverage.test.ts`). */
const COVERAGE_GRID = 17;
/**
 * A grade vai um pouco além das bordas do quadro: o lado de fora que entra
 * pela borda é visto antes de chegar a um ponto da imagem.
 */
const COVERAGE_REACH = 1.02;

const probe = new PerspectiveCamera();
const forward = new Vector3();
const ray = new Vector3();

/**
 * Lança os raios da grade do quadro da pose (com o deslocamento e o formato
 * do canvas) e devolve, para cada um, a distância até o quarto e a
 * profundidade dela (ao longo do eixo da câmera); para no primeiro `false`.
 */
function castPose(pose: CameraPose, size: StageSize, visit: (distance: number, depth: number) => boolean): boolean {
  probe.aspect = size.width / size.height;
  applyPose(probe, pose);
  probe.getWorldDirection(forward);
  for (let row = 0; row < COVERAGE_GRID; row += 1) {
    for (let column = 0; column < COVERAGE_GRID; column += 1) {
      const x = ((column / (COVERAGE_GRID - 1)) * 2 - 1) * COVERAGE_REACH;
      const y = ((row / (COVERAGE_GRID - 1)) * 2 - 1) * COVERAGE_REACH;
      ray.set(x, y, 0.5).unproject(probe).sub(probe.position).normalize();
      const distance = roomHitDistance(probe.position, ray);
      const depth = Number.isFinite(distance) ? distance * ray.dot(forward) : Infinity;
      if (!visit(distance, depth)) return false;
    }
  }
  return true;
}

/**
 * Na pose, a imagem inteira mostra só o quarto e a continuação dele: todo
 * raio do quadro acerta uma superfície depois do plano de corte da frente e
 * antes do de trás.
 */
export function showsOnlyRoom(pose: CameraPose, size: StageSize): boolean {
  const near = pose.near ?? CAMERA_NEAR;
  return castPose(pose, size, (distance, depth) => distance <= CAMERA_FAR && depth >= near);
}

/**
 * A pose de passagem (no meio de uma troca de vista ou do amortecimento)
 * pronta para o quarto: com o plano de corte da frente maior que o padrão,
 * ele para antes da parede ou do chão mais perto; `null` se ela mostraria o
 * lado de fora mesmo assim.
 */
export function poseInRoom(pose: CameraPose, size: StageSize): CameraPose | null {
  let nearest = Infinity;
  const covered = castPose(pose, size, (distance, depth) => {
    nearest = Math.min(nearest, depth);
    return distance <= CAMERA_FAR;
  });
  if (!covered) return null;
  const near = pose.near ?? CAMERA_NEAR;
  if (nearest >= near) return pose;
  const capped = nearest * ROOM_NEAR_SHARE;
  return near > CAMERA_NEAR && capped >= MIN_NEAR ? { ...pose, near: capped } : null;
}

/** A menor profundidade do quarto no quadro da pose: o plano de corte da frente não passa dela. */
function nearestRoomDepth(pose: CameraPose, size: StageSize): number {
  let nearest = Infinity;
  castPose(pose, size, (_, depth) => {
    nearest = Math.min(nearest, depth);
    return true;
  });
  return nearest;
}
