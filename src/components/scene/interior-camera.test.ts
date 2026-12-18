import { readFileSync } from "node:fs";
import path from "node:path";
import { MathUtils, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { ROOM } from "@/lib/scene/anchors";
import { assembleScene, SECOND_MONITOR_TURN } from "@/lib/scene/assembly";
import type { SolidBox } from "@/lib/scene/desk-solids";
import { DESK_MODEL_IDS, drawersOnRight, type DeskModelId } from "@/lib/scene/desks";
import { itemBox } from "@/lib/scene/framing-subject";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import type { DrawerSide, PcPosition } from "@/lib/scene/slots";
import { cameraAt, ROOM_AND_SURROUND, uncoveredPoints } from "@/test/room-raycast";
import { editorLayouts, plainLayout, type StageLayout } from "@/test/stage-layouts";
import { CAMERA_NEAR, interpolatePose, nearForView, poseForView, type CameraPose } from "./camera";
import {
  cameraInRoom,
  MIN_ZOOM_DISTANCE,
  orbitFits,
  orbitOfView,
  orbitPose,
  orbitPosition,
  outsideSolids,
  rotateOrbit,
  startPose,
  zoomOrbit,
  type FreeOrbit,
  type OrbitStage,
} from "./free-camera";
import {
  INTERIOR_FAR_ZOOM,
  INTERIOR_TURN,
  interiorCameraView,
  interiorLimits,
  interiorObstacles,
  interiorSubjectOf,
  type InteriorSubject,
} from "./interior-camera";

/** Um gabinete torre média na mesa, espelhado como na cena: o vidro fica em +X do mundo. */
const CASE: InteriorSubject = { position: [0.4, 0.75, -0.1], rotationY: 0, mirrorX: true, size: [0.21, 0.45, 0.45] };

function offsetOf(subject: InteriorSubject): Vector3 {
  const view = interiorCameraView(subject);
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
    const turned = offsetOf({ ...CASE, position: [0.4, 0.75, 1], rotationY: Math.PI / 2 });
    const straight = offsetOf(CASE);
    expect(turned.x).toBeCloseTo(straight.z);
    expect(turned.z).toBeCloseTo(-straight.x);
  });

  it("afasta para o gabinete maior caber", () => {
    const big = offsetOf({ ...CASE, size: [0.24, 0.55, 0.52] });
    expect(big.length()).toBeGreaterThan(offsetOf(CASE).length());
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

  it("com o vidro virado para a parede, a câmera chega mais perto e o campo de visão abre", () => {
    // O gabinete encostado na parede da esquerda, virado para ela: a vista de sempre ficaria atrás da parede.
    const facingWall: InteriorSubject = { ...CASE, position: [ROOM.leftWallX + 0.6, 0, 1.5], mirrorX: false };
    const view = interiorCameraView(facingWall);
    expect(cameraInRoom(view.position)).toBe(true);
    expect(view.fov).toBeGreaterThan(interiorCameraView(CASE).fov);
    expect(new Vector3(...view.position).distanceTo(new Vector3(...view.target))).toBeLessThan(offsetOf(CASE).length());
  });
});

describe("os limites do interior", () => {
  const view = interiorCameraView(CASE);
  const limits = interiorLimits(CASE, view);
  const entry = orbitOfView(view);

  it("o giro vai de INTERIOR_TURN em volta da entrada, e a inclinação também", () => {
    const [min, max] = limits.yaw!;
    expect(min).toBeLessThan(entry.yaw);
    expect(max).toBeGreaterThan(entry.yaw);
    expect(max - min).toBeCloseTo(INTERIOR_TURN.yaw[1] - INTERIOR_TURN.yaw[0]);
    expect(limits.pitch[0]).toBeCloseTo(entry.pitch + INTERIOR_TURN.pitch[0]);
    expect(limits.pitch[1]).toBeCloseTo(entry.pitch + INTERIOR_TURN.pitch[1]);
  });

  it("o zoom vai de 35 cm até um pouco além da entrada", () => {
    expect(limits.distance[0]).toBe(MIN_ZOOM_DISTANCE);
    expect(limits.distance[1]).toBeCloseTo(entry.distance * INTERIOR_FAR_ZOOM);
  });

  it("a câmera fica do lado de fora do vidro", () => {
    const { point, normal } = limits.side!;
    const along = (position: readonly number[]) =>
      (position[0]! - point[0]) * normal[0] + (position[1]! - point[1]) * normal[1] + (position[2]! - point[2]) * normal[2];
    expect(along(view.position)).toBeGreaterThan(0);
    expect(along(view.target)).toBeLessThan(0);
  });
});

const ROOT = process.cwd();

function loadManifest(): ModelManifest {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
}

const MANIFEST = loadManifest();

interface PcCase {
  desk: DeskModelId;
  posicao: PcPosition;
  shelf: boolean;
  gaveteiro?: DrawerSide;
}

function sceneOf({ desk, posicao, shelf, gaveteiro }: PcCase): Scene {
  const empty = createEmptyScene();
  return {
    ...empty,
    mesa: { ...empty.mesa, modelo: desk, ...(gaveteiro ? { gaveteiro } : {}) },
    ...(shelf ? { prateleira: {} } : {}),
    itens: [
      { slot: "pc", tamanho: "medio", posicao },
      { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
      { slot: "teclado", formato: "full" },
      { slot: "mouse" },
      { slot: "cadeira", tipo: "ergonomica" },
    ],
  };
}

interface Interior {
  subject: InteriorSubject;
  /** A mesa e as outras peças da cena, em que a câmera não entra. */
  obstacles: SolidBox[];
}

function interiorOf(pcCase: PcCase): Interior {
  const { items } = assembleScene(sceneOf(pcCase), MANIFEST);
  const pc = items.find((item) => item.slot === "pc");
  if (!pc) throw new Error("o gabinete não foi desenhado");
  const mirrored = drawersOnRight(pcCase.desk, pcCase.gaveteiro);
  return { subject: interiorSubjectOf(pc), obstacles: interiorObstacles(pc, items, pcCase.desk, mirrored) };
}

function subjectOf(pcCase: PcCase): InteriorSubject {
  return interiorOf(pcCase).subject;
}

/**
 * As mesas pedidas (120, 160 e em L, a 120 com o gaveteiro à direita, que
 * leva o gabinete do chão para perto da parede da esquerda, e a de dois
 * gaveteiros, com o gabinete do chão ao lado dela), o gabinete no chão
 * (encostado na parede de fundo) e nos dois lados da mesa, com e sem
 * prateleira.
 */
const PC_CASES: PcCase[] = [
  ...(["desk_120", "desk_160", "desk_l"] as const).flatMap((desk) =>
    (["chao", "mesa_direita", "mesa_esquerda"] as const).flatMap((posicao) =>
      [false, true].map((shelf) => ({ desk, posicao, shelf })),
    ),
  ),
  ...[false, true].map((shelf) => ({ desk: "desk_120_drawers" as const, posicao: "chao" as const, shelf, gaveteiro: "direita" as const })),
  ...[false, true].map((shelf) => ({ desk: "desk_160_drawers" as const, posicao: "chao" as const, shelf })),
];

/** O interior só existe no editor: as janelas do editor (uma parte delas) e os formatos sem interface mais comuns. */
const INTERIOR_LAYOUTS: StageLayout[] = [
  plainLayout(16 / 9),
  plainLayout(390 / 844),
  ...editorLayouts().filter((_, index) => index % 3 === 0),
];

/** As poses no limite: zoom para longe e para perto, giro e inclinação extremos, e combinados (o print da 019). */
function extremes(stage: OrbitStage): FreeOrbit[] {
  const entry = orbitOfView(stage.view);
  const far = zoomOrbit(entry, 10, null, stage);
  const near = zoomOrbit(entry, 0.01, stage.view.target, stage);
  return [
    entry,
    far,
    near,
    rotateOrbit(entry, 5, 0, stage),
    rotateOrbit(entry, -5, 0, stage),
    rotateOrbit(entry, 0, 5, stage),
    rotateOrbit(entry, 0, -5, stage),
    rotateOrbit(far, -5, -5, stage),
    rotateOrbit(far, 5, 5, stage),
    rotateOrbit(far, 5, -5, stage),
    rotateOrbit(near, -5, -5, stage),
    rotateOrbit(near, 5, -5, stage),
  ];
}

/**
 * Conferência independente (raios do three contra as malhas do quarto, não
 * a conta da câmera): toda linha do quadro acerta o quarto depois do plano
 * de corte da frente (nada do quarto é cortado: sem o branco de fora).
 */
function roomGaps(pose: CameraPose, { size }: OrbitStage): number {
  return uncoveredPoints(cameraAt(pose, size), ROOM_AND_SURROUND).length;
}

describe("o interior nas mesas, com o PC em cada lugar", () => {
  it("os casos mudam o lugar do gabinete", () => {
    const places = new Set(PC_CASES.map((pcCase) => JSON.stringify(subjectOf(pcCase).position)));
    expect(places.size).toBeGreaterThanOrEqual(6);
  });

  it.each(PC_CASES)("$desk, $posicao, prateleira $shelf: nenhuma pose no limite sai do quarto nem entra numa peça", (pcCase) => {
    const { subject, obstacles } = interiorOf(pcCase);
    const view = interiorCameraView(subject, obstacles);
    const limits = interiorLimits(subject, view, obstacles);
    expect(cameraInRoom(view.position)).toBe(true);
    // A entrada saiu de todas as peças: nenhuma ficou de fora dos limites.
    expect(limits.obstacles).toEqual(obstacles);
    const problems: string[] = [];
    for (const layout of INTERIOR_LAYOUTS) {
      const stage: OrbitStage = { view, size: layout.size, insets: layout.insets, limits };
      for (const [index, orbit] of extremes(stage).entries()) {
        const pose = orbitPose(orbit, stage);
        if (!orbitFits(orbit, stage)) problems.push(`${layout.name} #${index}: não cabe`);
        if (!cameraInRoom(orbitPosition(orbit))) problems.push(`${layout.name} #${index}: câmera fora do quarto`);
        if (!outsideSolids(orbitPosition(orbit), obstacles)) problems.push(`${layout.name} #${index}: câmera numa peça`);
        const gaps = roomGaps(pose, stage);
        if (gaps > 0) problems.push(`${layout.name} #${index}: ${gaps} raios sem quarto`);
      }
      expect(startPose(stage)).toEqual(orbitPose(orbitOfView(view), stage));
    }
    expect(problems).toEqual([]);
  });

  it("no chão, encostado na parede de fundo, o zoom para longe não corta a parede (o branco do print da 019)", () => {
    const subject = subjectOf({ desk: "desk_120", posicao: "chao", shelf: false });
    const view = interiorCameraView(subject);
    const stage: OrbitStage = { view, ...plainLayout(16 / 9), limits: interiorLimits(subject, view) };
    // O pior caso da órbita de antes: longe, para trás e para baixo.
    const worst = rotateOrbit(zoomOrbit(orbitOfView(view), 10, null, stage), -5, -5, stage);
    const pose = orbitPose(worst, stage);
    const toWall = pose.position[2] - ROOM.backWallZ;
    expect(pose.near!).toBeLessThan(toWall);
    expect(roomGaps(pose, stage)).toBe(0);
  });

  it("entrar e sair desliza com o plano de corte junto", () => {
    const inside = poseForView(interiorCameraView(CASE), 16 / 9);
    const outside = { ...inside, near: undefined };
    expect(interpolatePose(outside, inside, 0.5).near).toBeCloseTo((CAMERA_NEAR + inside.near!) / 2);
    expect(interpolatePose(inside, outside, 1).near).toBeCloseTo(CAMERA_NEAR);
    expect(interpolatePose(outside, outside, 0.5).near).toBeUndefined();
  });

  it("perto do gabinete, a câmera vê o interior quase de cima e de lado sem entrar nele", () => {
    const subject = subjectOf({ desk: "desk_120", posicao: "mesa_direita", shelf: false });
    const view = interiorCameraView(subject);
    const stage: OrbitStage = { view, ...plainLayout(16 / 9), limits: interiorLimits(subject, view) };
    const near = zoomOrbit(orbitOfView(view), 0.01, view.target, stage);
    expect(near.distance).toBeCloseTo(MIN_ZOOM_DISTANCE, 3);
    const top = rotateOrbit(near, 0, 5, stage);
    expect(top.pitch).toBeCloseTo(stage.limits.pitch[1], 3);
    expect(MathUtils.radToDeg(top.pitch)).toBeGreaterThan(40);
  });
});

describe("as peças em volta do gabinete", () => {
  it("são a mesa, as pernas e as outras peças da cena, sem o gabinete", () => {
    const pcCase = { desk: "desk_120", posicao: "chao", shelf: false } as const;
    const { items } = assembleScene(sceneOf(pcCase), MANIFEST);
    const pc = items.find((item) => item.slot === "pc")!;
    const obstacles = interiorObstacles(pc, items, pcCase.desk, false);
    // O tampo e as quatro pernas, o monitor, o teclado, o mouse e a cadeira (o assento e o encosto).
    expect(obstacles).toHaveLength(5 + 3 + 2);
    // O centro do gabinete, o alvo da entrada, não está em nenhuma.
    expect(outsideSolids(interiorCameraView(interiorSubjectOf(pc)).target, obstacles)).toBe(true);
  });

  it("com o gaveteiro à direita, a entrada do gabinete no chão sai da mesa: chega mais perto e o campo abre", () => {
    const { subject, obstacles } = interiorOf({ desk: "desk_120_drawers", posicao: "chao", shelf: false, gaveteiro: "direita" });
    const bare = interiorCameraView(subject);
    expect(outsideSolids(bare.position, obstacles)).toBe(false);
    const view = interiorCameraView(subject, obstacles);
    expect(outsideSolids(view.position, obstacles)).toBe(true);
    expect(cameraInRoom(view.position)).toBe(true);
    expect(view.fov).toBeGreaterThan(bare.fov);
    expect(new Vector3(...view.position).distanceTo(new Vector3(...view.target))).toBeGreaterThanOrEqual(MIN_ZOOM_DISTANCE);
  });

  it("na mesa à esquerda, girar para o lado do monitor para antes dele", () => {
    const { subject, obstacles } = interiorOf({ desk: "desk_120", posicao: "mesa_esquerda", shelf: false });
    const view = interiorCameraView(subject, obstacles);
    const layout = plainLayout(16 / 9);
    const free: OrbitStage = { view, ...layout, limits: interiorLimits(subject, view) };
    const blocked: OrbitStage = { view, ...layout, limits: interiorLimits(subject, view, obstacles) };
    const far = zoomOrbit(orbitOfView(view), 10, null, blocked);
    // Sem as peças, a câmera entraria no monitor ou no teclado.
    expect(outsideSolids(orbitPosition(rotateOrbit(far, -5, -5, free)), obstacles)).toBe(false);
    const stopped = rotateOrbit(far, -5, -5, blocked);
    expect(outsideSolids(orbitPosition(stopped), obstacles)).toBe(true);
    expect(orbitFits(stopped, blocked)).toBe(true);
  });

  it.each(DESK_MODEL_IDS.flatMap((desk) => (["direita", "esquerda"] as const).map((lado) => [desk, lado] as const)))(
    "%s: com dois monitores, o segundo à %s (girado para a cadeira) entra pela caixa girada, e a entrada do gabinete (no chão e na mesa do lado livre) fica fora de todas as peças",
    (desk, lado) => {
      const empty = createEmptyScene();
      // O lado livre do tampo é o oposto ao segundo.
      const freeSide = lado === "esquerda" ? "mesa_direita" : "mesa_esquerda";
      for (const posicao of ["chao", freeSide] as const) {
        const scene: Scene = {
          ...empty,
          mesa: { ...empty.mesa, modelo: desk },
          itens: [
            { slot: "pc", tamanho: "medio", posicao },
            { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
            { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem", ...(lado === "esquerda" ? { lado } : {}) },
            { slot: "teclado", formato: "full" },
            { slot: "mouse" },
            { slot: "cadeira", tipo: "ergonomica" },
          ],
        };
        const { items } = assembleScene(scene, MANIFEST);
        const pc = items.find((item) => item.slot === "pc");
        const second = items.find((item) => item.key === "monitor-1");
        if (!pc || !second) throw new Error("faltou o gabinete ou o segundo monitor");
        expect(second.rotationY).toBe((lado === "esquerda" ? 1 : -1) * SECOND_MONITOR_TURN);
        const obstacles = interiorObstacles(pc, items, desk, drawersOnRight(desk, undefined));
        expect(obstacles).toContainEqual(itemBox(second));
        const view = interiorCameraView(interiorSubjectOf(pc), obstacles);
        expect(outsideSolids(view.position, obstacles), `${posicao}`).toBe(true);
        expect(cameraInRoom(view.position), `${posicao}`).toBe(true);
      }
    },
  );

  it("uma peça de que a entrada não sai não entra nos limites: a câmera não fica presa", () => {
    const view = interiorCameraView(CASE);
    const [x, y, z] = view.position;
    const holding: SolidBox = { min: [x - 0.05, y - 0.05, z - 0.05], max: [x + 0.05, y + 0.05, z + 0.05] };
    const elsewhere: SolidBox = { min: [-1, 0, 1], max: [-0.9, 0.1, 1.1] };
    expect(interiorLimits(CASE, view, [holding, elsewhere]).obstacles).toEqual([elsewhere]);
  });
});
