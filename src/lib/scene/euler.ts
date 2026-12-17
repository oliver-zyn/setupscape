import type { EulerTuple } from "@/lib/models/interior-models";
import type { Vec3 } from "./anchors";

/*
 * O giro de um ponto por um Euler, na convenção do three.js (`applyEuler`),
 * sem o three: a montagem do interior do PC entra no JavaScript inicial do
 * editor (os grupos montam a cena para saber o que cabe), e o three não.
 */

type Turn = (point: Vec3, angle: number) => Vec3;

const aroundX: Turn = ([x, y, z], angle) => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x, y * cos - z * sin, y * sin + z * cos];
};

const aroundY: Turn = ([x, y, z], angle) => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos + z * sin, y, z * cos - x * sin];
};

const aroundZ: Turn = ([x, y, z], angle) => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos - y * sin, x * sin + y * cos, z];
};

/**
 * O ponto girado pelo Euler. Na ordem "XYZ" do three.js, a matriz é
 * Rx · Ry · Rz: o ponto gira primeiro em Z, depois em Y e por fim em X. Na
 * "ZYX", o contrário. Uma ordem nova no `EulerTuple` precisa de um caso aqui
 * (o `never` reprova no typecheck).
 */
export function rotateByEuler(point: Vec3, [x, y, z, order]: EulerTuple): Vec3 {
  switch (order) {
    case "XYZ":
      return aroundX(aroundY(aroundZ(point, z), y), x);
    case "ZYX":
      return aroundZ(aroundY(aroundX(point, x), y), z);
    default: {
      const unknown: never = order;
      throw new Error(`ordem de Euler sem giro: ${String(unknown)}`);
    }
  }
}
