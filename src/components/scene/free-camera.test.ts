import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { DESK_ANCHORS, ROOM, type Vec3 } from "@/lib/scene/anchors";
import type { SolidBox } from "@/lib/scene/desk-solids";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import { NO_INSETS } from "@/lib/ui/stage-insets";
import { LAYOUTS, plainLayout, TOGGLES, type StageLayout } from "@/test/stage-layouts";
import {
  applyPose,
  CAMERA_NEAR,
  CAMERA_VIEW_IDS,
  cameraViewFor,
  poseInStage,
  type CameraPose,
  type CameraView,
} from "./camera";
import {
  CAMERA_ROOM,
  cameraInRoom,
  clampToRoom,
  FAR_ZOOM,
  lerpOrbit,
  MAIN_PITCH,
  MIN_ZOOM_DISTANCE,
  orbitFits,
  orbitOfView,
  orbitPose,
  orbitPosition,
  outsideSolids,
  poseInRoom,
  roomHitDistance,
  rotateOrbit,
  sameOrbit,
  settleOrbit,
  showsOnlyRoom,
  SOLID_CLEARANCE,
  startPose,
  viewInRoom,
  viewLimits,
  zoomOrbit,
  type FreeOrbit,
  type OrbitStage,
} from "./free-camera";

const WIDE = plainLayout(16 / 9);
const VIEW = cameraViewFor("tres_quartos", "desk_120");

function stageOf(view: CameraView = VIEW, { size, insets }: StageLayout = WIDE): OrbitStage {
  return { view, size, insets, limits: viewLimits(view) };
}

/** Onde o ponto aparece no canvas, em px, com a câmera na pose. */
function onScreen(point: Vec3, pose: CameraPose, stage: OrbitStage): { x: number; y: number } {
  const camera = new PerspectiveCamera(50, stage.size.width / stage.size.height);
  applyPose(camera, pose);
  const projected = new Vector3(...point).project(camera);
  return { x: ((projected.x + 1) / 2) * stage.size.width, y: ((1 - projected.y) / 2) * stage.size.height };
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Passos pequenos na mesma direção, como um arrasto: os azimutes de cada passo. */
function dragYaw(stage: OrbitStage, step: number, count: number): number[] {
  let orbit = orbitOfView(stage.view);
  const yaws = [orbit.yaw];
  for (let index = 0; index < count; index += 1) {
    orbit = rotateOrbit(orbit, step, 0, stage);
    expect(orbitFits(orbit, stage)).toBe(true);
    yaws.push(orbit.yaw);
  }
  return yaws;
}

/** Gerador pseudoaleatório com semente (mulberry32): o passeio é o mesmo a cada execução. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

describe("a órbita", () => {
  it.each(DESK_MODEL_IDS)("%s: reproduz as vistas fixas (com e sem prateleira)", (desk) => {
    for (const id of CAMERA_VIEW_IDS) {
      for (const shelf of [false, true]) {
        const view = cameraViewFor(id, desk, shelf);
        const orbit = orbitOfView(view);
        expect(orbit.pivot).toEqual(view.target);
        orbitPosition(orbit).forEach((value, axis) => expect(value).toBeCloseTo(view.position[axis]!, 9));
      }
    }
  });

  it("parada, a câmera fica na vista de sempre", () => {
    const stage = stageOf(VIEW, LAYOUTS.find((layout) => layout.insets.left > 0)!);
    expect(startPose(stage)).toEqual(poseInStage(VIEW, stage.size, stage.insets));
  });

  it("o caminho entre duas órbitas gira pelo lado mais curto", () => {
    const from: FreeOrbit = { pivot: [0, 1, 0], yaw: Math.PI - 0.1, pitch: 0.2, distance: 2 };
    const to: FreeOrbit = { ...from, yaw: -Math.PI + 0.1 };
    expect(lerpOrbit(from, to, 0.5).yaw).toBeCloseTo(Math.PI);
    expect(sameOrbit(lerpOrbit(from, to, 1), to)).toBe(true);
  });
});

describe("o quarto para os raios", () => {
  const origin = new Vector3(1, 1.5, 2);

  it("um raio para a parede de fundo acerta nela; para a direita, acima do chão, não acerta nada", () => {
    expect(roomHitDistance(origin, new Vector3(0, 0, -1))).toBeCloseTo(2 - ROOM.backWallZ);
    expect(roomHitDistance(origin, new Vector3(1, 0.05, 0).normalize())).toBe(Infinity);
    expect(roomHitDistance(origin, new Vector3(0, -1, 0))).toBeCloseTo(1.5);
  });

  it("de trás de uma parede, a face de trás não conta", () => {
    const behind = new Vector3(1, 1.5, ROOM.backWallZ - 0.5);
    expect(roomHitDistance(behind, new Vector3(0, 0, 1))).toBe(Infinity);
  });

  it("as vistas fixas mostram só o quarto em todo formato e interface", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const id of CAMERA_VIEW_IDS) {
        const view = cameraViewFor(id, desk);
        for (const layout of LAYOUTS) {
          expect(showsOnlyRoom(poseInStage(view, layout.size, layout.insets), layout.size)).toBe(true);
          expect(orbitFits(orbitOfView(view), stageOf(view, layout))).toBe(true);
        }
      }
    }
  });

  it("olhar para os lados abertos, no nível do horizonte, mostra o lado de fora", () => {
    const pose: CameraPose = { position: [1, 1.2, 2], target: [3, 1.2, 4], fov: 40 };
    expect(showsOnlyRoom(pose, WIDE.size)).toBe(false);
  });

  it("um plano de corte além da parede mais perto mostra o lado de fora", () => {
    const pose: CameraPose = { position: [0, 1, 0.3], target: [0, 1, -1], fov: 40 };
    expect(showsOnlyRoom(pose, WIDE.size)).toBe(true);
    expect(showsOnlyRoom({ ...pose, near: 0.8 }, WIDE.size)).toBe(false);
  });

  it("numa pose de passagem, o plano de corte maior para antes da parede", () => {
    const pose: CameraPose = { position: [0, 1, 0.3], target: [0, 1, -1], fov: 40, near: 0.8 };
    const fitted = poseInRoom(pose, WIDE.size);
    expect(fitted).not.toBeNull();
    expect(fitted!.near!).toBeLessThan(0.3 - ROOM.backWallZ);
    expect(showsOnlyRoom(fitted!, WIDE.size)).toBe(true);
    // Com o plano de corte padrão, nada a mudar; olhando para fora, nada a fazer.
    expect(poseInRoom({ ...pose, near: undefined }, WIDE.size)).toEqual({ ...pose, near: undefined });
    expect(poseInRoom({ position: [1, 1.2, 2], target: [3, 1.2, 4], fov: 40 }, WIDE.size)).toBeNull();
  });
});

describe("os limites da câmera", () => {
  it("a câmera fica no quarto, com folga das paredes e do chão, e abaixo da altura máxima", () => {
    expect(cameraInRoom([0, 1, 1])).toBe(true);
    expect(cameraInRoom([ROOM.leftWallX + CAMERA_ROOM.wallClearance / 2, 1, 1])).toBe(false);
    expect(cameraInRoom([0, 1, ROOM.backWallZ + CAMERA_ROOM.wallClearance / 2])).toBe(false);
    expect(cameraInRoom([0, CAMERA_ROOM.floorClearance / 2, 1])).toBe(false);
    expect(cameraInRoom([0, CAMERA_ROOM.maxHeight + 0.01, 1])).toBe(false);
    expect(cameraInRoom([ROOM.leftWallX + ROOM.width + 0.01, 1, 1])).toBe(false);
    expect(cameraInRoom([0, 1, ROOM.backWallZ + ROOM.depth + 0.01])).toBe(false);
  });

  it("o pivô fica no quarto e acima do chão", () => {
    expect(clampToRoom([-5, -1, 9])).toEqual([ROOM.leftWallX, CAMERA_ROOM.pivotFloor, ROOM.backWallZ + ROOM.depth]);
    expect(clampToRoom([0, 0.7, 0])).toEqual([0, 0.7, 0]);
  });

  it("o zoom vai de 35 cm a um pouco além da vista", () => {
    const limits = viewLimits(VIEW);
    expect(limits.distance[0]).toBe(MIN_ZOOM_DISTANCE);
    expect(limits.distance[1]).toBeCloseTo(orbitOfView(VIEW).distance * FAR_ZOOM);
    expect(viewLimits(VIEW)).toBe(limits);
  });
});

describe("girar", () => {
  it.each(CAMERA_VIEW_IDS)("%s: para no limite de cada lado, sem pular nem voltar", (id) => {
    const stage = stageOf(cameraViewFor(id, "desk_120"));
    for (const step of [0.02, -0.02]) {
      const yaws = dragYaw(stage, step, 250);
      const moves = yaws.slice(1).map((yaw, index) => (yaw - yaws[index]!) * Math.sign(step));
      // Nunca volta, nenhum passo passa do pedido, e no fim ela para.
      expect(Math.min(...moves)).toBeGreaterThanOrEqual(-1e-12);
      expect(Math.max(...moves)).toBeLessThanOrEqual(Math.abs(step) + 1e-12);
      expect(moves.slice(-20).every((move) => move < 1e-9)).toBe(true);
      // De longe, a parede da esquerda segura a Frente em ~16°; o resto gira mais.
      expect(Math.abs(yaws.at(-1)! - yaws[0]!)).toBeGreaterThan(0.25);
    }
  });

  it("um passo grande para no primeiro limite, sem dar a volta por trás", () => {
    const stage = stageOf();
    const start = orbitOfView(VIEW);
    const small = dragYaw(stage, 0.02, 250).at(-1)!;
    const big = rotateOrbit(start, 12, 0, stage).yaw;
    expect(big).toBeCloseTo(small, 2);
  });

  it("travada de um lado, ainda sobe e desce", () => {
    const stage = stageOf();
    const atLimit = rotateOrbit(orbitOfView(VIEW), 6, 0, stage);
    const up = rotateOrbit(atLimit, 0.1, 0.1, stage);
    expect(up.pitch).toBeGreaterThan(atLimit.pitch);
    expect(orbitFits(up, stage)).toBe(true);
  });

  it("de cima, para na altura máxima ou nos 80°; de baixo, no nível do pivô", () => {
    const stage = stageOf();
    const top = rotateOrbit(orbitOfView(VIEW), 0, 3, stage);
    expect(orbitPosition(top)[1] > CAMERA_ROOM.maxHeight - 0.01 || top.pitch > MAIN_PITCH[1] - 0.01).toBe(true);
    const bottom = rotateOrbit(orbitOfView(VIEW), 0, -3, stage);
    expect(bottom.pitch).toBeGreaterThanOrEqual(MAIN_PITCH[0] - 1e-9);
    expect(orbitFits(bottom, stage)).toBe(true);
  });

  it("de perto, a câmera chega quase de cima", () => {
    const stage = stageOf();
    const keyboard = DESK_ANCHORS.desk_120.keyboard.position;
    let orbit = orbitOfView(VIEW);
    for (let step = 0; step < 40; step += 1) orbit = zoomOrbit(orbit, 0.8, keyboard, stage);
    const top = rotateOrbit(orbit, 0, 3, stage);
    expect(top.pitch).toBeGreaterThan(MathUtils.degToRad(70));
  });
});

describe("aproximar para onde aponta", () => {
  const stage = stageOf();
  const keyboard = DESK_ANCHORS.desk_120.keyboard.position;

  it("o ponto apontado fica no mesmo lugar da imagem, e o pivô vai junto para ele", () => {
    const start = orbitOfView(VIEW);
    const before = onScreen(keyboard, orbitPose(start, stage), stage);
    const closer = zoomOrbit(start, 0.7, keyboard, stage);
    const after = onScreen(keyboard, orbitPose(closer, stage), stage);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(closer.distance).toBeCloseTo(start.distance * 0.7);
    expect(distance(closer.pivot, keyboard)).toBeCloseTo(distance(start.pivot, keyboard) * 0.7);
    expect(closer.yaw).toBe(start.yaw);
    expect(closer.pitch).toBe(start.pitch);
  });

  it("chega a 35 cm do teclado e para", () => {
    let orbit = orbitOfView(VIEW);
    for (let step = 0; step < 60; step += 1) {
      orbit = zoomOrbit(orbit, 0.85, keyboard, stage);
      expect(orbitFits(orbit, stage)).toBe(true);
    }
    expect(distance(orbitPosition(orbit), keyboard)).toBeCloseTo(MIN_ZOOM_DISTANCE, 3);
    expect(zoomOrbit(orbit, 0.5, keyboard, stage)).toBe(orbit);
  });

  it("afastar no mesmo ponto faz o caminho de volta, até o limite de longe", () => {
    const start = orbitOfView(VIEW);
    const back = zoomOrbit(zoomOrbit(start, 0.5, keyboard, stage), 2, keyboard, stage);
    expect(sameOrbit(back, start)).toBe(true);
    let far = start;
    for (let step = 0; step < 20; step += 1) far = zoomOrbit(far, 1.3, null, stage);
    expect(far.distance).toBeLessThanOrEqual(stage.limits.distance[1] + 1e-9);
    expect(far.distance).toBeGreaterThan(start.distance);
    expect(orbitFits(far, stage)).toBe(true);
  });

  it("sem ponto, aproxima para o pivô, que fica parado", () => {
    const start = orbitOfView(VIEW);
    const closer = zoomOrbit(start, 0.8, null, stage);
    expect(closer.pivot).toEqual(start.pivot);
    expect(closer.distance).toBeCloseTo(start.distance * 0.8);
  });

  it("um ponto fora do quarto (a continuação do chão) vale como a borda do quarto", () => {
    const outside: Vec3 = [9, 0, 9];
    const closer = zoomOrbit(orbitOfView(VIEW), 0.8, outside, stage);
    expect(closer.pivot).toEqual(clampToRoom(closer.pivot));
    expect(orbitFits(closer, stage)).toBe(true);
  });
});

describe("a órbita acompanha o palco", () => {
  it("o cartão abrindo puxa a câmera de volta até caber, e o que já cabe fica", () => {
    let moved = 0;
    for (const { size, from, to } of TOGGLES) {
      const closed: OrbitStage = { ...stageOf(), size, insets: from };
      const open: OrbitStage = { ...closed, insets: to };
      for (const yaw of [6, -6]) {
        const orbit = rotateOrbit(orbitOfView(VIEW), yaw, 0, closed);
        const settled = settleOrbit(orbit, open);
        expect(orbitFits(settled, open)).toBe(true);
        if (settled === orbit) continue;
        moved += 1;
        expect(Math.abs(settled.yaw - VIEW_YAW)).toBeLessThan(Math.abs(orbit.yaw - VIEW_YAW));
      }
    }
    expect(moved).toBeGreaterThan(0);
  });
});

const VIEW_YAW = orbitOfView(VIEW).yaw;

describe("passeio aleatório", () => {
  it.each(DESK_MODEL_IDS)("%s: girar e aproximar à vontade nunca sai do quarto", (desk) => {
    const next = random(desk.length * 7919);
    const layouts = [WIDE, plainLayout(390 / 844), ...LAYOUTS.filter((_, index) => index % 9 === 0)];
    for (const id of CAMERA_VIEW_IDS) {
      const view = cameraViewFor(id, desk, next() < 0.5);
      for (const layout of layouts) {
        const stage = stageOf(view, layout);
        let orbit = orbitOfView(view);
        for (let step = 0; step < 60; step += 1) {
          const roll = next();
          if (roll < 0.6) {
            orbit = rotateOrbit(orbit, (next() - 0.5) * 1.2, (next() - 0.5) * 0.8, stage);
          } else {
            const focus: Vec3 = [
              ROOM.leftWallX + next() * ROOM.width,
              next() * 1.5,
              ROOM.backWallZ + next() * 2,
            ];
            orbit = zoomOrbit(orbit, roll < 0.85 ? 0.6 : 1.6, focus, stage);
          }
          expect(orbitFits(orbit, stage)).toBe(true);
          expect(cameraInRoom(orbitPosition(orbit))).toBe(true);
        }
      }
    }
  });
});

describe("a vista que não cabe no quarto", () => {
  const behindWall: CameraView = {
    id: "interior",
    label: "Por dentro",
    position: [0, 1, ROOM.backWallZ - 0.5],
    target: [0, 1, 0.5],
    fov: 38,
    minHorizontalFov: 30,
  };

  it("chega mais perto e o campo de visão abre na mesma medida", () => {
    const fitted = viewInRoom(behindWall);
    expect(cameraInRoom(fitted.position)).toBe(true);
    const share = distance(fitted.position, fitted.target) / distance(behindWall.position, behindWall.target);
    expect(share).toBeLessThan(1);
    const halfTan = (fov: number) => Math.tan(MathUtils.degToRad(fov) / 2);
    expect(halfTan(fitted.fov) * share).toBeCloseTo(halfTan(behindWall.fov), 3);
    expect(halfTan(fitted.minHorizontalFov) * share).toBeCloseTo(halfTan(behindWall.minHorizontalFov), 3);
  });

  it("a que cabe fica igual", () => {
    expect(viewInRoom(VIEW)).toBe(VIEW);
  });

  /** Uma caixa de 20 cm em volta de um ponto. */
  const around = ([x, y, z]: Vec3, half = 0.1): SolidBox => ({
    min: [x - half, y - half, z - half],
    max: [x + half, y + half, z + half],
  });

  it("dentro de uma peça, chega mais perto até sair dela, com a folga", () => {
    const solid = around(VIEW.position);
    const fitted = viewInRoom(VIEW, [solid]);
    expect(outsideSolids(fitted.position, [solid])).toBe(true);
    expect(fitted.fov).toBeGreaterThan(VIEW.fov);
    // Logo depois da folga: não chega mais perto do que precisa.
    const out = distance(fitted.position, VIEW.position);
    expect(out).toBeGreaterThan(0.1 + SOLID_CLEARANCE - 1e-6);
    expect(out).toBeLessThan(Math.sqrt(3) * (0.1 + SOLID_CLEARANCE) + 0.01);
  });

  it("o alvo perto do chão (o gabinete baixo) ainda deixa a câmera chegar mais perto", () => {
    const low: CameraView = { ...behindWall, target: [0, 0.05, 0.5] };
    expect(cameraInRoom(low.target)).toBe(false);
    const fitted = viewInRoom(low);
    expect(fitted).not.toBe(low);
    expect(cameraInRoom(fitted.position)).toBe(true);
  });

  it("uma peça que vai até perto do alvo não deixa a câmera passar do mínimo: a vista fica igual", () => {
    const length = distance(VIEW.position, VIEW.target);
    const solid = around(VIEW.position, length - 0.2);
    expect(viewInRoom(VIEW, [solid], MIN_ZOOM_DISTANCE)).toBe(VIEW);
  });

  it("a câmera não fica numa peça: a órbita não cabe ali e o giro para antes dela", () => {
    const stage = stageOf();
    const entry = orbitOfView(VIEW);
    const turned = rotateOrbit(entry, 0.5, 0, stage);
    const solid = around(orbitPosition(turned), 0.05);
    const blocked: OrbitStage = { ...stage, limits: { ...stage.limits, obstacles: [solid] } };
    expect(orbitFits(turned, blocked)).toBe(false);
    const stopped = rotateOrbit(entry, 0.5, 0, blocked);
    expect(stopped.yaw).toBeGreaterThan(entry.yaw);
    expect(stopped.yaw).toBeLessThan(turned.yaw);
    expect(outsideSolids(orbitPosition(stopped), [solid])).toBe(true);
  });

  it("presa numa peça (a órbita de agora não cabe), girar leva ao primeiro passo que cabe em vez de travar", () => {
    const stage = stageOf();
    const entry = orbitOfView(VIEW);
    const holding: OrbitStage = { ...stage, limits: { ...stage.limits, obstacles: [around(orbitPosition(entry), 0.05)] } };
    expect(orbitFits(entry, holding)).toBe(false);
    const out = rotateOrbit(entry, 0.5, 0, holding);
    expect(out.yaw).toBeGreaterThan(entry.yaw);
    expect(orbitFits(out, holding)).toBe(true);
    // Um passo que não sai dela: fica onde está.
    expect(rotateOrbit(entry, 0.001, 0, holding)).toEqual(entry);
  });

  it("sem interface, o plano de corte padrão", () => {
    expect(orbitPose(orbitOfView(VIEW), { ...stageOf(), insets: NO_INSETS }).near).toBeUndefined();
    expect(CAMERA_NEAR).toBeGreaterThan(0);
  });
});
