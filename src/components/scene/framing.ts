import { MathUtils, Matrix4, Vector3 } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import { CAMERA_NEAR, fitVerticalFov, type CameraPose, type CameraView } from "./camera";

/**
 * Faixas da imagem, em pixels, em que as peças não entram: no card, as em
 * que a cena se funde no fundo (`layout.scene.fade`).
 */
export interface FrameInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_FRAME_INSETS: FrameInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Folga entre as peças e a borda da área útil, em fração do lado menor dela. */
export const FRAME_MARGIN = 0.06;

/**
 * O mais perto que a câmera chega do centro das peças, em fração da
 * distância da vista da tela: numa mesa vazia, o quadro não vira um close
 * do tampo.
 */
export const MIN_DISTANCE_RATIO = 0.6;

/** O ponto mais perto fica pelo menos isto à frente da câmera, em metros. */
const MIN_DEPTH = CAMERA_NEAR * 3;

/** A área útil em coordenadas normalizadas (-1 a 1, y para cima), já sem a margem. */
interface NdcArea {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/**
 * Enquadra `subject` (os pontos das peças principais, `framingSubject`) numa
 * imagem de `width × height` pixels: a câmera olha na mesma direção da vista
 * da tela, com o mesmo campo de visão da `poseForView`, e só anda (para a
 * frente, para trás e para os lados) até as peças ocuparem a área útil (a
 * imagem sem `insets`, menos a margem `FRAME_MARGIN`) sem passar dela. A
 * dimensão mais justa encosta na margem; na outra, as peças ficam
 * centradas na área útil por um deslocamento da imagem (`shift`). Nunca
 * chega mais perto que `MIN_DISTANCE_RATIO` da distância da vista. Sem
 * pontos, é a pose da vista.
 */
export function framedPose(
  view: CameraView,
  subject: readonly Vec3[],
  width: number,
  height: number,
  insets: FrameInsets = NO_FRAME_INSETS,
): CameraPose {
  const aspect = width / height;
  const fov = fitVerticalFov(view, aspect);
  if (subject.length === 0) return { position: view.position, target: view.target, fov };

  const tanV = Math.tan(MathUtils.degToRad(fov) / 2);
  const tanH = tanV * aspect;
  const area = ndcArea(width, height, insets);

  // Base da câmera da vista: x para a direita, y para cima, z para trás.
  const basis = new Matrix4().lookAt(
    new Vector3(...view.position),
    new Vector3(...view.target),
    new Vector3(0, 1, 0),
  );
  const axes = [new Vector3(), new Vector3(), new Vector3()] as const;
  basis.extractBasis(...axes);
  const toCamera = (point: Vec3) => {
    const vector = new Vector3(...point);
    return { x: vector.dot(axes[0]), y: vector.dot(axes[1]), z: vector.dot(axes[2]) };
  };
  const points = subject.map(toCamera);
  const center = toCamera(boxCenter(subject));
  const viewDepth = toCamera(view.position).z - center.z;

  // Para cada eixo, a câmera mais perto (z) em que todos os pontos cabem na faixa da área.
  const xs = fitAxis(points.map(({ x, z }) => ({ along: x, z })), area.left, area.right, tanH);
  const ys = fitAxis(points.map(({ y, z }) => ({ along: y, z })), area.bottom, area.top, tanV);
  const nearest = Math.max(...points.map((point) => point.z)) + MIN_DEPTH;
  const z = Math.max(xs.minZ, ys.minZ, center.z + MIN_DISTANCE_RATIO * viewDepth, nearest);
  const camera = { x: xs.middle(z), y: ys.middle(z), z };

  const position = axes[0]
    .clone()
    .multiplyScalar(camera.x)
    .addScaledVector(axes[1], camera.y)
    .addScaledVector(axes[2], camera.z);
  const target = position.clone().addScaledVector(axes[2], -(camera.z - center.z));

  // Centra as peças na área útil: deslocamento da imagem, em fração dela.
  const projected = points.map((point) => {
    const depth = camera.z - point.z;
    return { x: (point.x - camera.x) / (depth * tanH), y: (point.y - camera.y) / (depth * tanV) };
  });
  const shift = {
    x: ((area.left + area.right) / 2 - midOf(projected.map((point) => point.x))) / 2,
    y: -((area.bottom + area.top) / 2 - midOf(projected.map((point) => point.y))) / 2,
  };
  return {
    position: position.toArray(),
    target: target.toArray(),
    fov,
    ...(shift.x === 0 && shift.y === 0 ? {} : { shift }),
  };
}

/**
 * Num eixo da câmera, o ponto está dentro da faixa [low, high] (em
 * coordenadas normalizadas) quando `low·tan·d ≤ along − c ≤ high·tan·d`,
 * com `d = z − point.z` a profundidade dele. Isso dá, para cada `z`, um
 * intervalo de posições `c` da câmera no eixo, que só existe a partir de
 * `minZ`.
 */
function fitAxis(
  points: readonly { along: number; z: number }[],
  low: number,
  high: number,
  tan: number,
): { minZ: number; middle: (z: number) => number } {
  const upper = Math.max(...points.map((point) => point.along + high * tan * point.z));
  const lower = Math.min(...points.map((point) => point.along + low * tan * point.z));
  return {
    minZ: (upper - lower) / ((high - low) * tan),
    middle: (z) => (upper - high * tan * z + (lower - low * tan * z)) / 2,
  };
}

function ndcArea(width: number, height: number, insets: FrameInsets): NdcArea {
  const usefulWidth = width - insets.left - insets.right;
  const usefulHeight = height - insets.top - insets.bottom;
  if (usefulWidth <= 0 || usefulHeight <= 0) {
    throw new Error("As faixas do card não deixam área para a cena.");
  }
  const margin = FRAME_MARGIN * Math.min(usefulWidth, usefulHeight);
  return {
    left: (2 * (insets.left + margin)) / width - 1,
    right: 1 - (2 * (insets.right + margin)) / width,
    top: 1 - (2 * (insets.top + margin)) / height,
    bottom: (2 * (insets.bottom + margin)) / height - 1,
  };
}

function boxCenter(points: readonly Vec3[]): Vec3 {
  const mid = (index: 0 | 1 | 2) => midOf(points.map((point) => point[index]));
  return [mid(0), mid(1), mid(2)];
}

function midOf(values: readonly number[]): number {
  return (Math.min(...values) + Math.max(...values)) / 2;
}
