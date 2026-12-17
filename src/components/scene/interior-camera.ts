import { MathUtils, Vector3 } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import { sizeOf, type AssembledItem } from "@/lib/scene/assembly-body";
import type { CameraView } from "./camera";

/** O gabinete que a câmera do interior mostra: onde ele está, o giro, o espelhamento e as medidas. */
export interface InteriorSubject {
  position: Vec3;
  rotationY: number;
  mirrorX: boolean;
  size: Vec3;
}

/** O gabinete montado como assunto da câmera do interior. */
export function interiorSubjectOf(item: AssembledItem): InteriorSubject {
  return { position: item.position, rotationY: item.rotationY, mirrorX: item.mirrorX, size: sizeOf(item.body) };
}

/*
 * A câmera do "Ver por dentro": de frente para a lateral do vidro do
 * gabinete (a -X dele, que o espelhamento leva para +X), um pouco vinda da
 * frente e de cima, perto o bastante para o gabinete encher o palco. A
 * pessoa gira em volta dele só um pouco (`INTERIOR_ORBIT`), sem sair do lado
 * do vidro.
 */

/** Quanto a vista vem da frente do gabinete e de cima, em radianos. */
const BASE_YAW = MathUtils.degToRad(24);
const BASE_PITCH = MathUtils.degToRad(14);
/** Campo de visão vertical e a folga em volta do gabinete no quadro. */
const FOV = 38;
const MARGIN = 1.3;

/** O giro da pessoa em volta do gabinete, somado à vista base. */
export interface InteriorOrbit {
  /** Para a frente (+) ou para trás (-) do gabinete, em radianos. */
  yaw: number;
  /** Para cima (+) ou para baixo (-), em radianos. */
  pitch: number;
  /** Distância sobre a da vista base: menor, mais perto. */
  zoom: number;
}

export const NO_ORBIT: InteriorOrbit = { yaw: 0, pitch: 0, zoom: 1 };

/** Até onde a órbita vai: sem passar para trás do gabinete nem para baixo do piso. */
export const INTERIOR_ORBIT = {
  yaw: [-0.55, 0.6],
  pitch: [-0.35, 0.55],
  zoom: [0.6, 1.3],
} as const;

/** A órbita dentro dos limites (`INTERIOR_ORBIT`). */
export function clampOrbit({ yaw, pitch, zoom }: InteriorOrbit): InteriorOrbit {
  return {
    yaw: MathUtils.clamp(yaw, ...INTERIOR_ORBIT.yaw),
    pitch: MathUtils.clamp(pitch, ...INTERIOR_ORBIT.pitch),
    zoom: MathUtils.clamp(zoom, ...INTERIOR_ORBIT.zoom),
  };
}

/** Um ponto do sistema do gabinete no mundo: espelhado, girado e posto no lugar da peça. */
function toWorld(item: InteriorSubject, [x, y, z]: Vec3): Vector3 {
  const local = new Vector3(item.mirrorX ? -x : x, y, z);
  return local.applyAxisAngle(UP, item.rotationY).add(new Vector3(...item.position));
}

/** Uma direção do sistema do gabinete no mundo (sem a posição). */
function directionToWorld(item: InteriorSubject, [x, y, z]: Vec3): Vector3 {
  return new Vector3(item.mirrorX ? -x : x, y, z).applyAxisAngle(UP, item.rotationY);
}

const UP = new Vector3(0, 1, 0);

function tuple(vector: Vector3): Vec3 {
  return [vector.x, vector.y, vector.z];
}

/**
 * A vista do interior do gabinete montado (o item do PC), com a órbita da
 * pessoa. O alvo é o centro do gabinete; a câmera fica do lado do vidro, na
 * distância que mostra o gabinete inteiro com folga. A caixa do gabinete vai
 * em `subject`: o plano de corte da frente fica logo antes dela.
 */
export function interiorCameraView(item: InteriorSubject, orbit: InteriorOrbit = NO_ORBIT): CameraView {
  const [width, height, depth] = item.size;
  const target = toWorld(item, [0, height / 2, 0]);
  const glass = directionToWorld(item, [-1, 0, 0]);
  const front = directionToWorld(item, [0, 0, 1]);
  const { yaw, pitch, zoom } = clampOrbit(orbit);
  const turn = BASE_YAW + yaw;
  const rise = BASE_PITCH + pitch;
  const horizontal = glass.clone().multiplyScalar(Math.cos(turn)).add(front.clone().multiplyScalar(Math.sin(turn)));
  const direction = horizontal.multiplyScalar(Math.cos(rise)).add(new Vector3(0, Math.sin(rise), 0)).normalize();
  const halfFov = MathUtils.degToRad(FOV) / 2;
  const distance = ((Math.max(height, depth) * MARGIN) / 2 / Math.tan(halfFov)) * zoom;
  const position = target.clone().add(direction.multiplyScalar(distance));
  const minHorizontalFov = MathUtils.radToDeg(2 * Math.atan((depth * MARGIN) / 2 / (distance / zoom)));
  return {
    id: "interior",
    label: "Por dentro",
    position: tuple(position),
    target: tuple(target),
    fov: FOV,
    minHorizontalFov,
    subject: [
      tuple(directionToWorld(item, [width / 2, 0, 0])),
      [0, height / 2, 0],
      tuple(directionToWorld(item, [0, 0, depth / 2])),
    ],
  };
}

/** Passos do teclado: setas giram, + e - aproximam. */
export const ORBIT_KEY_STEP = { yaw: 0.12, pitch: 0.1, zoom: 0.9 } as const;

/** A órbita depois de uma tecla; `null` se a tecla não mexe nela. */
export function orbitByKey(orbit: InteriorOrbit, key: string): InteriorOrbit | null {
  switch (key) {
    case "ArrowLeft":
      return clampOrbit({ ...orbit, yaw: orbit.yaw - ORBIT_KEY_STEP.yaw });
    case "ArrowRight":
      return clampOrbit({ ...orbit, yaw: orbit.yaw + ORBIT_KEY_STEP.yaw });
    case "ArrowUp":
      return clampOrbit({ ...orbit, pitch: orbit.pitch + ORBIT_KEY_STEP.pitch });
    case "ArrowDown":
      return clampOrbit({ ...orbit, pitch: orbit.pitch - ORBIT_KEY_STEP.pitch });
    case "+":
    case "=":
      return clampOrbit({ ...orbit, zoom: orbit.zoom * ORBIT_KEY_STEP.zoom });
    case "-":
      return clampOrbit({ ...orbit, zoom: orbit.zoom / ORBIT_KEY_STEP.zoom });
    default:
      return null;
  }
}

/** Quanto um arrasto de 1 px gira (horizontal e vertical). */
const DRAG_RADIANS = { yaw: 0.008, pitch: 0.006 } as const;

/** A órbita depois de arrastar `dx`, `dy` pixels: para a esquerda traz a frente do gabinete. */
export function orbitByDrag(orbit: InteriorOrbit, dx: number, dy: number): InteriorOrbit {
  return clampOrbit({ ...orbit, yaw: orbit.yaw - dx * DRAG_RADIANS.yaw, pitch: orbit.pitch + dy * DRAG_RADIANS.pitch });
}

/** A órbita depois da roda (`deltaY` > 0 afasta) ou da pinça (`scale` > 1 aproxima). */
export function orbitByZoom(orbit: InteriorOrbit, scale: number): InteriorOrbit {
  return clampOrbit({ ...orbit, zoom: orbit.zoom / scale });
}

export function wheelScale(deltaY: number): number {
  return Math.exp(-deltaY * 0.0015);
}
