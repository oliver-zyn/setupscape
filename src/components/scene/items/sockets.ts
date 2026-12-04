import { Vector3, type Object3D } from "three";
import type { Vec3 } from "@/lib/scene/anchors";

/**
 * Onde fica o empty `name` no modelo `root` depois da escala `hostScale`, em
 * relação à origem do modelo. Quem se prende ali fica fora do modelo
 * escalado, então não herda a escala dele. `null` se o empty não existe.
 */
export function findSocketPosition(
  root: Object3D,
  name: string,
  hostScale: Vec3,
): Vec3 | null {
  const socket = root.getObjectByName(name);
  if (!socket) {
    return null;
  }
  root.updateWorldMatrix(true, true);
  const local = root.worldToLocal(socket.getWorldPosition(new Vector3()));
  return [local.x * hostScale[0], local.y * hostScale[1], local.z * hostScale[2]];
}
