import { readFileSync } from "node:fs";
import path from "node:path";
import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest } from "@/lib/models/manifest";
import {
  DESK_ANCHORS,
  ROOM,
  type SlotAnchor,
  type Vec3,
} from "@/lib/scene/anchors";
import { assembleScene, sizeOf } from "@/lib/scene/assembly";
import {
  DESK_LAYOUTS,
  DESK_MODEL_IDS,
  DESK_TOP_Y,
  mainTopRect,
  type DeskModelId,
} from "@/lib/scene/desks";
import { createEmptyScene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_IDS, type SlotId } from "@/lib/scene/slots";
import {
  applyPose,
  CAMERA_VIEW_IDS,
  CAMERA_VIEWS,
  cameraViewFor,
  DEFAULT_CAMERA_VIEW,
  fitVerticalFov,
  interpolatePose,
  poseForView,
  poseInStage,
  projectToScreen,
  timedProgress,
  transitionProgress,
  VIEW_TRANSITION,
  VIEW_TRANSITION_MS,
  type CameraPose,
  type CameraView,
} from "./camera";
import { buildSlotMarkers, itemBoxes, type Box3D, type MarkerLayout } from "./markers";

const D120 = DESK_ANCHORS.desk_120;

/** Os encaixes de cada slot na `desk_120`; os extras, na ordem mesa, chão e parede. */
const ANCHORS_120: Readonly<Record<SlotId, readonly [SlotAnchor, ...SlotAnchor[]]>> = {
  pc: [D120.pc],
  monitor: [D120.monitor],
  teclado: [D120.keyboard],
  mouse: [D120.mouse],
  tapete: [D120.deskmat],
  cadeira: [D120.cadeira],
  extra: [D120.extras.desk, D120.extras.floor, D120.extras.wall],
};

const view: CameraView = {
  id: "frontal",
  label: "Teste",
  position: [0, 1, 2],
  target: [0, 0, 0],
  fov: 40,
  minHorizontalFov: 60,
};

/** Peças em caixa (sem manifesto), só para mover os marcadores. */
const MARKER_PRODUCTS = new Map(
  (
    [
      ["gabinete", "pc_case", {}],
      ["monitor-27", "monitor", {}],
      ["monitor-32", "monitor", { escala: { x: 1.19, y: 1.19 } }],
      ["luminaria", "lamp", {}],
      ["planta", "plant", {}],
    ] as const
  ).map(([id, categoria, params_3d]): [string, PublicProduct] => [
    id,
    { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id: null, params_3d },
  ]),
);

/**
 * O marcador dos extras passa por mesa (atrás e na frente), chão e parede; o
 * do monitor sobe com um de 32"; o do PC sobe acima do gabinete na mesa e
 * desce para o chão.
 */
const MARKER_SCENES: SceneItem[][] = [
  [],
  [
    { slot: "pc", produto_id: "gabinete", config: {} },
    { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
    { slot: "extra", produto_id: "luminaria" },
  ],
  [
    { slot: "pc", produto_id: "gabinete", config: {} },
    { slot: "monitor", produto_id: "monitor-32", orientacao: "paisagem" },
    { slot: "extra", produto_id: "luminaria" },
    { slot: "extra", produto_id: "planta" },
  ],
  [
    { slot: "pc", produto_id: "gabinete", config: {} },
    { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
  ],
];

const FRONTAL = CAMERA_VIEWS.frontal;
const THREE_QUARTER = CAMERA_VIEWS.tres_quartos;
const ALL_VIEWS = CAMERA_VIEW_IDS.map((id) => CAMERA_VIEWS[id]);

/** Canvas de desktop, desktop com painel, tablet e celular em pé. */
const CANVAS_SIZES = [
  { width: 1280, height: 720 },
  { width: 900, height: 448 },
  { width: 768, height: 1024 },
  { width: 390, height: 523 },
  { width: 360, height: 760 },
];
/**
 * O editor com a interface por cima do palco (tokens do `globals.css`):
 * painéis abertos no computador e na tela larga (também com o seletor de
 * peça aberto ao lado), gaveta recolhida e aberta no celular. Cabeçalho, rodapé e gaveta com a altura de verdade.
 */
const STAGE_LAYOUTS = [
  { name: "1280 com painéis", size: { width: 1280, height: 800 }, insets: { top: 52, right: 268, bottom: 26, left: 300 } },
  { name: "900 com painéis", size: { width: 900, height: 700 }, insets: { top: 52, right: 268, bottom: 44, left: 300 } },
  { name: "1920 com painéis", size: { width: 1920, height: 1080 }, insets: { top: 52, right: 300, bottom: 26, left: 340 } },
  // Com o seletor de peça aberto, a coluna dele (340 px) soma ao painel de peças.
  { name: "1280 com o seletor", size: { width: 1280, height: 800 }, insets: { top: 52, right: 268, bottom: 26, left: 300 + 340 } },
  { name: "1920 com o seletor", size: { width: 1920, height: 1080 }, insets: { top: 52, right: 300, bottom: 26, left: 340 + 340 } },
  { name: "celular com a gaveta recolhida", size: { width: 390, height: 844 }, insets: { top: 44, right: 0, bottom: 88 + 26, left: 0 } },
  { name: "celular com a gaveta aberta", size: { width: 390, height: 844 }, insets: { top: 44, right: 0, bottom: 464 + 26, left: 0 } },
];
/** Folga mínima até a borda do canvas, em fração do lado. */
const MARGIN = 0.05;

function horizontalFov(verticalFov: number, aspect: number): number {
  const half = (verticalFov * Math.PI) / 360;
  return (2 * Math.atan(Math.tan(half) * aspect) * 180) / Math.PI;
}

/** Câmera como a `FixedCamera` monta: fov ajustado ao formato do canvas. */
function cameraFor(cameraView: CameraView, size: { width: number; height: number }) {
  const aspect = size.width / size.height;
  const camera = new PerspectiveCamera(50, aspect, 0.1, 30);
  applyPose(camera, poseForView(cameraView, aspect));
  return camera;
}

function expectFramed(
  points: readonly Vec3[],
  cameraView: CameraView,
  size: { width: number; height: number },
  margin = MARGIN,
) {
  const camera = cameraFor(cameraView, size);
  for (const point of points) {
    const { x, y } = projectToScreen(point, camera, size);
    expect(x).toBeGreaterThanOrEqual(size.width * margin);
    expect(x).toBeLessThanOrEqual(size.width * (1 - margin));
    expect(y).toBeGreaterThanOrEqual(size.height * margin);
    expect(y).toBeLessThanOrEqual(size.height * (1 - margin));
  }
}

/** Nem atrás da parede de fundo, nem atrás da parede da esquerda, nem acima do teto. */
function expectInsideRoom(position: Vec3) {
  const [x, y, z] = position;
  expect(x).toBeGreaterThan(ROOM.leftWallX);
  expect(z).toBeGreaterThan(ROOM.backWallZ);
  expect(y).toBeGreaterThan(DESK_TOP_Y);
  expect(y).toBeLessThan(ROOM.wallHeight);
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

  it.each(ALL_VIEWS)("deixa a vista $id com o campo dela em 16:9", (cameraView) => {
    expect(fitVerticalFov(cameraView, 16 / 9)).toBe(cameraView.fov);
  });

  it.each(ALL_VIEWS)(
    "na vista $id, nunca fecha abaixo do campo da vista nem do horizontal mínimo, e não abre além do necessário",
    (cameraView) => {
      for (const aspect of [0.4, 9 / 16, 3 / 4, 1, 4 / 3, 16 / 9, 21 / 9]) {
        const fov = fitVerticalFov(cameraView, aspect);
        const horizontal = horizontalFov(fov, aspect);
        expect(fov).toBeGreaterThanOrEqual(cameraView.fov);
        expect(horizontal).toBeGreaterThanOrEqual(cameraView.minHorizontalFov - 1e-6);
        const atViewFov = fov === cameraView.fov;
        const atMinHorizontal =
          Math.abs(horizontal - cameraView.minHorizontalFov) < 1e-6;
        expect(atViewFov || atMinHorizontal).toBe(true);
      }
    },
  );

  it.each(ALL_VIEWS)("na vista $id, abre o campo à medida que a tela estreita", (cameraView) => {
    const aspects = [3, 21 / 9, 16 / 9, 4 / 3, 1, 3 / 4, 9 / 16, 0.45, 0.4, 0.3];
    const fovs = aspects.map((aspect) => fitVerticalFov(cameraView, aspect));
    for (let index = 1; index < fovs.length; index += 1) {
      expect(fovs[index]).toBeGreaterThanOrEqual(fovs[index - 1] ?? Infinity);
    }
  });

  /** Acima disso a perspectiva deforma a mesa nas bordas. */
  const MAX_PORTRAIT_FOV = 75;

  it.each(ALL_VIEWS)(
    "na vista $id, não passa de 75° em celular em pé, até 9:20",
    (cameraView) => {
      const portraitSizes = [
        ...CANVAS_SIZES.filter((size) => size.width < size.height),
        { width: 390, height: 844 },
        { width: 360, height: 800 },
      ];
      for (const size of portraitSizes) {
        expect(fitVerticalFov(cameraView, size.width / size.height)).toBeLessThanOrEqual(
          MAX_PORTRAIT_FOV,
        );
      }
    },
  );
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

describe("applyPose", () => {
  it("põe a câmera na posição, com o alvo no centro do canvas e o campo da pose", () => {
    const size = { width: 1000, height: 500 };
    const camera = new PerspectiveCamera(50, size.width / size.height, 0.1, 30);
    applyPose(camera, { position: [1, 2, 3], target: [-0.5, 0.5, 0], fov: 33 });
    expect(camera.position.toArray()).toEqual([1, 2, 3]);
    expect(camera.fov).toBe(33);
    expect(projectToScreen([-0.5, 0.5, 0], camera, size)).toEqual({ x: 500, y: 250 });
  });
});

describe("poseInStage: a vista centrada no espaço livre entre os painéis", () => {
  const size = { width: 1280, height: 800 };
  /** Cabeçalho, painel esquerdo e direito, rodapé. */
  const PANELS = { top: 52, right: 268, bottom: 26, left: 300 };
  const free = { width: 1280 - 300 - 268, height: 800 - 52 - 26 };
  const freeCenter = { x: 300 + free.width / 2, y: 52 + free.height / 2 };

  function stageCamera(cameraView: CameraView, insets = PANELS) {
    const camera = new PerspectiveCamera(50, size.width / size.height, 0.1, 30);
    applyPose(camera, poseInStage(cameraView, size, insets));
    return camera;
  }

  it.each(ALL_VIEWS)("sem faixas, é a mesma pose da vista $id ($label)", (cameraView) => {
    expect(poseInStage(cameraView, size)).toEqual(poseForView(cameraView, size.width / size.height));
    expect(poseInStage(cameraView, { width: 390, height: 844 })).toEqual(poseForView(cameraView, 390 / 844));
  });

  it.each(ALL_VIEWS)("na vista $id, o alvo vai para o centro do espaço livre", (cameraView) => {
    const point = projectToScreen(cameraView.target, stageCamera(cameraView), size);
    expect(point.x).toBeCloseTo(freeCenter.x, -0.5);
    expect(point.y).toBeCloseTo(freeCenter.y, -0.5);
  });

  it.each(ALL_VIEWS)("na vista $id, o campo vertical da vista cabe na altura livre", (cameraView) => {
    const pose = poseInStage(cameraView, size, PANELS);
    const freeFov = fitVerticalFov(cameraView, free.width / free.height);
    const halfTan = Math.tan((pose.fov * Math.PI) / 360) * (free.height / size.height);
    expect((2 * Math.atan(halfTan) * 180) / Math.PI).toBeCloseTo(freeFov, 9);
    expect(pose.fov).toBeGreaterThan(freeFov);
    // E o horizontal mínimo cabe na largura livre.
    expect(horizontalFov(freeFov, free.width / free.height)).toBeGreaterThanOrEqual(cameraView.minHorizontalFov - 1e-6);
  });

  it("o deslocamento é a distância do centro livre ao centro do canvas, em fração", () => {
    expect(poseInStage(FRONTAL, size, PANELS).shift).toEqual({
      x: (freeCenter.x - 640) / 1280,
      y: (freeCenter.y - 400) / 800,
    });
    // Painel só à esquerda: a cena anda para a direita.
    expect(poseInStage(FRONTAL, size, { top: 0, right: 0, bottom: 0, left: 400 }).shift).toEqual({ x: 200 / 1280, y: 0 });
    // Gaveta embaixo: a cena sobe.
    expect(poseInStage(FRONTAL, { width: 390, height: 844 }, { top: 44, right: 0, bottom: 490, left: 0 }).shift?.y).toBeLessThan(0);
  });

  it("applyPose sem deslocamento tira o que a pose anterior pôs", () => {
    const camera = stageCamera(FRONTAL);
    expect(camera.view?.enabled).toBe(true);
    applyPose(camera, poseForView(FRONTAL, size.width / size.height));
    expect(camera.view?.enabled).toBe(false);
    expect(projectToScreen(FRONTAL.target, camera, size)).toEqual({ x: 640, y: 400 });
  });

  it("o deslocamento não muda o formato da câmera", () => {
    expect(stageCamera(FRONTAL).aspect).toBe(size.width / size.height);
  });

  it("a transição dos painéis anda o deslocamento junto com o campo", () => {
    const closed = poseInStage(FRONTAL, size, { ...PANELS, left: 0, right: 0 });
    const open = poseInStage(FRONTAL, size, PANELS);
    const middle = interpolatePose(closed, open, 0.5);
    expect(middle.shift?.x).toBeCloseTo(((closed.shift?.x ?? 0) + (open.shift?.x ?? 0)) / 2, 12);
    expect(middle.fov).toBeCloseTo((closed.fov + open.fov) / 2, 12);
    expect(interpolatePose(closed, open, 1)).toEqual(open);
    // Sem deslocamento de nenhum lado, a pose não ganha um.
    expect(interpolatePose(poseForView(FRONTAL, 1.6), poseForView(THREE_QUARTER, 1.6), 0.5).shift).toBeUndefined();
  });

  describe("com o seletor de peça aberto ao lado do painel de peças", () => {
    /** A coluna do seletor (340 px) soma ao painel de peças: sobram 372 px de palco em 1280. */
    const WITH_PICKER = { ...PANELS, left: 300 + 340 };
    const pickerFree = { left: 640, right: 1280 - 268 };
    const deskCorners: Vec3[] = [-1, 1].flatMap((sx) =>
      [-1, 1].map((sz): Vec3 => [
        (sx * DESK_LAYOUTS.desk_120.top.width) / 2,
        DESK_TOP_Y,
        (sz * DESK_LAYOUTS.desk_120.top.depth) / 2,
      ]),
    );

    it.each(ALL_VIEWS)("na vista $id, o alvo anda para o centro do palco que sobra", (cameraView) => {
      const point = projectToScreen(cameraView.target, stageCamera(cameraView, WITH_PICKER), size);
      expect(point.x).toBeCloseTo((pickerFree.left + pickerFree.right) / 2, -0.5);
      expect(point.y).toBeCloseTo(freeCenter.y, -0.5);
    });

    it.each(ALL_VIEWS)("na vista $id, o tampo inteiro cabe no palco que sobra sem ficar minúsculo", (cameraView) => {
      const camera = stageCamera(cameraView, WITH_PICKER);
      const xs = deskCorners.map((corner) => projectToScreen(corner, camera, size).x);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(pickerFree.left);
      expect(Math.max(...xs)).toBeLessThanOrEqual(pickerFree.right);
      // O tampo ocupa ao menos metade da largura que sobra.
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan((pickerFree.right - pickerFree.left) / 2);
    });

    it("abrir e fechar a coluna anda o deslocamento e o campo juntos, sem pulo", () => {
      const closed = poseInStage(THREE_QUARTER, size, PANELS);
      const open = poseInStage(THREE_QUARTER, size, WITH_PICKER);
      expect(open.shift!.x).toBeGreaterThan(closed.shift!.x);
      expect(open.fov).toBeGreaterThan(closed.fov);
      expect(interpolatePose(closed, open, 0)).toEqual(closed);
      expect(interpolatePose(closed, open, 1)).toEqual(open);
    });
  });

  it("timedProgress segue a duração e a curva, e para em 1", () => {
    const timing = { durationMs: 320, ease: (t: number) => t * t };
    expect(timedProgress(timing, 0)).toBe(0);
    expect(timedProgress(timing, -5)).toBe(0);
    expect(timedProgress(timing, 160)).toBeCloseTo(0.25, 12);
    expect(timedProgress(timing, 320)).toBe(1);
    expect(timedProgress(timing, 999)).toBe(1);
    expect(timedProgress(VIEW_TRANSITION, VIEW_TRANSITION_MS / 2)).toBeCloseTo(transitionProgress(VIEW_TRANSITION_MS / 2), 12);
  });
});

describe("CAMERA_VIEWS", () => {
  it("tem a frontal e a 3/4, com id igual à chave, nesta ordem de botões", () => {
    expect(CAMERA_VIEW_IDS).toEqual(["frontal", "tres_quartos"]);
    expect(Object.keys(CAMERA_VIEWS).sort()).toEqual([...CAMERA_VIEW_IDS].sort());
    for (const id of CAMERA_VIEW_IDS) {
      expect(CAMERA_VIEWS[id].id).toBe(id);
    }
    expect(FRONTAL.label).toBe("Frente");
    expect(THREE_QUARTER.label).toBe("3/4");
  });

  it("começa na vista 3/4", () => {
    expect(DEFAULT_CAMERA_VIEW).toBe("tres_quartos");
  });

  it.each(ALL_VIEWS)("põe a câmera da vista $id dentro do quarto, sem parede no caminho", (cameraView) => {
    expectInsideRoom(cameraView.position);
  });

  it("vista 3/4: fica à frente e à direita da mesa", () => {
    const [x, , z] = THREE_QUARTER.position;
    expect(x).toBeGreaterThan(DESK_LAYOUTS.desk_120.top.width / 2);
    expect(z).toBeGreaterThan(DESK_LAYOUTS.desk_120.top.depth / 2);
  });

  it("vista frontal: olha reto para a parede de fundo, com a mesa no meio e a cadeira entre a câmera e a mesa", () => {
    const [x, , z] = FRONTAL.position;
    const [targetX] = FRONTAL.target;
    const [chairX, , chairZ] = DESK_ANCHORS.desk_120.cadeira.position;
    expect(targetX).toBe(x);
    expect(Math.abs(x)).toBeLessThan(0.1);
    expect(Math.abs(chairX - x)).toBeLessThan(0.1);
    expect(z).toBeGreaterThan(chairZ);
  });

  describe.each(ALL_VIEWS)("vista $id", (cameraView) => {
    const deskCorners: Vec3[] = [-1, 1].flatMap((sx) =>
      [-1, 1].map((sz): Vec3 => [
        (sx * DESK_LAYOUTS.desk_120.top.width) / 2,
        DESK_TOP_Y,
        (sz * DESK_LAYOUTS.desk_120.top.depth) / 2,
      ]),
    );
    const anchorPoints: Vec3[] = [
      ...SLOT_IDS.flatMap((slot) => ANCHORS_120[slot].map((anchor) => anchor.position)),
      DESK_ANCHORS.desk_120.pcFloor.position,
      DESK_ANCHORS.desk_120.extraFront.position,
    ];
    const layouts: MarkerLayout[] = MARKER_SCENES.map((itens) =>
      assembleScene({ ...createEmptyScene(), itens }, (id) => MARKER_PRODUCTS.get(id), null),
    );
    const labelPoints: Vec3[] = layouts.flatMap((layout) =>
      buildSlotMarkers(layout).map((marker) => marker.labelPosition),
    );

    it.each(CANVAS_SIZES)(
      "enquadra o tampo, todos os encaixes e os rótulos em $width x $height",
      (size) => {
        expectFramed([...deskCorners, ...anchorPoints, ...labelPoints], cameraView, size);
      },
    );

    it.each(STAGE_LAYOUTS)(
      "com a interface por cima ($name), o tampo, os encaixes e os rótulos caem no espaço livre",
      ({ size, insets }) => {
        const camera = new PerspectiveCamera(50, size.width / size.height, 0.1, 30);
        applyPose(camera, poseInStage(cameraView, size, insets));
        const free = {
          left: insets.left,
          right: size.width - insets.right,
          top: insets.top,
          bottom: size.height - insets.bottom,
        };
        const margin = MARGIN / 2;
        for (const point of [...deskCorners, ...anchorPoints, ...labelPoints]) {
          const { x, y } = projectToScreen(point, camera, size);
          expect(x).toBeGreaterThanOrEqual(free.left + (free.right - free.left) * margin);
          expect(x).toBeLessThanOrEqual(free.right - (free.right - free.left) * margin);
          expect(y).toBeGreaterThanOrEqual(free.top + (free.bottom - free.top) * margin);
          expect(y).toBeLessThanOrEqual(free.bottom - (free.bottom - free.top) * margin);
        }
      },
    );
  });

  describe("vista frontal com cadeira e pôster", () => {
    const wallAnchor = ANCHORS_120.extra.find((anchor) => anchor.surface === "wall");
    if (!wallAnchor) {
      throw new Error("falta o encaixe de parede dos extras");
    }
    const [posterX, posterBottom, wallZ] = wallAnchor.position;
    /** Moldura de até 0,5 x 0,7 m, ainda sem modelo, com a borda de baixo no encaixe. */
    const posterCorners: Vec3[] = [-0.25, 0.25].flatMap((dx) =>
      [0, 0.7].map((dy): Vec3 => [posterX + dx, posterBottom + dy, wallZ]),
    );
    /** Topo do encosto da `chair_gaming` (1,25 m, reclinado para trás) no encaixe. */
    const chairBackTop: Vec3 = [0, 1.25, 0.93];
    /** Borda de baixo do painel do `monitor_27_flat`, 0,105 m acima do tampo. */
    const screenBottom: Vec3 = [0, DESK_TOP_Y + 0.105, -0.12];

    it.each(CANVAS_SIZES)(
      "mostra o pôster inteiro e o encosto da cadeira em $width x $height",
      (size) => {
        expectFramed([...posterCorners, chairBackTop], FRONTAL, size);
      },
    );

    it.each(CANVAS_SIZES)(
      "vê a tela do monitor por cima do encosto em $width x $height",
      (size) => {
        const camera = cameraFor(FRONTAL, size);
        const chair = projectToScreen(chairBackTop, camera, size);
        const screen = projectToScreen(screenBottom, camera, size);
        expect(chair.y).toBeGreaterThanOrEqual(screen.y);
      },
    );
  });
});

describe("troca de vista", () => {
  it("dura no máximo 400 ms, começa em 0 e termina em 1", () => {
    expect(VIEW_TRANSITION_MS).toBeLessThanOrEqual(400);
    expect(transitionProgress(-10)).toBe(0);
    expect(transitionProgress(0)).toBe(0);
    expect(transitionProgress(VIEW_TRANSITION_MS)).toBe(1);
    expect(transitionProgress(VIEW_TRANSITION_MS * 2)).toBe(1);
  });

  it("avança sempre, mais devagar nas pontas que no meio", () => {
    const steps = Array.from({ length: 11 }, (_, index) =>
      transitionProgress((VIEW_TRANSITION_MS * index) / 10),
    );
    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index]).toBeGreaterThan(steps[index - 1] ?? 1);
    }
    expect(transitionProgress(VIEW_TRANSITION_MS / 2)).toBeCloseTo(0.5, 6);
    expect(steps[1]).toBeLessThan(0.1);
  });

  const from: CameraPose = { position: [0, 1, 2], target: [0, 0, 0], fov: 40 };
  const to: CameraPose = { position: [2, 3, 4], target: [1, 1, 1], fov: 50 };

  it("sai da pose de origem e chega à de destino", () => {
    expect(interpolatePose(from, to, 0)).toEqual(from);
    expect(interpolatePose(from, to, 1)).toEqual(to);
  });

  it("passa pelo meio do caminho na metade", () => {
    expect(interpolatePose(from, to, 0.5)).toEqual({
      position: [1, 2, 3],
      target: [0.5, 0.5, 0.5],
      fov: 45,
    });
  });

  it.each([
    { start: FRONTAL, end: THREE_QUARTER },
    { start: THREE_QUARTER, end: FRONTAL },
  ])("de $start.id para $end.id, a câmera não atravessa parede", ({ start, end }) => {
    for (const aspect of [16 / 9, 9 / 16]) {
      for (let step = 0; step <= 10; step += 1) {
        const pose = interpolatePose(
          poseForView(start, aspect),
          poseForView(end, aspect),
          step / 10,
        );
        expectInsideRoom(pose.position);
      }
    }
  });
});

describe("troca entre as vistas fixas", () => {
  const deskCorners: Vec3[] = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): Vec3 => [(sx * DESK_LAYOUTS.desk_120.top.width) / 2, DESK_TOP_Y, (sz * DESK_LAYOUTS.desk_120.top.depth) / 2]),
  );

  describe.each([
    { start: FRONTAL, end: THREE_QUARTER },
    { start: THREE_QUARTER, end: FRONTAL },
  ])("de $start.id para $end.id", ({ start, end }) => {
    it.each(CANVAS_SIZES)(
      "começa exatamente na vista de origem e termina exatamente na de destino em $width x $height",
      (size) => {
        const aspect = size.width / size.height;
        const from = poseForView(start, aspect);
        const to = poseForView(end, aspect);
        expect(interpolatePose(from, to, transitionProgress(0))).toEqual(from);
        expect(interpolatePose(from, to, transitionProgress(VIEW_TRANSITION_MS))).toEqual(to);
      },
    );

    it.each(CANVAS_SIZES)(
      "mantém o tampo inteiro na tela e o campo entre os das duas vistas em $width x $height",
      (size) => {
        const aspect = size.width / size.height;
        const from = poseForView(start, aspect);
        const to = poseForView(end, aspect);
        const camera = new PerspectiveCamera(50, aspect, 0.1, 30);
        for (let frame = 0; frame <= 20; frame += 1) {
          const pose = interpolatePose(
            from,
            to,
            transitionProgress((VIEW_TRANSITION_MS * frame) / 20),
          );
          expect(pose.fov).toBeGreaterThanOrEqual(Math.min(from.fov, to.fov));
          expect(pose.fov).toBeLessThanOrEqual(Math.max(from.fov, to.fov));
          applyPose(camera, pose);
          for (const corner of deskCorners) {
            const { x, y } = projectToScreen(corner, camera, size);
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(size.width);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(size.height);
          }
        }
      },
    );

    it("trocada de volta no meio, parte de onde parou, fica no quarto e chega exata à origem", () => {
      for (const aspect of [16 / 9, 9 / 16]) {
        const from = poseForView(start, aspect);
        const to = poseForView(end, aspect);
        const midway = interpolatePose(from, to, transitionProgress(VIEW_TRANSITION_MS * 0.4));
        for (let step = 0; step <= 10; step += 1) {
          expectInsideRoom(interpolatePose(midway, from, step / 10).position);
        }
        expect(interpolatePose(midway, from, 0)).toEqual(midway);
        expect(interpolatePose(midway, from, 1)).toEqual(from);
      }
    });
  });

  it("não altera as vistas fixas ao interpolar a partir delas", () => {
    const before = structuredClone(CAMERA_VIEWS);
    const from = poseForView(FRONTAL, 16 / 9);
    const to = poseForView(THREE_QUARTER, 16 / 9);
    for (const progress of [0, 0.3, 0.7, 1]) {
      interpolatePose(from, to, progress);
      interpolatePose(to, from, progress);
    }
    expect(CAMERA_VIEWS).toEqual(before);
  });
});

describe("vista por mesa (cameraViewFor)", () => {
  const REAL_MANIFEST = (() => {
    const file = path.join(process.cwd(), "public", "models", "manifest.json");
    const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
    if (!result.ok) throw new Error(result.error);
    return result.manifest;
  })();
  const SAME_AS_BEFORE = ["desk_120", "desk_120_drawers", "desk_140"] as const;
  /**
   * As mesas maiores enchem mais o quadro: na frontal da 140 e da 160, o pé
   * da cadeira fica a 4% da borda de baixo; na 3/4 da 140 em tablet em pé, a
   * planta a 4% da direita. Tudo continua a pelo menos 2% da borda.
   */
  const DESK_MARGIN = 0.02;
  const OWN_THREE_QUARTER = ["desk_160", "desk_l"] as const;

  const sceneOn = (desk: DeskModelId, itens: SceneItem[]) => {
    const empty = createEmptyScene();
    return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
  };

  /** Tampo principal, braço da L (origem em (0, 0, 0)), encaixes da mesa e rótulos. */
  function pointsOf(desk: DeskModelId): Vec3[] {
    const layout = DESK_LAYOUTS[desk];
    const top = mainTopRect(layout);
    const rects = layout.arm ? [top, layout.arm] : [top];
    const corners = rects.flatMap((rect) =>
      [rect.minX, rect.maxX].flatMap((x) => [rect.minZ, rect.maxZ].map((z): Vec3 => [x, DESK_TOP_Y, z])),
    );
    const anchors = DESK_ANCHORS[desk];
    const anchorPoints = [
      anchors.monitor, anchors.keyboard, anchors.mouse, anchors.deskmat, anchors.pc, anchors.pcFloor,
      anchors.cadeira, anchors.extraFront, ...Object.values(anchors.extras),
    ].map((anchor) => anchor.position);
    const labels = MARKER_SCENES.flatMap((itens) =>
      buildSlotMarkers(assembleScene(sceneOn(desk, itens), (id) => MARKER_PRODUCTS.get(id), null)).map(
        (marker) => marker.labelPosition,
      ),
    );
    return [...corners, ...anchorPoints, ...labels];
  }

  /** O segmento da câmera até o ponto passa por dentro da caixa. */
  function blocks(from: Vec3, to: Vec3, box: Box3D): boolean {
    let enter = 0;
    let exit = 1;
    for (let axis = 0; axis < 3; axis += 1) {
      const start = from[axis] ?? 0;
      const delta = (to[axis] ?? 0) - start;
      const low = ((box.min[axis] ?? 0) - start) / delta;
      const high = ((box.max[axis] ?? 0) - start) / delta;
      enter = Math.max(enter, Math.min(low, high));
      exit = Math.min(exit, Math.max(low, high));
    }
    return enter < exit;
  }

  /**
   * Pontos da base da luminária (o centro e os quatro cantos, 1 cm acima do
   * tampo) que a cadeira esconde, por cadeira. As caixas da cadeira são as
   * dos marcadores: o encosto com a largura dos braços, maior que o real.
   */
  function hiddenLampBase(desk: DeskModelId, cameraView: CameraView): string[] {
    const lamp = product("luminaria-real", "lamp", "lamp_desk");
    const chairs = [product("cadeira-gamer", "chair", "chair_gaming"), product("cadeira-ergo", "chair", "chair_ergonomic")];
    return chairs.flatMap((chair) => {
      const lookup = (id: string) => [lamp, chair].find((item) => item.id === id);
      const assembled = assembleScene(
        sceneOn(desk, [{ slot: "cadeira", produto_id: chair.id }, { slot: "extra", produto_id: lamp.id }]),
        lookup,
        REAL_MANIFEST,
      );
      const drawnLamp = assembled.items.find((item) => item.slot === "extra");
      const drawnChair = assembled.items.find((item) => item.slot === "cadeira");
      if (!drawnLamp || !drawnChair) throw new Error("faltou desenhar a luminária ou a cadeira");
      const [x, y, z] = drawnLamp.position;
      const [width, , depth] = sizeOf(drawnLamp.body);
      const base: Vec3[] = [[x, y + 0.01, z], ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz): Vec3 => [x + (sx * width) / 2, y + 0.01, z + (sz * depth) / 2]),
      )];
      const boxes = itemBoxes(drawnChair);
      return base.flatMap((point, index) =>
        boxes.some((box) => blocks(cameraView.position, point, box))
          ? [`${chair.id} ${index === 0 ? "centro" : `canto ${index}`}`]
          : [],
      );
    });
  }

  function product(id: string, categoria: PublicProduct["categoria"], modelo_3d_id: string): PublicProduct {
    return { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id, params_3d: {} };
  }

  it.each(SAME_AS_BEFORE)("%s usa as duas vistas de sempre (os mesmos objetos)", (desk) => {
    for (const id of CAMERA_VIEW_IDS) {
      expect(cameraViewFor(id, desk)).toBe(CAMERA_VIEWS[id]);
    }
  });

  it.each(OWN_THREE_QUARTER)("%s: a frontal é a de sempre em tela larga e só abre o campo na estreita", (desk) => {
    const frontal = cameraViewFor("frontal", desk);
    expect({ ...frontal, minHorizontalFov: FRONTAL.minHorizontalFov }).toEqual(FRONTAL);
    expect(frontal.minHorizontalFov).toBeGreaterThan(FRONTAL.minHorizontalFov);
    for (const { width, height } of CANVAS_SIZES) {
      const aspect = width / height;
      const [own, before] = [fitVerticalFov(frontal, aspect), fitVerticalFov(FRONTAL, aspect)];
      expect(own).toBeGreaterThanOrEqual(before);
      if (aspect > 1) expect(own).toBe(before);
    }
  });

  it.each(OWN_THREE_QUARTER)("%s: a 3/4 é própria, estável entre chamadas", (desk) => {
    const own = cameraViewFor("tres_quartos", desk);
    expect(own).not.toEqual(THREE_QUARTER);
    expect(cameraViewFor("tres_quartos", desk)).toBe(own);
    expect({ id: own.id, label: own.label, spokenHint: own.spokenHint }).toEqual({
      id: THREE_QUARTER.id,
      label: THREE_QUARTER.label,
      spokenHint: THREE_QUARTER.spokenHint,
    });
  });

  describe.each(DESK_MODEL_IDS)("%s", (desk) => {
    const points = pointsOf(desk);

    it.each(ALL_VIEWS.map((base) => cameraViewFor(base.id, desk)))(
      "vista $id: dentro do quarto, à frente da mesa, com tampo, encaixes e rótulos no quadro",
      (cameraView) => {
        expectInsideRoom(cameraView.position);
        expect(cameraView.position[2]).toBeGreaterThan(mainTopRect(DESK_LAYOUTS[desk]).maxZ);
        for (const size of CANVAS_SIZES) {
          expectFramed(points, cameraView, size, DESK_MARGIN);
        }
      },
    );

    it("a 3/4 fica à direita da mesa e mostra a mesa inteira no meio da troca de vista", () => {
      const own = cameraViewFor("tres_quartos", desk);
      expect(own.position[0]).toBeGreaterThan(mainTopRect(DESK_LAYOUTS[desk]).maxX);
      const corners = points.slice(0, DESK_LAYOUTS[desk].arm ? 8 : 4);
      for (const [from, to] of [[FRONTAL, own], [THREE_QUARTER, own]] as const) {
        for (const size of CANVAS_SIZES) {
          const aspect = size.width / size.height;
          const camera = new PerspectiveCamera(50, aspect, 0.1, 30);
          for (let frame = 0; frame <= 10; frame += 1) {
            const pose = interpolatePose(poseForView(from, aspect), poseForView(to, aspect), frame / 10);
            expectInsideRoom(pose.position);
            applyPose(camera, pose);
            for (const corner of corners) {
              const { x, y } = projectToScreen(corner, camera, size);
              expect(x).toBeGreaterThanOrEqual(0);
              expect(x).toBeLessThanOrEqual(size.width);
              expect(y).toBeGreaterThanOrEqual(0);
              expect(y).toBeLessThanOrEqual(size.height);
            }
          }
        }
      }
    });
  });

  it("160: na 3/4 própria, a cadeira não esconde a base da luminária", () => {
    expect(hiddenLampBase("desk_160", cameraViewFor("tres_quartos", "desk_160"))).toEqual([]);
  });

  it("L: na 3/4 própria, o centro da base aparece e no máximo dois cantos ficam atrás da cadeira", () => {
    const hidden = hiddenLampBase("desk_l", cameraViewFor("tres_quartos", "desk_l"));
    expect(hidden.filter((point) => point.endsWith("centro"))).toEqual([]);
    for (const chair of ["cadeira-gamer", "cadeira-ergo"]) {
      expect(hidden.filter((point) => point.startsWith(chair)).length, chair).toBeLessThanOrEqual(2);
    }
  });

  it.each(OWN_THREE_QUARTER)("%s: com a 3/4 de sempre, a cadeira escondia a base da luminária", (desk) => {
    expect(hiddenLampBase(desk, THREE_QUARTER).length).toBeGreaterThanOrEqual(3);
  });
});

describe("vista com a prateleira (T86)", () => {
  /** A prateleira na altura mais alta (1,85 m), com objetos de até 0,47 m, sobre todo o tampo. */
  function shelfPoints(desk: DeskModelId): Vec3[] {
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    const minX = Math.max(top.minX, ROOM.leftWallX + 0.05);
    return [minX, top.maxX].flatMap((x) =>
      [1.45, 1.85 + 0.025 + 0.47].flatMap((y) =>
        [ROOM.backWallZ, ROOM.backWallZ + 0.2].map((z): Vec3 => [x, y, z]),
      ),
    );
  }
  const SIZES = CANVAS_SIZES.filter(({ width }) => width === 1280 || width === 390);
  const STAGES = STAGE_LAYOUTS.filter(({ name }) => name === "1280 com painéis" || name === "celular com a gaveta recolhida");

  it.each(DESK_MODEL_IDS)("%s: sem a prateleira, as vistas de sempre (os mesmos objetos)", (desk) => {
    for (const id of CAMERA_VIEW_IDS) {
      expect(cameraViewFor(id, desk, false)).toBe(cameraViewFor(id, desk));
    }
  });

  it.each(DESK_MODEL_IDS)("%s: com a prateleira, a vista é estável e mostra ela e os objetos dela inteiros", (desk) => {
    for (const id of CAMERA_VIEW_IDS) {
      const view = cameraViewFor(id, desk, true);
      expect(cameraViewFor(id, desk, true)).toBe(view);
      expect(view.position).toBe(cameraViewFor(id, desk).position);
      const points = [...shelfPoints(desk), ...shelfPoints(desk).map(([x, , z]): Vec3 => [x, DESK_TOP_Y, z])];
      for (const size of SIZES) {
        expectFramed(points, view, size, 0.02);
      }
      for (const { size, insets } of STAGES) {
        const camera = new PerspectiveCamera(50, size.width / size.height, 0.1, 30);
        applyPose(camera, poseInStage(view, size, insets));
        for (const point of points) {
          const { x, y } = projectToScreen(point, camera, size);
          expect(x).toBeGreaterThanOrEqual(insets.left);
          expect(x).toBeLessThanOrEqual(size.width - insets.right);
          expect(y).toBeGreaterThanOrEqual(insets.top);
          expect(y).toBeLessThanOrEqual(size.height - insets.bottom);
        }
      }
    }
  });

  it("sem a mudança, a 3/4 cortava os objetos sobre a prateleira na 120 e na 140", () => {
    for (const desk of ["desk_120", "desk_140"] as const) {
      const camera = cameraFor(cameraViewFor("tres_quartos", desk), { width: 1280, height: 720 });
      const cut = shelfPoints(desk).some((point) => projectToScreen(point, camera, { width: 1280, height: 720 }).y < 0);
      expect(cut, desk).toBe(true);
    }
  });
});
