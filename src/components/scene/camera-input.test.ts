import { describe, expect, it } from "vitest";
import { cameraKeyMove, DRAG_RADIANS, dragTurn, KEY_STEP, pinchZoom, wheelZoom } from "./camera-input";

describe("arrastar", () => {
  it("para a direita, a cena vai junto (o azimute da câmera diminui); para baixo, a câmera sobe", () => {
    expect(dragTurn(10, 0).yaw).toBeCloseTo(-10 * DRAG_RADIANS.yaw);
    expect(dragTurn(-10, 0).yaw).toBeGreaterThan(0);
    expect(dragTurn(0, 10).pitch).toBeCloseTo(10 * DRAG_RADIANS.pitch);
    expect(dragTurn(0, -10).pitch).toBeLessThan(0);
  });
});

describe("teclado", () => {
  it("as setas giram como o arrasto na mesma direção; para cima sobe a câmera", () => {
    expect(cameraKeyMove("ArrowLeft")).toEqual({ turn: { yaw: KEY_STEP.yaw, pitch: 0 } });
    expect(Math.sign(dragTurn(-1, 0).yaw)).toBe(1);
    expect(cameraKeyMove("ArrowRight")).toEqual({ turn: { yaw: -KEY_STEP.yaw, pitch: 0 } });
    expect(cameraKeyMove("ArrowUp")).toEqual({ turn: { yaw: 0, pitch: KEY_STEP.pitch } });
    expect(cameraKeyMove("ArrowDown")).toEqual({ turn: { yaw: 0, pitch: -KEY_STEP.pitch } });
  });

  it("+ (ou =) aproxima e - afasta; outras teclas não mexem", () => {
    expect(cameraKeyMove("+")).toEqual({ zoom: KEY_STEP.zoom });
    expect(cameraKeyMove("=")).toEqual({ zoom: KEY_STEP.zoom });
    expect(cameraKeyMove("-")).toEqual({ zoom: 1 / KEY_STEP.zoom });
    expect(KEY_STEP.zoom).toBeLessThan(1);
    for (const key of ["v", "l", "a", "Enter", " "]) expect(cameraKeyMove(key)).toBeNull();
  });
});

describe("roda e pinça", () => {
  it("a roda para baixo afasta e para cima aproxima", () => {
    expect(wheelZoom(100)).toBeGreaterThan(1);
    expect(wheelZoom(-100)).toBeLessThan(1);
    expect(wheelZoom(0)).toBe(1);
    expect(wheelZoom(100) * wheelZoom(-100)).toBeCloseTo(1);
  });

  it("linhas e páginas viram px, e um salto grande não atravessa o zoom de uma vez", () => {
    expect(wheelZoom(3, 1)).toBeCloseTo(wheelZoom(48));
    expect(wheelZoom(1, 2)).toBe(wheelZoom(10_000));
    expect(wheelZoom(10_000)).toBeLessThan(1.5);
  });

  it("a pinça do touchpad (roda com Ctrl) anda mais por px", () => {
    expect(wheelZoom(-10, 0, true)).toBeLessThan(wheelZoom(-10));
  });

  it("os dedos se afastando aproximam", () => {
    expect(pinchZoom(100, 200)).toBe(0.5);
    expect(pinchZoom(200, 100)).toBe(2);
    expect(pinchZoom(100, 0)).toBe(1);
  });
});
