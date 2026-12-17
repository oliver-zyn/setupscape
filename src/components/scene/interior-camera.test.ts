import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CAMERA_NEAR, interpolatePose, nearForView, poseForView } from "./camera";
import {
  clampOrbit,
  INTERIOR_ORBIT,
  interiorCameraView,
  NO_ORBIT,
  orbitByDrag,
  orbitByKey,
  orbitByZoom,
  wheelScale,
  type InteriorSubject,
} from "./interior-camera";

/** Um gabinete torre média na mesa, espelhado como na cena: o vidro fica em +X do mundo. */
const CASE: InteriorSubject = { position: [0.4, 0.75, -0.1], rotationY: 0, mirrorX: true, size: [0.21, 0.45, 0.45] };

function offsetOf(subject: InteriorSubject, orbit = NO_ORBIT): Vector3 {
  const view = interiorCameraView(subject, orbit);
  return new Vector3(...view.position).sub(new Vector3(...view.target));
}

describe("interiorCameraView", () => {
  it("mira o centro do gabinete, do lado do vidro, um pouco vinda da frente e de cima", () => {
    const view = interiorCameraView(CASE);
    expect(view.id).toBe("interior");
    expect(view.target[0]).toBeCloseTo(0.4);
    expect(view.target[1]).toBeCloseTo(0.75 + 0.225);
    expect(view.target[2]).toBeCloseTo(-0.1);
    const offset = offsetOf(CASE);
    expect(offset.x).toBeGreaterThan(0);
    expect(offset.z).toBeGreaterThan(0);
    expect(offset.y).toBeGreaterThan(0);
    expect(offset.x).toBeGreaterThan(offset.z);
  });

  it("sem espelhamento, o vidro fica em -X", () => {
    expect(offsetOf({ ...CASE, mirrorX: false }).x).toBeLessThan(0);
  });

  it("acompanha o giro do gabinete", () => {
    const turned = offsetOf({ ...CASE, rotationY: Math.PI / 2 });
    const straight = offsetOf(CASE);
    expect(turned.x).toBeCloseTo(straight.z);
    expect(turned.z).toBeCloseTo(-straight.x);
  });

  it("afasta para o gabinete maior caber", () => {
    const big = offsetOf({ ...CASE, size: [0.24, 0.55, 0.52] });
    expect(big.length()).toBeGreaterThan(offsetOf(CASE).length());
  });

  it("a órbita gira para a frente e para cima, e o zoom aproxima", () => {
    const base = offsetOf(CASE);
    const front = offsetOf(CASE, { ...NO_ORBIT, yaw: 0.4 });
    expect(front.z / front.x).toBeGreaterThan(base.z / base.x);
    const up = offsetOf(CASE, { ...NO_ORBIT, pitch: 0.4 });
    expect(up.y / up.length()).toBeGreaterThan(base.y / base.length());
    const close = offsetOf(CASE, { ...NO_ORBIT, zoom: 0.7 });
    expect(close.length()).toBeCloseTo(base.length() * 0.7);
  });

  it("nem no limite da órbita a câmera passa para trás do vidro", () => {
    for (const yaw of INTERIOR_ORBIT.yaw) {
      for (const pitch of INTERIOR_ORBIT.pitch) {
        const offset = offsetOf(CASE, { yaw, pitch, zoom: 1 });
        expect(offset.x).toBeGreaterThan(0);
        expect(offset.y).toBeGreaterThan(-0.2);
      }
    }
  });

  it("o plano de corte da frente fica antes do gabinete e depois do que está entre ele e a câmera", () => {
    const view = interiorCameraView(CASE);
    const near = nearForView(view);
    expect(near).toBeDefined();
    const distance = offsetOf(CASE).length();
    expect(near!).toBeLessThan(distance - 0.21 / 2);
    expect(near!).toBeGreaterThan(CAMERA_NEAR);
    expect(poseForView(view, 16 / 9).near).toBe(near);
  });
});

describe("órbita do interior", () => {
  it("fica nos limites", () => {
    expect(clampOrbit({ yaw: 9, pitch: -9, zoom: 0.01 })).toEqual({
      yaw: INTERIOR_ORBIT.yaw[1],
      pitch: INTERIOR_ORBIT.pitch[0],
      zoom: INTERIOR_ORBIT.zoom[0],
    });
  });

  it("as setas giram, + e - aproximam e afastam, outras teclas não mexem", () => {
    expect(orbitByKey(NO_ORBIT, "ArrowLeft")!.yaw).toBeLessThan(0);
    expect(orbitByKey(NO_ORBIT, "ArrowRight")!.yaw).toBeGreaterThan(0);
    expect(orbitByKey(NO_ORBIT, "ArrowUp")!.pitch).toBeGreaterThan(0);
    expect(orbitByKey(NO_ORBIT, "ArrowDown")!.pitch).toBeLessThan(0);
    expect(orbitByKey(NO_ORBIT, "+")!.zoom).toBeLessThan(1);
    expect(orbitByKey(NO_ORBIT, "=")!.zoom).toBeLessThan(1);
    expect(orbitByKey(NO_ORBIT, "-")!.zoom).toBeGreaterThan(1);
    expect(orbitByKey(NO_ORBIT, "a")).toBeNull();
  });

  it("arrastar para a esquerda traz a frente; para baixo sobe a câmera", () => {
    expect(orbitByDrag(NO_ORBIT, -50, 0).yaw).toBeGreaterThan(0);
    expect(orbitByDrag(NO_ORBIT, 0, 50).pitch).toBeGreaterThan(0);
    expect(orbitByDrag(NO_ORBIT, -1e6, 1e6)).toEqual({
      yaw: INTERIOR_ORBIT.yaw[1],
      pitch: INTERIOR_ORBIT.pitch[1],
      zoom: 1,
    });
  });

  it("a roda para baixo afasta e a pinça aberta aproxima", () => {
    expect(orbitByZoom(NO_ORBIT, wheelScale(100)).zoom).toBeGreaterThan(1);
    expect(orbitByZoom(NO_ORBIT, wheelScale(-100)).zoom).toBeLessThan(1);
    expect(orbitByZoom(NO_ORBIT, 1.2).zoom).toBeCloseTo(1 / 1.2);
  });
});

describe("transição para o interior", () => {
  it("o plano de corte anda junto com a câmera e volta ao padrão", () => {
    const view = interiorCameraView(CASE);
    const inside = poseForView(view, 16 / 9);
    const outside = { ...inside, near: undefined };
    expect(interpolatePose(outside, inside, 0.5).near).toBeCloseTo((CAMERA_NEAR + inside.near!) / 2);
    expect(interpolatePose(inside, outside, 1).near).toBeCloseTo(CAMERA_NEAR);
    expect(interpolatePose(outside, outside, 0.5).near).toBeUndefined();
  });
});
