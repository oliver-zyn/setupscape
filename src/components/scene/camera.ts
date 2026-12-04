import { MathUtils, Vector3, type Camera } from "three";
import type { Vec3 } from "@/lib/scene/anchors";

export interface CameraView {
  position: Vec3;
  target: Vec3;
  /** Campo de visão vertical em telas largas, em graus. */
  fov: number;
  /** Campo de visão horizontal que a vista precisa mostrar, em graus. */
  minHorizontalFov: number;
}

/** Vista 3/4 provisória: da frente e da direita, enquadrando mesa e cadeira. */
export const THREE_QUARTER_VIEW: CameraView = {
  position: [2.1, 1.8, 2.75],
  target: [-0.08, 0.74, 0.12],
  fov: 40,
  minHorizontalFov: 34,
};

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
