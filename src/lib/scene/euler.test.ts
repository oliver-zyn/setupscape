import { Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { INTERIOR_TURNS, type EulerTuple } from "@/lib/models/interior-models";
import type { Vec3 } from "./anchors";
import { rotateByEuler } from "./euler";

function withThree(point: Vec3, [x, y, z, order]: EulerTuple): Vec3 {
  const result = new Vector3(...point).applyEuler(new Euler(x, y, z, order));
  return [result.x, result.y, result.z];
}

const POINTS: readonly Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0.12, -0.034, 0.25],
  [-0.4, 0.7, -0.05],
];

function expectClose([x, y, z]: Vec3, [ex, ey, ez]: Vec3) {
  expect(x).toBeCloseTo(ex, 12);
  expect(y).toBeCloseTo(ey, 12);
  expect(z).toBeCloseTo(ez, 12);
}

describe("rotateByEuler", () => {
  it("gira como o applyEuler do three.js nos giros do interior", () => {
    for (const turn of Object.values(INTERIOR_TURNS)) {
      for (const point of POINTS) expectClose(rotateByEuler(point, turn), withThree(point, turn));
    }
  });

  it("gira como o applyEuler do three.js em ângulos quaisquer, nas duas ordens", () => {
    const angles = [-2.9, -1.1, -0.3, 0, 0.45, 1.3, 2.2];
    for (const order of ["XYZ", "ZYX"] as const) {
      for (const x of angles) {
        for (const y of angles) {
          const z = (x * y) % Math.PI;
          const turn: EulerTuple = [x, y, z, order];
          for (const point of POINTS) expectClose(rotateByEuler(point, turn), withThree(point, turn));
        }
      }
    }
  });
});
