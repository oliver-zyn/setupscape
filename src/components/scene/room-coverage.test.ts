import { Box3, type PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { ROOM, type Vec3 } from "@/lib/scene/anchors";
import { DESK_MODEL_IDS, type DeskModelId } from "@/lib/scene/desks";
import { ROOM_PATCHES, SURROUND_PATCHES, type RoomPatch } from "@/lib/scene/room-surfaces";
import { cameraAt, patchMesh, ROOM_AND_SURROUND, ROOM_ONLY, uncoveredPoints } from "@/test/room-raycast";
import { LAYOUTS, plainLayout, TOGGLES, type StageLayout } from "@/test/stage-layouts";
import {
  CAMERA_VIEW_IDS,
  cameraViewFor,
  interpolatePose,
  poseInStage,
  type CameraViewId,
} from "./camera";
import {
  orbitOfView,
  orbitPose,
  poseInRoom,
  rotateOrbit,
  settleOrbit,
  startPose,
  viewLimits,
  zoomOrbit,
  type FreeOrbit,
  type OrbitStage,
} from "./free-camera";

function cameraFor(view: CameraViewId, desk: DeskModelId, { size, insets }: StageLayout) {
  return cameraAt(poseInStage(cameraViewFor(view, desk), size, insets), size);
}

const CASES = DESK_MODEL_IDS.flatMap((desk) =>
  CAMERA_VIEW_IDS.flatMap((view) => LAYOUTS.map((layout) => ({ desk, view, layout }))),
);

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

/**
 * As poses no limite da câmera livre: giro e inclinação até onde dá para
 * cada lado, o zoom até o fim para longe e para perto (no alvo e nos cantos
 * do fundo, onde o pivô anda junto) e esses limites combinados.
 */
function limitOrbits(stage: OrbitStage): FreeOrbit[] {
  const start = orbitOfView(stage.view);
  const far = zoomOrbit(start, 10, null, stage);
  const corners: Vec3[] = [
    [ROOM.leftWallX, 0, ROOM.backWallZ],
    [ROOM.leftWallX + ROOM.width, 0, ROOM.backWallZ],
  ];
  const nears = [stage.view.target, ...corners].map((focus) => zoomOrbit(start, 0.01, focus, stage));
  return [
    far,
    ...nears,
    rotateOrbit(start, 5, 0, stage),
    rotateOrbit(start, -5, 0, stage),
    rotateOrbit(start, 0, 5, stage),
    rotateOrbit(start, 0, -5, stage),
    rotateOrbit(far, 5, 5, stage),
    rotateOrbit(far, -5, 5, stage),
    rotateOrbit(far, 0, -5, stage),
    rotateOrbit(nears[1]!, 5, 0, stage),
    rotateOrbit(nears[2]!, -5, 5, stage),
  ];
}

function stageOf(view: CameraViewId, desk: DeskModelId, { size, insets }: Omit<StageLayout, "name">): OrbitStage {
  const cameraView = cameraViewFor(view, desk);
  return { view: cameraView, size, insets, limits: viewLimits(cameraView) };
}

/** A câmera entre as paredes, o chão e a altura delas (o quarto é aberto para a frente e para a direita). */
function insideRoom({ position: { x, y, z } }: PerspectiveCamera): boolean {
  return (
    x > ROOM.leftWallX &&
    x < ROOM.leftWallX + ROOM.width &&
    z > ROOM.backWallZ &&
    z < ROOM.backWallZ + ROOM.depth &&
    y > 0 &&
    y < ROOM.wallHeight
  );
}

/** As órbitas no limite de cada palco, calculadas uma vez para os testes abaixo. */
const limitsByStage = new Map<string, FreeOrbit[]>();

function limitOrbitsOf(view: CameraViewId, desk: DeskModelId, layout: Omit<StageLayout, "name">): FreeOrbit[] {
  const key = JSON.stringify([view, desk, layout.size, layout.insets]);
  let orbits = limitsByStage.get(key);
  if (!orbits) {
    orbits = limitOrbits(stageOf(view, desk, layout));
    limitsByStage.set(key, orbits);
  }
  return orbits;
}

const DESK_VIEWS = DESK_MODEL_IDS.flatMap((desk) => CAMERA_VIEW_IDS.map((view) => ({ desk, view })));

describe("a câmera livre no limite nunca mostra o lado de fora do quarto", () => {
  it("sem os limites, girar ou inclinar mostraria o lado de fora, e afastar tiraria a câmera do quarto", () => {
    const layout = plainLayout(16 / 9);
    const stage = stageOf("tres_quartos", "desk_120", layout);
    const start = orbitOfView(stage.view);
    const loose: FreeOrbit[] = [
      { ...start, yaw: start.yaw + 1.6 },
      { ...start, yaw: start.yaw - 1.6 },
      { ...start, pitch: -0.25 },
    ];
    for (const orbit of loose) {
      expect(uncoveredPoints(cameraAt(orbitPose(orbit, stage), layout.size), ROOM_AND_SURROUND).length).toBeGreaterThan(0);
    }
    // Longe, fora do quarto e olhando para dentro, os raios passam pelas costas das paredes: só a posição acusa.
    const far = cameraAt(orbitPose({ ...start, distance: start.distance * 2.5 }, stage), layout.size);
    expect(insideRoom(far)).toBe(false);
  });

  it.each(DESK_VIEWS)("$desk, partindo da $view: em todo formato e interface por cima", ({ desk, view }) => {
    const gaps = LAYOUTS.flatMap((layout) => {
      const stage = stageOf(view, desk, layout);
      return limitOrbitsOf(view, desk, layout).flatMap((orbit, index) => {
        const camera = cameraAt(orbitPose(orbit, stage), layout.size);
        const missed = uncoveredPoints(camera, ROOM_AND_SURROUND);
        return [
          ...(insideRoom(camera) ? [] : [`${layout.name} #${index}: câmera fora do quarto`]),
          ...(missed.length > 0 ? [`${layout.name} #${index}: ${missed.length} pontos`] : []),
        ];
      });
    });
    expect(gaps).toEqual([]);
  });

  it.each(DESK_MODEL_IDS)("%s: ao abrir ou fechar painel ou gaveta com a câmera no limite, ela se ajeita e continua no quarto", (desk) => {
    const gaps = CAMERA_VIEW_IDS.flatMap((view) =>
      TOGGLES.flatMap(({ name, size, from, to }) => {
        const after = stageOf(view, desk, { size, insets: to });
        return limitOrbitsOf(view, desk, { size, insets: from }).flatMap((orbit, index) => {
          const pose = orbitPose(settleOrbit(orbit, after), after);
          const missed = uncoveredPoints(cameraAt(pose, size), ROOM_AND_SURROUND);
          return missed.length > 0 ? [`${view} ${name} #${index}: ${missed.length} pontos`] : [];
        });
      }),
    );
    expect(gaps).toEqual([]);
  });

  it.each(DESK_MODEL_IDS)("%s: voltando do limite para a vista de partida, o caminho mostrado fica no quarto", (desk) => {
    const gaps = CAMERA_VIEW_IDS.flatMap((view) =>
      LAYOUTS.filter((_, index) => index % 3 === 0).flatMap((layout) => {
        const stage = stageOf(view, desk, layout);
        const home = startPose(stage);
        return limitOrbitsOf(view, desk, layout).flatMap((orbit, index) =>
          [0.25, 0.5, 0.75].flatMap((progress) => {
            // Como a `FreeCamera` desenha a troca: a pose do meio, com o plano de corte antes da parede, ou o fim.
            const pose = poseInRoom(interpolatePose(orbitPose(orbit, stage), home, progress), layout.size) ?? home;
            const missed = uncoveredPoints(cameraAt(pose, layout.size), ROOM_AND_SURROUND);
            return missed.length > 0 ? [`${view} ${layout.name} #${index} ${progress}: ${missed.length} pontos`] : [];
          }),
        );
      }),
    );
    expect(gaps).toEqual([]);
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
