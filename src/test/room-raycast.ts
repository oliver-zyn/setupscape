// Só para testes: as superfícies do quarto como malhas do three e os raios
// da câmera contra elas, para conferir o que a câmera mostra sem usar a
// conta que a própria câmera faz (`free-camera.ts`).
import { Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Vector2, Vector3 } from "three";
import { applyPose, CAMERA_FAR, CAMERA_NEAR, type CameraPose } from "@/components/scene/camera";
import { ROOM_PATCHES, SURROUND_PATCHES, type RoomPatch } from "@/lib/scene/room-surfaces";
import type { StageSize } from "@/lib/ui/stage-insets";

/** Pontos de amostra por lado da grade, das bordas ao centro do quadro. */
export const GRID = 17;

export function patchMesh({ position, rotation, size: [width, height] }: RoomPatch): Mesh {
  // Só a face da frente, como na cena: um plano virado ao contrário não cobre nada.
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial());
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.updateMatrixWorld();
  return mesh;
}

export const ROOM_ONLY = ROOM_PATCHES.map(patchMesh);
export const ROOM_AND_SURROUND = [...ROOM_PATCHES, ...SURROUND_PATCHES].map(patchMesh);

/** Câmera como a `FreeCamera` monta: a pose com o deslocamento e o plano de corte, no formato do canvas. */
export function cameraAt(pose: CameraPose, size: StageSize): PerspectiveCamera {
  const camera = new PerspectiveCamera(50, size.width / size.height, CAMERA_NEAR, CAMERA_FAR);
  applyPose(camera, pose);
  return camera;
}

/**
 * Pontos do quadro (em coordenadas normalizadas) cujo raio não acerta
 * superfície nenhuma, ou acerta antes do plano de corte da frente (a parede
 * cortada deixa ver o fundo branco de fora do quarto).
 */
export function uncoveredPoints(camera: PerspectiveCamera, surfaces: readonly Mesh[]): Vector2[] {
  const raycaster = new Raycaster();
  raycaster.near = 0;
  raycaster.far = CAMERA_FAR;
  const forward = camera.getWorldDirection(new Vector3());
  const missed: Vector2[] = [];
  for (let row = 0; row < GRID; row += 1) {
    for (let column = 0; column < GRID; column += 1) {
      const point = new Vector2((column / (GRID - 1)) * 2 - 1, (row / (GRID - 1)) * 2 - 1);
      raycaster.setFromCamera(point, camera);
      const [hit] = raycaster.intersectObjects([...surfaces], false);
      if (!hit || hit.distance * raycaster.ray.direction.dot(forward) < camera.near) {
        missed.push(point);
      }
    }
  }
  return missed;
}
