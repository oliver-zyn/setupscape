import {
  Box3,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Vector2,
} from "three";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DESK_MODEL_IDS, type DeskModelId } from "@/lib/scene/desks";
import { ROOM_PATCHES, SURROUND_PATCHES, type RoomPatch } from "@/lib/scene/room-surfaces";
import { BREAKPOINTS, MEDIA } from "@/lib/ui/breakpoints";
import { editorInsets } from "@/lib/ui/editor-insets";
import { NO_INSETS, stageInsets, type StageInsets, type StageSize } from "@/lib/ui/stage-insets";
import {
  applyPose,
  CAMERA_FAR,
  CAMERA_NEAR,
  CAMERA_VIEW_IDS,
  cameraViewFor,
  interpolatePose,
  poseInStage,
  type CameraPose,
  type CameraViewId,
} from "./camera";

/**
 * Formatos do canvas sem interface por cima: celular em pé, os cards (story
 * 9:16 e feed 4:5, que nunca levam o deslocamento), quadrado, a cena do link
 * público e telas largas até 2560 × 1080.
 */
const ASPECTS = [390 / 844, 9 / 16, 4 / 5, 1, 4 / 3, 912 / 480, 16 / 9, 2560 / 1080];
/** Tamanho virtual do canvas dos formatos acima. */
const CANVAS_HEIGHT = 1000;
/** Pontos de amostra por lado da grade, das bordas ao centro do quadro. */
const GRID = 17;

const GLOBALS = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");

/** Valor de um token em px, no `:root` ou dentro da media query dada; rem a 16 px e dvh da altura. */
function tokenPx(name: string, height: number, media?: string): number {
  const block = media ? GLOBALS.slice(GLOBALS.indexOf(`@media ${media} {`)) : GLOBALS;
  const value = new RegExp(`${name}:\\s*([\\d.]+)(px|rem|dvh);`).exec(block);
  if (!value) throw new Error(`token ${name} não achado`);
  const amount = Number(value[1]);
  return value[2] === "rem" ? amount * 16 : value[2] === "dvh" ? (amount / 100) * height : amount;
}

/** O aviso de cópia sob o cabeçalho (até três linhas no celular): altura folgada. */
const NOTICE = 54;

interface StageLayout {
  name: string;
  size: StageSize;
  insets: StageInsets;
}

/**
 * A doca com a barra da câmera embaixo, medidas no navegador (com folga):
 * no computador, a pílula da doca, a barra e os respiros; no celular, a
 * doca opaca (`--dock-height`) e a barra de 44 px acima dela.
 */
const EDITOR_BOTTOM = 120;
const PHONE_CAMERA_BAR = 60;

/**
 * O editor com a interface por cima, com os tamanhos do `globals.css`:
 * janelas a partir de 720 px com o cartão do grupo fechado e aberto (e o
 * celular deitado, que já usa o cartão); celular em pé com a folha fechada
 * e aberta; com e sem o aviso de cópia.
 */
function editorLayouts(): StageLayout[] {
  const card = [
    { width: 720, height: 600 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1080 },
  ];
  const sheet = [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ];
  const layouts: StageLayout[] = [];
  for (const notice of [0, NOTICE]) {
    for (const size of card) {
      const header = tokenPx("--header-height", size.height, size.width < BREAKPOINTS.desk ? MEDIA.drawer : undefined);
      const chrome = {
        header,
        notice,
        cardRight: tokenPx("--space-l", size.height) + tokenPx("--card-width", size.height),
        bottom: EDITOR_BOTTOM,
        sheet: tokenPx("--sheet-height", size.height),
      };
      for (const groupOpen of [false, true]) {
        layouts.push({
          name: `editor ${size.width}×${size.height} cartão ${groupOpen ? "aberto" : "fechado"}${notice ? " e aviso" : ""}`,
          size,
          insets: editorInsets(chrome, { sheetMode: false, groupOpen, viewMode: false }),
        });
      }
    }
    for (const size of sheet) {
      const chrome = {
        header: tokenPx("--header-height", size.height, MEDIA.drawer),
        notice,
        cardRight: 0,
        bottom: tokenPx("--dock-height", size.height) + PHONE_CAMERA_BAR,
        sheet: tokenPx("--sheet-height", size.height),
      };
      for (const groupOpen of [false, true]) {
        layouts.push({
          name: `editor ${size.width}×${size.height} folha ${groupOpen ? "aberta" : "fechada"}${notice ? " e aviso" : ""}`,
          size,
          insets: editorInsets(chrome, { sheetMode: true, groupOpen, viewMode: false }),
        });
      }
    }
  }
  return layouts;
}

/**
 * A página do setup com a interface por cima, com os tamanhos do
 * `globals.css`: janelas da mesa (900 a 2560 px de largura) com os painéis
 * abertos e escondidos; celular, tablet em pé e celular deitado com a gaveta
 * recolhida e aberta; com e sem o aviso de cópia.
 */
function setupPageLayouts(): StageLayout[] {
  const desk = [
    { width: 900, height: 600 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1080 },
  ];
  const drawer = [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
  ];
  const layouts: StageLayout[] = [];
  for (const notice of [0, NOTICE]) {
    for (const size of desk) {
      const wide = size.width >= BREAKPOINTS.wide ? MEDIA.wide : undefined;
      const sizes = {
        header: tokenPx("--header-height", size.height),
        notice,
        leftPanel: tokenPx("--panel-left-width", size.height, wide),
        rightPanel: tokenPx("--panel-right-width", size.height, wide),
        drawerPeek: 0,
        drawerOpen: 0,
      };
      for (const panelsOpen of [true, false]) {
        layouts.push({
          name: `${size.width}×${size.height} ${panelsOpen ? "com painéis" : "sem painéis"}${notice ? " e aviso" : ""}`,
          size,
          insets: stageInsets(sizes, { drawerMode: false, panelsOpen, drawerOpen: false }),
        });
      }
    }
    for (const size of drawer) {
      const sizes = {
        header: tokenPx("--header-height", size.height, MEDIA.drawer),
        notice,
        leftPanel: 0,
        rightPanel: 0,
        drawerPeek: tokenPx("--drawer-peek", size.height),
        drawerOpen: tokenPx("--drawer-open", size.height),
      };
      for (const drawerOpen of [false, true]) {
        layouts.push({
          name: `${size.width}×${size.height} gaveta ${drawerOpen ? "aberta" : "recolhida"}${notice ? " e aviso" : ""}`,
          size,
          insets: stageInsets(sizes, { drawerMode: true, panelsOpen: true, drawerOpen }),
        });
      }
    }
  }
  return layouts;
}

const LAYOUTS: StageLayout[] = [
  ...ASPECTS.map((aspect) => ({
    name: `${aspect.toFixed(2)} sem interface`,
    size: { width: CANVAS_HEIGHT * aspect, height: CANVAS_HEIGHT },
    insets: NO_INSETS,
  })),
  ...editorLayouts(),
  ...setupPageLayouts(),
];

function patchMesh({ position, rotation, size: [width, height] }: RoomPatch): Mesh {
  // Só a face da frente, como na cena: um plano virado ao contrário não cobre nada.
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial());
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.updateMatrixWorld();
  return mesh;
}

/** Câmera como a `FixedCamera` monta: a pose com o deslocamento, no formato do canvas. */
function cameraAt(pose: CameraPose, size: StageSize) {
  const camera = new PerspectiveCamera(50, size.width / size.height, CAMERA_NEAR, CAMERA_FAR);
  applyPose(camera, pose);
  return camera;
}

function cameraFor(view: CameraViewId, desk: DeskModelId, { size, insets }: StageLayout) {
  return cameraAt(poseInStage(cameraViewFor(view, desk), size, insets), size);
}

function plainLayout(aspect: number): StageLayout {
  return { name: "", size: { width: CANVAS_HEIGHT * aspect, height: CANVAS_HEIGHT }, insets: NO_INSETS };
}

/** Pontos do quadro (em coordenadas normalizadas) cujo raio não acerta superfície nenhuma antes do plano de corte. */
function uncoveredPoints(camera: PerspectiveCamera, surfaces: readonly Mesh[]): Vector2[] {
  const raycaster = new Raycaster();
  raycaster.near = CAMERA_NEAR;
  raycaster.far = CAMERA_FAR;
  const missed: Vector2[] = [];
  for (let row = 0; row < GRID; row += 1) {
    for (let column = 0; column < GRID; column += 1) {
      const point = new Vector2((column / (GRID - 1)) * 2 - 1, (row / (GRID - 1)) * 2 - 1);
      raycaster.setFromCamera(point, camera);
      if (raycaster.intersectObjects([...surfaces], false).length === 0) {
        missed.push(point);
      }
    }
  }
  return missed;
}

const ROOM_ONLY = ROOM_PATCHES.map(patchMesh);
const ROOM_AND_SURROUND = [...ROOM_PATCHES, ...SURROUND_PATCHES].map(patchMesh);

const CASES = DESK_MODEL_IDS.flatMap((desk) =>
  CAMERA_VIEW_IDS.flatMap((view) => LAYOUTS.map((layout) => ({ desk, view, layout }))),
);

/** O cartão, a folha e os painéis abrindo e fechando, e a gaveta subindo e descendo: o mesmo canvas, outra faixa. */
const TOGGLES = [...editorLayouts(), ...setupPageLayouts()].flatMap((layout, _, all) => {
  const closed = all.find(
    (other) =>
      other !== layout &&
      other.size === layout.size &&
      other.insets.top === layout.insets.top &&
      (other.insets.left < layout.insets.left || other.insets.bottom < layout.insets.bottom),
  );
  return closed ? [{ name: layout.name, size: layout.size, from: closed.insets, to: layout.insets }] : [];
});

describe("o quarto cobre o quadro inteiro da câmera", () => {
  it("há casos com e sem interface, nos dois modos", () => {
    expect(LAYOUTS.length).toBeGreaterThan(40);
    expect(TOGGLES.length).toBeGreaterThan(10);
  });

  it.each(DESK_MODEL_IDS)("%s: em toda vista, formato e interface por cima, só se vê chão e parede", (desk) => {
    const gaps = CASES.filter((entry) => entry.desk === desk).flatMap(({ view, layout }) => {
      const missed = uncoveredPoints(cameraFor(view, desk, layout), ROOM_AND_SURROUND);
      return missed.length > 0
        ? [`${view} ${layout.name}: ${missed.length} pontos, ex. ${missed[0]?.toArray().join(", ")}`]
        : [];
    });
    expect(gaps).toEqual([]);
  });

  it.each(DESK_MODEL_IDS)("%s: no meio da troca entre a frontal e a 3/4, também", (desk) => {
    const [from, to] = CAMERA_VIEW_IDS.map((view) => cameraViewFor(view, desk));
    const gaps = LAYOUTS.flatMap(({ name, size, insets }) =>
      [0.25, 0.5, 0.75].flatMap((progress) => {
        const pose = interpolatePose(poseInStage(from!, size, insets), poseInStage(to!, size, insets), progress);
        const missed = uncoveredPoints(cameraAt(pose, size), ROOM_AND_SURROUND);
        return missed.length > 0 ? [`${name} ${progress}: ${missed.length} pontos`] : [];
      }),
    );
    expect(gaps).toEqual([]);
  });

  it.each(DESK_MODEL_IDS)("%s: no meio da recentralização, ao abrir ou fechar painel ou gaveta, também", (desk) => {
    const gaps = CAMERA_VIEW_IDS.flatMap((view) =>
      TOGGLES.flatMap(({ name, size, from, to }) =>
        [0.25, 0.5, 0.75].flatMap((progress) => {
          const cameraView = cameraViewFor(view, desk);
          const pose = interpolatePose(poseInStage(cameraView, size, from), poseInStage(cameraView, size, to), progress);
          const missed = uncoveredPoints(cameraAt(pose, size), ROOM_AND_SURROUND);
          return missed.length > 0 ? [`${view} ${name} ${progress}: ${missed.length} pontos`] : [];
        }),
      ),
    );
    expect(gaps).toEqual([]);
  });

  it("sem a continuação, a frontal da cena larga do editor via o fundo embaixo à direita (a quina clara)", () => {
    const missed = uncoveredPoints(cameraFor("frontal", "desk_120", plainLayout(912 / 480)), ROOM_ONLY);
    expect(missed.length).toBeGreaterThan(0);
    expect(missed.every((point) => point.x > 0.5 && point.y < 0)).toBe(true);
  });

  it("sem a continuação, o card em story da mesa de 160 cm via o fundo acima das paredes", () => {
    const missed = uncoveredPoints(cameraFor("frontal", "desk_160", plainLayout(9 / 16)), ROOM_ONLY);
    expect(missed.length).toBeGreaterThan(0);
    expect(missed.every((point) => point.y > 0.5)).toBe(true);
  });
});

describe("a continuação do quarto", () => {
  const planeKey = (box: Box3, axis: "x" | "y" | "z") => `${axis}=${box.min[axis].toFixed(4)}`;
  const flatAxis = (box: Box3) => (["x", "y", "z"] as const).find((axis) => box.min[axis] === box.max[axis]);

  /** Área de sobreposição de dois retângulos no plano perpendicular a `flat`. */
  function overlapArea(a: Box3, b: Box3, flat: "x" | "y" | "z"): number {
    return (["x", "y", "z"] as const)
      .filter((axis) => axis !== flat)
      .map((axis) => Math.max(0, Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis])))
      .reduce((area, side) => area * side, 1);
  }

  const boxes = (patches: readonly RoomPatch[]) =>
    patches.map((patch) => {
      const box = new Box3().setFromObject(patchMesh(patch));
      // Arredonda o plano: o giro deixa resíduos na casa de 1e-16.
      for (const axis of ["x", "y", "z"] as const) {
        box.min[axis] = Number(box.min[axis].toFixed(9));
        box.max[axis] = Number(box.max[axis].toFixed(9));
      }
      return box;
    });

  it("fica nos planos do quarto e não sobrepõe nada dele (sem disputa de profundidade)", () => {
    const room = boxes(ROOM_PATCHES);
    const surround = boxes(SURROUND_PATCHES);
    const roomPlanes = new Set(room.map((box) => planeKey(box, flatAxis(box)!)));
    for (const box of surround) {
      const axis = flatAxis(box);
      expect(axis).toBeDefined();
      expect(roomPlanes.has(planeKey(box, axis!))).toBe(true);
      const samePlane = [...room, ...surround].filter(
        (other) => other !== box && flatAxis(other) === axis && planeKey(other, axis!) === planeKey(box, axis!),
      );
      expect(samePlane.length).toBeGreaterThan(0);
      for (const other of samePlane) {
        expect(overlapArea(box, other, axis!)).toBe(0);
      }
    }
  });
});
