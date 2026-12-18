import {
  MathUtils,
  Vector3,
  type Camera,
  type PerspectiveCamera,
} from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import type { DeskModelId } from "@/lib/scene/desks";
import type { MotionTiming } from "@/lib/ui/motion-tokens";
import { freeArea, NO_INSETS, type StageInsets, type StageSize } from "@/lib/ui/stage-insets";
import { CAMERA_VIEWS, type CameraView, type CameraViewId } from "./camera-views";

export {
  CAMERA_VIEW_IDS,
  CAMERA_VIEWS,
  DEFAULT_CAMERA_VIEW,
  type CameraView,
  type CameraViewId,
} from "./camera-views";

/**
 * Frontal das mesas de 160 cm: em tela estreita (celular, tablet em pé), a
 * planta encostava na borda direita; em tela larga, é a frontal de sempre.
 */
const NARROW_FRONTAL: CameraView = { ...CAMERA_VIEWS.frontal, minHorizontalFov: 36 };

/**
 * Vistas próprias das mesas de 160 cm. Na 3/4 de sempre, a cadeira, à frente
 * do centro, tapava o que fica à esquerda na frente. Na 160 (a reta e a com
 * dois gaveteiros, com o mesmo tampo), a câmera sobe 60 cm e vai um pouco
 * para a direita: a luminária aparece inteira por cima do encosto. Na L, a câmera vem mais pela frente (cerca de 17° da frontal,
 * contra 40° da 3/4 de sempre), mais alta, e mira à esquerda: o braço e a
 * luminária aparecem ao lado da cadeira. As outras mesas usam `CAMERA_VIEWS`,
 * sem mudança.
 */
const VIEWS_160: Partial<Record<CameraViewId, CameraView>> = {
  frontal: NARROW_FRONTAL,
  tres_quartos: { ...CAMERA_VIEWS.tres_quartos, position: [2.5, 2.4, 2.9], target: [-0.15, 0.74, 0.1] },
};

const DESK_VIEWS: Readonly<Partial<Record<DeskModelId, Partial<Record<CameraViewId, CameraView>>>>> = {
  desk_160: VIEWS_160,
  desk_160_drawers: VIEWS_160,
  desk_l: {
    frontal: NARROW_FRONTAL,
    tres_quartos: {
      ...CAMERA_VIEWS.tres_quartos,
      position: [1, 2.4, 3.4],
      target: [-0.1, 0.74, 0.1],
      fov: 42,
      minHorizontalFov: 40,
    },
  },
};

/**
 * Com a prateleira na parede, quanto o alvo sobe (m) e o campo abre (graus;
 * o horizontal mínimo, 80% disso): a prateleira e os objetos dela (até
 * 0,47 m acima da tábua, com ela na altura mais alta, 1,85 m) aparecem
 * inteiros na Frente e na 3/4, no computador e no celular.
 */
export const SHELF_VIEW_SHIFT: Readonly<Record<CameraViewId, { up: number; fov: number }>> = {
  frontal: { up: 0.1, fov: 4 },
  tres_quartos: { up: 0.4, fov: 5 },
};

const shelfViews = new WeakMap<CameraView, CameraView>();

/** A vista com a prateleira (veja `SHELF_VIEW_SHIFT`): a mesma vista dá o mesmo objeto. */
function withShelf(view: CameraView): CameraView {
  const cached = shelfViews.get(view);
  if (cached || view.id === "interior") return cached ?? view;
  const { up, fov } = SHELF_VIEW_SHIFT[view.id];
  const [x, y, z] = view.target;
  const shifted: CameraView = {
    ...view,
    target: [x, y + up, z],
    fov: view.fov + fov,
    minHorizontalFov: view.minHorizontalFov + fov * 0.8,
  };
  shelfViews.set(view, shifted);
  return shifted;
}

/**
 * A vista para a mesa da cena: a mesma vista (o mesmo objeto) entre
 * montagens. Com a prateleira (`shelf`), sobe e abre (`SHELF_VIEW_SHIFT`);
 * sem ela, é a de sempre.
 */
export function cameraViewFor(id: CameraViewId, desk: DeskModelId, shelf = false): CameraView {
  const view = DESK_VIEWS[desk]?.[id] ?? CAMERA_VIEWS[id];
  return shelf ? withShelf(view) : view;
}

/**
 * Planos de corte da câmera, em metros. O de trás fica além de tudo o que as
 * vistas alcançam, inclusive a continuação do quarto (`SURROUND_PATCHES`).
 */
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 30;

/**
 * Abre o campo vertical em telas estreitas (celular em pé) até caber o campo
 * horizontal mínimo; em telas largas mantém o campo da vista.
 */
export function fitVerticalFov(view: CameraView, aspect: number): number {
  const halfHorizontal = MathUtils.degToRad(view.minHorizontalFov) / 2;
  const needed = MathUtils.radToDeg(
    2 * Math.atan(Math.tan(halfHorizontal) / aspect),
  );
  return Math.max(view.fov, needed);
}

/**
 * Quanto o centro da imagem anda (`setViewOffset`), em fração da largura e da
 * altura do canvas: x para a direita, y para baixo.
 */
export interface ViewShift {
  x: number;
  y: number;
}

/** Onde a câmera está num quadro: a vista já ajustada ao formato do canvas. */
export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Campo de visão vertical do canvas inteiro, em graus. */
  fov: number;
  /** Sem ele, a imagem fica centrada no canvas. */
  shift?: ViewShift;
  /** Plano de corte da frente, em metros; sem ele, `CAMERA_NEAR`. */
  near?: number;
}

/** Folga entre o plano de corte e a peça vista de perto (`CameraView.subject`). */
const SUBJECT_CLEARANCE = 0.01;

/** O plano de corte da frente mais perto que a conta aceita (o depth buffer perde precisão abaixo). */
export const MIN_NEAR = CAMERA_NEAR / 10;

/**
 * Profundidade (ao longo de `forward`, unitário) do ponto da caixa mais
 * perto da câmera, menos a folga: o plano de corte da frente até ali não
 * corta a caixa. A caixa é o centro e os três semieixos.
 */
export function nearBeforeBox(
  position: Vec3,
  forward: Vector3,
  center: Vec3,
  axes: readonly [Vec3, Vec3, Vec3],
): number {
  const depth = new Vector3(...center).sub(new Vector3(...position)).dot(forward);
  const reach = axes.reduce((sum, axis) => sum + Math.abs(forward.dot(new Vector3(...axis))), 0);
  return Math.max(MIN_NEAR, depth - reach - SUBJECT_CLEARANCE);
}

/**
 * O plano de corte da frente logo antes da peça (`subject`): a distância da
 * câmera ao centro menos o quanto a caixa avança para a câmera e a folga.
 * Sem peça, o padrão (`CAMERA_NEAR`).
 */
export function nearForView(view: Pick<CameraView, "position" | "target" | "subject">): number | undefined {
  if (!view.subject) return undefined;
  const forward = new Vector3(...view.target).sub(new Vector3(...view.position));
  if (forward.lengthSq() === 0) return undefined;
  return nearBeforeBox(view.position, forward.normalize(), view.target, view.subject);
}

function withNear(pose: CameraPose, view: CameraView): CameraPose {
  const near = nearForView(view);
  return near === undefined ? pose : { ...pose, near };
}

export function poseForView(view: CameraView, aspect: number): CameraPose {
  return withNear(
    {
      position: view.position,
      target: view.target,
      fov: fitVerticalFov(view, aspect),
    },
    view,
  );
}

/**
 * A vista centrada no espaço livre do palco, entre o cabeçalho e os painéis
 * (ou a gaveta): o campo de visão cabe no retângulo livre, não no
 * canvas inteiro, e a imagem anda até o centro dele. O canvas mostra o resto
 * do quarto por baixo da interface. Sem faixas, é a `poseForView`.
 */
export function poseInStage(
  view: CameraView,
  size: StageSize,
  insets: StageInsets = NO_INSETS,
): CameraPose {
  const free = freeArea(size, insets);
  const freeFov = fitVerticalFov(view, free.width / free.height);
  const fov =
    free.height === size.height
      ? freeFov
      : MathUtils.radToDeg(
          2 * Math.atan(Math.tan(MathUtils.degToRad(freeFov) / 2) * (size.height / free.height)),
        );
  const shift = {
    x: (free.centerX - size.width / 2) / size.width,
    y: (free.centerY - size.height / 2) / size.height,
  };
  return withNear(
    {
      position: view.position,
      target: view.target,
      fov,
      ...(shift.x === 0 && shift.y === 0 ? {} : { shift }),
    },
    view,
  );
}

/** Duração da troca de vista; sem animação quando o sistema pede menos movimento. */
export const VIEW_TRANSITION_MS = 350;

/** Quanto da troca já passou, de 0 a 1, com início e fim suaves. */
export function transitionProgress(elapsedMs: number): number {
  return MathUtils.smoothstep(elapsedMs, 0, VIEW_TRANSITION_MS);
}

/** A troca de vista como transição: a mesma duração e curva de `transitionProgress`. */
export const VIEW_TRANSITION: MotionTiming = {
  durationMs: VIEW_TRANSITION_MS,
  ease: (progress) => transitionProgress(progress * VIEW_TRANSITION_MS),
};

/** Quanto de uma transição já passou, de 0 a 1, na curva dela. */
export function timedProgress(timing: MotionTiming, elapsedMs: number): number {
  return elapsedMs >= timing.durationMs ? 1 : timing.ease(Math.max(0, elapsedMs) / timing.durationMs);
}

const NO_SHIFT: ViewShift = { x: 0, y: 0 };

/** Pose em linha reta entre duas outras; `progress` vai de 0 a 1. */
export function interpolatePose(
  from: CameraPose,
  to: CameraPose,
  progress: number,
): CameraPose {
  const pose: CameraPose = {
    position: lerpVec3(from.position, to.position, progress),
    target: lerpVec3(from.target, to.target, progress),
    fov: MathUtils.lerp(from.fov, to.fov, progress),
  };
  if (from.near !== undefined || to.near !== undefined) {
    pose.near = MathUtils.lerp(from.near ?? CAMERA_NEAR, to.near ?? CAMERA_NEAR, progress);
  }
  if (!from.shift && !to.shift) {
    return pose;
  }
  const [start, end] = [from.shift ?? NO_SHIFT, to.shift ?? NO_SHIFT];
  return {
    ...pose,
    shift: {
      x: MathUtils.lerp(start.x, end.x, progress),
      y: MathUtils.lerp(start.y, end.y, progress),
    },
  };
}

function lerpVec3(from: Vec3, to: Vec3, progress: number): Vec3 {
  return [
    MathUtils.lerp(from[0], to[0], progress),
    MathUtils.lerp(from[1], to[1], progress),
    MathUtils.lerp(from[2], to[2], progress),
  ];
}

/**
 * Põe a câmera na pose: posição, direção, campo de visão e o deslocamento da
 * imagem (sem deslocamento, tira o que houver). O deslocamento vai na matriz
 * de projeção: quem projeta pela câmera (os marcadores) já sai no lugar certo.
 */
export function applyPose(camera: PerspectiveCamera, pose: CameraPose): void {
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  camera.fov = pose.fov;
  camera.near = pose.near ?? CAMERA_NEAR;
  const shift = pose.shift ?? NO_SHIFT;
  if (shift.x === 0 && shift.y === 0) {
    camera.clearViewOffset();
  } else {
    // Em fração do canvas: a largura cheia é o próprio formato, que o three
    // copia para `aspect` (e assim ele não muda).
    const { aspect } = camera;
    camera.setViewOffset(aspect, 1, -shift.x * aspect, -shift.y, aspect, 1);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** Ponto em pixels do canvas, a partir do canto superior esquerdo. */
export interface ScreenPoint {
  x: number;
  y: number;
}

const projected = new Vector3();

/** Projeta um ponto da cena em pixels inteiros do canvas. */
export function projectToScreen(
  point: Vec3,
  camera: Camera,
  size: { width: number; height: number },
): ScreenPoint {
  projected.set(...point).project(camera);
  return {
    x: Math.round(((projected.x + 1) / 2) * size.width),
    y: Math.round(((1 - projected.y) / 2) * size.height),
  };
}
