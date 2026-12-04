import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { DESK, ROOM, SLOT_ANCHORS, type Vec3 } from "@/lib/scene/anchors";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SLOT_IDS } from "@/lib/scene/slots";
import {
  fitVerticalFov,
  projectToScreen,
  THREE_QUARTER_VIEW,
  type CameraView,
} from "./camera";
import { buildSlotMarkers } from "./markers";

const view: CameraView = {
  position: [0, 1, 2],
  target: [0, 0, 0],
  fov: 40,
  minHorizontalFov: 60,
};

function horizontalFov(verticalFov: number, aspect: number): number {
  const half = (verticalFov * Math.PI) / 360;
  return (2 * Math.atan(Math.tan(half) * aspect) * 180) / Math.PI;
}

/** Câmera como a `FixedCamera` monta: fov ajustado ao formato do canvas. */
function cameraFor(cameraView: CameraView, size: { width: number; height: number }) {
  const aspect = size.width / size.height;
  const camera = new PerspectiveCamera(
    fitVerticalFov(cameraView, aspect),
    aspect,
    0.1,
    30,
  );
  camera.position.set(...cameraView.position);
  camera.lookAt(...cameraView.target);
  camera.updateMatrixWorld();
  return camera;
}

describe("fitVerticalFov", () => {
  it("mantém o campo da vista em telas largas", () => {
    expect(fitVerticalFov(view, 16 / 9)).toBe(40);
  });

  it("abre o campo em telas estreitas até caber o horizontal mínimo", () => {
    const fov = fitVerticalFov(view, 0.6);
    expect(fov).toBeGreaterThan(40);
    expect(horizontalFov(fov, 0.6)).toBeCloseTo(60, 6);
  });

  it("usa o campo horizontal mínimo em tela quadrada", () => {
    expect(fitVerticalFov(view, 1)).toBeCloseTo(60, 6);
  });

  it("deixa a vista 3/4 com o campo dela em 16:9", () => {
    expect(fitVerticalFov(THREE_QUARTER_VIEW, 16 / 9)).toBe(THREE_QUARTER_VIEW.fov);
  });

  it("nunca fecha abaixo do campo da vista nem do horizontal mínimo, e não abre além do necessário", () => {
    for (const aspect of [0.4, 9 / 16, 3 / 4, 1, 4 / 3, 16 / 9, 21 / 9]) {
      const fov = fitVerticalFov(THREE_QUARTER_VIEW, aspect);
      const horizontal = horizontalFov(fov, aspect);
      expect(fov).toBeGreaterThanOrEqual(THREE_QUARTER_VIEW.fov);
      expect(horizontal).toBeGreaterThanOrEqual(THREE_QUARTER_VIEW.minHorizontalFov - 1e-6);
      const atViewFov = fov === THREE_QUARTER_VIEW.fov;
      const atMinHorizontal =
        Math.abs(horizontal - THREE_QUARTER_VIEW.minHorizontalFov) < 1e-6;
      expect(atViewFov || atMinHorizontal).toBe(true);
    }
  });
});

describe("projectToScreen", () => {
  const size = { width: 800, height: 600 };
  const camera = new PerspectiveCamera(40, size.width / size.height, 0.1, 30);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  it("leva o alvo da câmera ao centro do canvas", () => {
    expect(projectToScreen([0, 0, 0], camera, size)).toEqual({ x: 400, y: 300 });
  });

  it("mede y de cima para baixo e x da esquerda para a direita", () => {
    const point = projectToScreen([1, 1, 0], camera, size);
    expect(point.x).toBeGreaterThan(400);
    expect(point.y).toBeLessThan(300);
    expect(Number.isInteger(point.x) && Number.isInteger(point.y)).toBe(true);
  });

  it("leva as bordas do campo de visão às bordas do canvas", () => {
    const halfHeight = 5 * Math.tan((20 * Math.PI) / 180);
    const halfWidth = halfHeight * (size.width / size.height);
    expect(projectToScreen([0, halfHeight, 0], camera, size)).toEqual({ x: 400, y: 0 });
    expect(projectToScreen([0, -halfHeight, 0], camera, size)).toEqual({ x: 400, y: 600 });
    expect(projectToScreen([-halfWidth, 0, 0], camera, size)).toEqual({ x: 0, y: 300 });
    expect(projectToScreen([halfWidth, 0, 0], camera, size)).toEqual({ x: 800, y: 300 });
  });
});

describe("THREE_QUARTER_VIEW", () => {
  /** Canvas de desktop, desktop com painel, tablet e celular em pé. */
  const CANVAS_SIZES = [
    { width: 1280, height: 720 },
    { width: 900, height: 448 },
    { width: 768, height: 1024 },
    { width: 390, height: 523 },
    { width: 360, height: 760 },
  ];
  /** Folga mínima até a borda do canvas, em fração do lado. */
  const MARGIN = 0.05;

  const deskCorners: Vec3[] = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): Vec3 => [
      (sx * DESK.width) / 2,
      DESK.topHeight,
      (sz * DESK.depth) / 2,
    ]),
  );
  const anchorPoints: Vec3[] = SLOT_IDS.flatMap((slot) =>
    SLOT_ANCHORS[slot].map((anchor) => anchor.position),
  );
  /** Cenas com 0, 1 e 2 extras: o marcador dos extras passa por mesa, chão e parede. */
  const scenes: Scene[] = [0, 1, 2].map((count) => ({
    ...createEmptyScene(),
    itens: Array.from({ length: count }, (_, index) => ({
      slot: "extra" as const,
      produto_id: `extra-${index}`,
    })),
  }));
  const labelPoints: Vec3[] = scenes.flatMap((scene) =>
    buildSlotMarkers(scene).map((marker) => marker.labelPosition),
  );

  it("fica à frente e à direita da mesa, acima do tampo e sem parede no caminho", () => {
    const [x, y, z] = THREE_QUARTER_VIEW.position;
    expect(x).toBeGreaterThan(DESK.width / 2);
    expect(z).toBeGreaterThan(DESK.depth / 2);
    expect(y).toBeGreaterThan(DESK.topHeight);
    expect(y).toBeLessThan(ROOM.wallHeight);
    expect(x).toBeGreaterThan(ROOM.leftWallX);
    expect(z).toBeGreaterThan(ROOM.backWallZ);
  });

  it.each(CANVAS_SIZES)(
    "enquadra o tampo, todos os encaixes e os rótulos em $width x $height",
    (size) => {
      const camera = cameraFor(THREE_QUARTER_VIEW, size);
      for (const point of [...deskCorners, ...anchorPoints, ...labelPoints]) {
        const { x, y } = projectToScreen(point, camera, size);
        expect(x).toBeGreaterThanOrEqual(size.width * MARGIN);
        expect(x).toBeLessThanOrEqual(size.width * (1 - MARGIN));
        expect(y).toBeGreaterThanOrEqual(size.height * MARGIN);
        expect(y).toBeLessThanOrEqual(size.height * (1 - MARGIN));
      }
    },
  );
});
