import {
  Box3,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Vector2,
} from "three";
import { describe, expect, it } from "vitest";
import { DESK_MODEL_IDS, type DeskModelId } from "@/lib/scene/desks";
import { ROOM_PATCHES, SURROUND_PATCHES, type RoomPatch } from "@/lib/scene/room-surfaces";
import {
  applyPose,
  CAMERA_FAR,
  CAMERA_NEAR,
  CAMERA_VIEW_IDS,
  cameraViewFor,
  interpolatePose,
  poseForView,
  type CameraPose,
  type CameraViewId,
} from "./camera";

/**
 * Formatos do canvas: celular em pé (a cena na janela inteira), os cards
 * (story 9:16 e feed 4:5), quadrado, a cena de hoje no computador e telas
 * largas até 2560 × 1080.
 */
const ASPECTS = [390 / 844, 9 / 16, 4 / 5, 1, 4 / 3, 912 / 480, 16 / 9, 2560 / 1080];
/**
 * Deslocamento horizontal da vista (`setViewOffset`), em fração da largura:
 * centraliza o setup no espaço entre os painéis laterais.
 */
const OFFSETS = [-0.25, 0, 0.25];
/** Pontos de amostra por lado da grade, das bordas ao centro do quadro. */
const GRID = 17;
/** Tamanho virtual do canvas, só para o deslocamento em pixels. */
const CANVAS_HEIGHT = 1000;

function patchMesh({ position, rotation, size: [width, height] }: RoomPatch): Mesh {
  // Só a face da frente, como na cena: um plano virado ao contrário não cobre nada.
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial());
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.updateMatrixWorld();
  return mesh;
}

function cameraAt(pose: CameraPose, aspect: number, offset: number) {
  const width = CANVAS_HEIGHT * aspect;
  const camera = new PerspectiveCamera(50, aspect, CAMERA_NEAR, CAMERA_FAR);
  camera.setViewOffset(width, CANVAS_HEIGHT, offset * width, 0, width, CANVAS_HEIGHT);
  applyPose(camera, pose);
  return camera;
}

function cameraFor(view: CameraViewId, desk: DeskModelId, aspect: number, offset: number) {
  return cameraAt(poseForView(cameraViewFor(view, desk), aspect), aspect, offset);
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
  CAMERA_VIEW_IDS.flatMap((view) =>
    ASPECTS.flatMap((aspect) => OFFSETS.map((offset) => ({ desk, view, aspect, offset }))),
  ),
);

describe("o quarto cobre o quadro inteiro da câmera", () => {
  it.each(DESK_MODEL_IDS)("%s: em toda vista, formato e deslocamento, só se vê chão e parede", (desk) => {
    const gaps = CASES.filter((entry) => entry.desk === desk).flatMap(({ view, aspect, offset }) => {
      const missed = uncoveredPoints(cameraFor(view, desk, aspect, offset), ROOM_AND_SURROUND);
      return missed.length > 0
        ? [`${view} ${aspect.toFixed(2)} ${offset}: ${missed.length} pontos, ex. ${missed[0]?.toArray().join(", ")}`]
        : [];
    });
    expect(gaps).toEqual([]);
  });

  it.each(DESK_MODEL_IDS)("%s: no meio da troca entre a frontal e a 3/4, também", (desk) => {
    const [from, to] = CAMERA_VIEW_IDS.map((view) => cameraViewFor(view, desk));
    const gaps = ASPECTS.flatMap((aspect) =>
      [0.25, 0.5, 0.75].flatMap((progress) =>
        OFFSETS.flatMap((offset) => {
          const pose = interpolatePose(poseForView(from!, aspect), poseForView(to!, aspect), progress);
          const missed = uncoveredPoints(cameraAt(pose, aspect, offset), ROOM_AND_SURROUND);
          return missed.length > 0 ? [`${aspect.toFixed(2)} ${progress} ${offset}: ${missed.length} pontos`] : [];
        }),
      ),
    );
    expect(gaps).toEqual([]);
  });

  it("sem a continuação, a frontal da cena larga do editor via o fundo embaixo à direita (a quina clara)", () => {
    const missed = uncoveredPoints(cameraFor("frontal", "desk_120", 912 / 480, 0), ROOM_ONLY);
    expect(missed.length).toBeGreaterThan(0);
    expect(missed.every((point) => point.x > 0.5 && point.y < 0)).toBe(true);
  });

  it("sem a continuação, o card em story da mesa de 160 cm via o fundo acima das paredes", () => {
    const missed = uncoveredPoints(cameraFor("frontal", "desk_160", 9 / 16, 0), ROOM_ONLY);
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
