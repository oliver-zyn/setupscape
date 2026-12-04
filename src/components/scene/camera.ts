import {
  MathUtils,
  Vector3,
  type Camera,
  type PerspectiveCamera,
} from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import type { DeskModelId } from "@/lib/scene/desks";

export type CameraViewId = "frontal" | "tres_quartos";

export interface CameraView {
  id: CameraViewId;
  /** Texto do botão que escolhe a vista. */
  label: string;
  /** Complemento lido só pelo leitor de tela, quando o rótulo é abreviado. */
  spokenHint?: string;
  position: Vec3;
  target: Vec3;
  /** Campo de visão vertical em telas largas, em graus. */
  fov: number;
  /** Campo de visão horizontal que a vista precisa mostrar, em graus. */
  minHorizontalFov: number;
}

/**
 * As duas vistas fixas. A frontal olha reto para a parede de fundo, alta o
 * bastante para ver a tela do monitor por cima do encosto da cadeira (1,25 m)
 * e com o pôster inteiro no quadro; fica 6 cm à esquerda do centro da mesa
 * para equilibrar a planta, no chão à esquerda. A 3/4 vem da frente e da
 * direita, os lados abertos do quarto.
 */
export const CAMERA_VIEWS: Readonly<Record<CameraViewId, CameraView>> = {
  frontal: {
    id: "frontal",
    label: "Frente",
    position: [-0.06, 2.15, 3.3],
    target: [-0.06, 0.95, -0.05],
    fov: 42,
    minHorizontalFov: 31,
  },
  tres_quartos: {
    id: "tres_quartos",
    label: "3/4",
    spokenHint: "três quartos",
    position: [2.1, 1.8, 2.75],
    target: [-0.08, 0.74, 0.12],
    fov: 40,
    minHorizontalFov: 34,
  },
};

/**
 * Frontal das mesas de 160 cm: em tela estreita (celular, tablet em pé), a
 * planta encostava na borda direita; em tela larga, é a frontal de sempre.
 */
const NARROW_FRONTAL: CameraView = { ...CAMERA_VIEWS.frontal, minHorizontalFov: 36 };

/**
 * Vistas próprias das mesas de 160 cm. Na 3/4 de sempre, a cadeira, à frente
 * do centro, tapava o que fica à esquerda na frente. Na 160, a câmera sobe
 * 60 cm e vai um pouco para a direita: a luminária aparece inteira por cima
 * do encosto. Na L, a câmera vem mais pela frente (cerca de 17° da frontal,
 * contra 40° da 3/4 de sempre), mais alta, e mira à esquerda: o braço e a
 * luminária aparecem ao lado da cadeira. As outras mesas usam `CAMERA_VIEWS`,
 * sem mudança.
 */
const DESK_VIEWS: Readonly<Partial<Record<DeskModelId, Partial<Record<CameraViewId, CameraView>>>>> = {
  desk_160: {
    frontal: NARROW_FRONTAL,
    tres_quartos: { ...CAMERA_VIEWS.tres_quartos, position: [2.5, 2.4, 2.9], target: [-0.15, 0.74, 0.1] },
  },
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

/** A vista para a mesa da cena: a mesma vista (o mesmo objeto) entre montagens. */
export function cameraViewFor(id: CameraViewId, desk: DeskModelId): CameraView {
  return DESK_VIEWS[desk]?.[id] ?? CAMERA_VIEWS[id];
}

/**
 * Planos de corte da câmera, em metros. O de trás fica além de tudo o que as
 * vistas alcançam, inclusive a continuação do quarto (`SURROUND_PATCHES`).
 */
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 30;

/** Ordem dos botões de troca. */
export const CAMERA_VIEW_IDS: readonly CameraViewId[] = ["frontal", "tres_quartos"];

export const DEFAULT_CAMERA_VIEW: CameraViewId = "tres_quartos";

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

/** Onde a câmera está num quadro: a vista já ajustada ao formato do canvas. */
export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Campo de visão vertical, em graus. */
  fov: number;
}

export function poseForView(view: CameraView, aspect: number): CameraPose {
  return {
    position: view.position,
    target: view.target,
    fov: fitVerticalFov(view, aspect),
  };
}

/** Duração da troca de vista; sem animação quando o sistema pede menos movimento. */
export const VIEW_TRANSITION_MS = 350;

/** Quanto da troca já passou, de 0 a 1, com início e fim suaves. */
export function transitionProgress(elapsedMs: number): number {
  return MathUtils.smoothstep(elapsedMs, 0, VIEW_TRANSITION_MS);
}

/** Pose em linha reta entre duas outras; `progress` vai de 0 a 1. */
export function interpolatePose(
  from: CameraPose,
  to: CameraPose,
  progress: number,
): CameraPose {
  return {
    position: lerpVec3(from.position, to.position, progress),
    target: lerpVec3(from.target, to.target, progress),
    fov: MathUtils.lerp(from.fov, to.fov, progress),
  };
}

function lerpVec3(from: Vec3, to: Vec3, progress: number): Vec3 {
  return [
    MathUtils.lerp(from[0], to[0], progress),
    MathUtils.lerp(from[1], to[1], progress),
    MathUtils.lerp(from[2], to[2], progress),
  ];
}

/** Põe a câmera na pose: posição, direção e campo de visão. */
export function applyPose(camera: PerspectiveCamera, pose: CameraPose): void {
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  camera.fov = pose.fov;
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
