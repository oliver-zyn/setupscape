import { MathUtils, Vector3 } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import { sizeOf, type AssembledItem } from "@/lib/scene/assembly-body";
import { deskSolids, type SolidBox } from "@/lib/scene/desk-solids";
import type { DeskModelId } from "@/lib/scene/desks";
import { itemBox } from "@/lib/scene/framing-subject";
import type { CameraView } from "./camera";
import { MIN_ZOOM_DISTANCE, orbitOfView, outsideSolids, viewInRoom, type CameraLimits } from "./free-camera";
import { itemBoxes } from "./markers";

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

/** A caixa (ou, na cadeira, o assento e o encosto) de uma peça da cena. */
function pieceSolids(item: AssembledItem): SolidBox[] {
  return item.body.kind === "model" && item.body.model.category === "chair" ? itemBoxes(item) : [itemBox(item)];
}

/**
 * As peças em que a câmera do interior não entra: a mesa (tampo, pernas e
 * gaveteiro) e as outras peças da cena. O gabinete fica de fora (o lado do
 * vidro e o plano de corte cuidam dele), e também uma caixa que o envolva.
 */
export function interiorObstacles(
  pc: AssembledItem,
  items: readonly AssembledItem[],
  desk: DeskModelId,
  mirroredDesk: boolean,
): SolidBox[] {
  const { center } = caseFrame(interiorSubjectOf(pc));
  const point = [center.x, center.y, center.z];
  const holdsCase = ({ min, max }: SolidBox) => point.every((value, axis) => value >= min[axis]! && value <= max[axis]!);
  const pieces = items.filter((item) => item.key !== pc.key).flatMap(pieceSolids);
  return [...deskSolids(desk, mirroredDesk), ...pieces].filter((solid) => !holdsCase(solid));
}

/*
 * A câmera do "Ver por dentro": de frente para a lateral do vidro do
 * gabinete (a -X dele, que o espelhamento leva para +X), um pouco vinda da
 * frente e de cima, perto o bastante para o gabinete encher o palco. É a
 * mesma câmera livre da vista principal (`free-camera.ts`), com os limites
 * do quarto e mais os do gabinete (`interiorLimits`): a pessoa gira só um
 * pouco em volta dele, sem sair do lado do vidro nem descer abaixo do piso.
 */

/** Quanto a vista vem da frente do gabinete e de cima, em radianos. */
const BASE_YAW = MathUtils.degToRad(24);
const BASE_PITCH = MathUtils.degToRad(14);
/** Campo de visão vertical e a folga em volta do gabinete no quadro. */
const FOV = 38;
const MARGIN = 1.3;

/**
 * Até onde a pessoa gira, a partir da vista de entrada, em radianos: para
 * a frente (+) ou para trás (-) do gabinete e para cima (+) ou para baixo
 * (-), sem passar para trás dele nem para baixo do piso.
 */
export const INTERIOR_TURN = {
  yaw: [-0.55, 0.6],
  pitch: [-0.35, 0.55],
} as const;

/** O zoom para longe vai até esta parte da distância da vista de entrada. */
export const INTERIOR_FAR_ZOOM = 1.3;

/** Folga da câmera ao plano do vidro: ela nunca entra no gabinete. */
const GLASS_CLEARANCE = 0.02;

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

/** O lado do vidro e a frente do gabinete, no mundo. */
function caseFrame(item: InteriorSubject) {
  const [width, height, depth] = item.size;
  return {
    center: toWorld(item, [0, height / 2, 0]),
    glass: directionToWorld(item, [-1, 0, 0]),
    front: directionToWorld(item, [0, 0, 1]),
    axes: [
      tuple(directionToWorld(item, [width / 2, 0, 0])),
      [0, height / 2, 0],
      tuple(directionToWorld(item, [0, 0, depth / 2])),
    ] as const satisfies readonly [Vec3, Vec3, Vec3],
  };
}

/** A direção horizontal que vem do vidro girada `turn` para a frente do gabinete. */
function horizontalAt(glass: Vector3, front: Vector3, turn: number): Vector3 {
  return glass.clone().multiplyScalar(Math.cos(turn)).add(front.clone().multiplyScalar(Math.sin(turn)));
}

/**
 * A vista de entrada no interior do gabinete montado (o item do PC). O
 * alvo é o centro do gabinete; a câmera fica do lado do vidro, na distância
 * que mostra o gabinete inteiro com folga. Se ali ela ficaria fora do
 * quarto (o gabinete perto da parede) ou dentro de uma peça (`obstacles`),
 * chega mais perto e o campo de visão abre (`viewInRoom`). A caixa do
 * gabinete vai em `subject`: o plano de corte da frente fica logo antes dela.
 */
export function interiorCameraView(item: InteriorSubject, obstacles: readonly SolidBox[] = []): CameraView {
  const [, height, depth] = item.size;
  const { center, glass, front, axes } = caseFrame(item);
  const direction = horizontalAt(glass, front, BASE_YAW)
    .multiplyScalar(Math.cos(BASE_PITCH))
    .add(new Vector3(0, Math.sin(BASE_PITCH), 0))
    .normalize();
  const halfFov = MathUtils.degToRad(FOV) / 2;
  const distance = (Math.max(height, depth) * MARGIN) / 2 / Math.tan(halfFov);
  const position = center.clone().add(direction.multiplyScalar(distance));
  const minHorizontalFov = MathUtils.radToDeg(2 * Math.atan((depth * MARGIN) / 2 / distance));
  const view: CameraView = {
    id: "interior",
    label: "Por dentro",
    position: tuple(position),
    target: tuple(center),
    fov: FOV,
    minHorizontalFov,
    subject: axes,
  };
  return viewInRoom(view, obstacles, MIN_ZOOM_DISTANCE);
}

/**
 * Os limites da câmera no interior, além dos do quarto: o giro de
 * `INTERIOR_TURN` em volta da vista de entrada, a câmera sempre do lado de
 * fora do vidro e fora das peças (`obstacles`), o zoom de 35 cm do ponto
 * apontado até um pouco além da entrada, e o plano de corte da frente logo
 * antes do gabinete.
 */
export function interiorLimits(item: InteriorSubject, view: CameraView, obstacles: readonly SolidBox[] = []): CameraLimits {
  const [width] = item.size;
  const { center, glass, front, axes } = caseFrame(item);
  const azimuth = (turn: number) => {
    const horizontal = horizontalAt(glass, front, turn);
    return Math.atan2(horizontal.x, horizontal.z);
  };
  const base = azimuth(BASE_YAW);
  const ends = INTERIOR_TURN.yaw.map((turn) => base + Math.atan2(Math.sin(azimuth(BASE_YAW + turn) - base), Math.cos(azimuth(BASE_YAW + turn) - base)));
  return {
    distance: [MIN_ZOOM_DISTANCE, orbitOfView(view).distance * INTERIOR_FAR_ZOOM],
    pitch: [BASE_PITCH + INTERIOR_TURN.pitch[0], BASE_PITCH + INTERIOR_TURN.pitch[1]],
    yaw: [Math.min(...ends), Math.max(...ends)],
    side: { point: tuple(center.clone().addScaledVector(glass, width / 2 + GLASS_CLEARANCE)), normal: tuple(glass) },
    subject: { center: tuple(center), axes },
    // Uma peça de que a entrada não conseguiu sair não conta: a câmera não fica presa nela.
    obstacles: obstacles.filter((solid) => outsideSolids(view.position, [solid])),
  };
}
