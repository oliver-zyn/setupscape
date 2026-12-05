import { readFileSync } from "node:fs";
import path from "node:path";
import {
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { ROOM, type Vec3 } from "@/lib/scene/anchors";
import { assembleScene } from "@/lib/scene/assembly";
import { DESK_MODEL_IDS, type DeskModelId } from "@/lib/scene/desks";
import { framingSubject } from "@/lib/scene/framing-subject";
import { ROOM_PATCHES, SURROUND_PATCHES, type RoomPatch } from "@/lib/scene/room-surfaces";
import { createEmptyScene, type Scene, type SceneItem } from "@/lib/scene/schema";
import type { CardPart } from "@/lib/share-card/card-parts";
import { OG_CARD_FORMAT, SHARE_CARD_FORMATS, type CardFormat } from "@/lib/share-card/formats";
import { layoutShareCard, sceneFade, type CardScene } from "@/lib/share-card/layout";
import {
  applyPose,
  CAMERA_FAR,
  CAMERA_NEAR,
  CAMERA_VIEW_IDS,
  cameraViewFor,
  poseForView,
  type CameraPose,
  type CameraViewId,
} from "./camera";
import { FRAME_MARGIN, framedPose, MIN_DISTANCE_RATIO, NO_FRAME_INSETS, type FrameInsets } from "./framing";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function product(id: string, categoria: string, modelo: string, escala?: { x?: number; y?: number }): PublicProduct {
  return {
    id,
    categoria,
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id: modelo,
    params_3d: escala ? { escala } : {},
  } as unknown as PublicProduct;
}

const PRODUCTS = [
  product("gabinete", "pc_case", "pc_case_mid"),
  product("torre", "pc_case", "case_full"),
  product("gpu", "gpu", "gpu_3fan"),
  product("m27", "monitor", "monitor_27_flat"),
  product("m32", "monitor", "monitor_27_flat", { x: 1.19, y: 1.19 }),
  product("m34", "monitor", "monitor_27_flat", { x: 1.33, y: 0.99 }),
  product("cadeira", "chair", "chair_gaming"),
  product("ergonomica", "chair", "chair_ergonomic"),
  product("teclado", "keyboard", "keyboard_full"),
  product("planta", "plant", "plant_small"),
  product("luminaria", "lamp", "lamp_desk"),
];
const lookup = (id: string) => PRODUCTS.find((entry) => entry.id === id);

const pc: SceneItem = { slot: "pc", produto_id: "gabinete", config: { gpu: "gpu" } };
/** A torre completa (`case_full`, 0,58 m de altura), a maior da família. */
const tower: SceneItem = { slot: "pc", produto_id: "torre", config: { gpu: "gpu" } };
const chair: SceneItem = { slot: "cadeira", produto_id: "cadeira" };
const monitor = (produto_id: string, orientacao: "paisagem" | "retrato"): SceneItem => ({
  slot: "monitor",
  produto_id,
  orientacao,
});

/** Os casos que mais ocupam: dois monitores em retrato (27 e 32), dois em paisagem, ultrawide, a outra cadeira. */
const SETUPS = {
  "dois 27 em retrato": [pc, monitor("m27", "retrato"), monitor("m27", "retrato"), chair],
  "dois 32 em retrato": [pc, monitor("m32", "retrato"), monitor("m32", "retrato"), chair],
  "dois 27 em paisagem com extras": [
    pc,
    monitor("m27", "paisagem"),
    monitor("m27", "paisagem"),
    chair,
    { slot: "teclado", produto_id: "teclado" },
    { slot: "extra", produto_id: "luminaria" },
  ],
  "ultrawide e cadeira ergonômica": [pc, monitor("m34", "paisagem"), { slot: "cadeira", produto_id: "ergonomica" }],
  "torre completa no chão": [tower, monitor("m27", "paisagem"), monitor("m27", "paisagem"), chair],
  "torre completa na mesa": [tower, monitor("m27", "paisagem"), chair],
  "só a mesa": [],
} as const satisfies Readonly<Record<string, readonly SceneItem[]>>;

function sceneOn(desk: DeskModelId, itens: readonly SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens: [...itens] };
}

function subjectOf(desk: DeskModelId, itens: readonly SceneItem[]): Vec3[] {
  return framingSubject(assembleScene(sceneOn(desk, itens), lookup, MANIFEST).items, desk);
}

/** Lista de peças com nomes longos: a medida finge 0,55 em da fonte por letra. */
function cardParts(count: number): CardPart[] {
  return Array.from({ length: count }, (_, index) => ({
    label: `Categoria ${index}`,
    group: "pc" as const,
    name: `Peça de nome comprido número ${index}`,
  }));
}

const measure = (text: string, font: string) => text.length * Number(/(\d+)px/.exec(font)?.[1] ?? 16) * 0.55;

/** O lugar da cena em cada formato, com o card vazio e o cheio (a cena muda de altura). */
function sceneAreas(): { name: string; scene: CardScene }[] {
  const formats: CardFormat[] = [SHARE_CARD_FORMATS.story, SHARE_CARD_FORMATS.feed, OG_CARD_FORMAT];
  return formats.flatMap((format) =>
    [0, 5].map((count) => ({
      name: `${format.id} com ${count} peças`,
      scene: layoutShareCard(
        format,
        {
          title: count ? "Meu setup com um título de duas linhas no card" : null,
          parts: cardParts(count),
          link: "x.y/s/abc",
        },
        measure,
      ).scene,
    })),
  );
}

function cameraAt(pose: CameraPose, width: number, height: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(50, width / height, CAMERA_NEAR, CAMERA_FAR);
  applyPose(camera, pose);
  return camera;
}

/** Os pontos em pixels da imagem, a partir do canto superior esquerdo. */
function projected(points: readonly Vec3[], camera: PerspectiveCamera, width: number, height: number) {
  return points.map((point) => {
    const ndc = new Vector3(...point).project(camera);
    return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height, z: ndc.z };
  });
}

function boundsOf(points: readonly { x: number; y: number }[]) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Distância da câmera ao centro da caixa dos pontos. */
function distanceTo(points: readonly Vec3[], position: Vec3): number {
  const mid = (index: 0 | 1 | 2) =>
    (Math.min(...points.map((point) => point[index])) + Math.max(...points.map((point) => point[index]))) / 2;
  return new Vector3(...position).distanceTo(new Vector3(mid(0), mid(1), mid(2)));
}

function direction(pose: Pick<CameraPose, "position" | "target">): Vector3 {
  return new Vector3(...pose.target).sub(new Vector3(...pose.position)).normalize();
}

const AREAS = sceneAreas();
const CASES = DESK_MODEL_IDS.flatMap((desk) =>
  CAMERA_VIEW_IDS.flatMap((view) =>
    Object.entries(SETUPS).flatMap(([setup, itens]) =>
      AREAS.map((area) => ({ desk, view, setup, itens, area })),
    ),
  ),
);

/** Folga mínima esperada, em pixels: a margem menos um pixel de arredondamento. */
function marginOf({ width, height, fade }: CardScene): number {
  return FRAME_MARGIN * Math.min(width - fade.left - fade.right, height - fade.top - fade.bottom) - 1;
}

describe("framedPose: nenhuma peça principal cortada", () => {
  it("há casos das cinco mesas, nas duas vistas, nos três formatos", () => {
    expect(new Set(CASES.map((entry) => entry.desk)).size).toBe(5);
    expect(new Set(AREAS.map((area) => area.name.split(" ")[0]))).toEqual(new Set(["story", "feed", "og"]));
  });

  it.each(DESK_MODEL_IDS)("na %s, os dois monitores de 27 aparecem em retrato", (desk) => {
    const monitors = assembleScene(sceneOn(desk, SETUPS["dois 27 em retrato"]), lookup, MANIFEST).items.filter(
      (item) => item.slot === "monitor",
    );
    expect(monitors.map((item) => item.body.kind === "model" && item.body.portrait)).toEqual([true, true]);
  });

  it.each(CASES.map((entry) => [`${entry.desk}, ${entry.view}, ${entry.setup}, ${entry.area.name}`, entry] as const))(
    "%s: todos os cantos ficam na área útil, com a margem",
    (_, { desk, view, itens, area: { scene } }) => {
      const subject = subjectOf(desk, itens);
      const pose = framedPose(cameraViewFor(view, desk), subject, scene.width, scene.height, scene.fade);
      const points = projected(subject, cameraAt(pose, scene.width, scene.height), scene.width, scene.height);
      const bounds = boundsOf(points);
      const margin = marginOf(scene);
      expect(bounds.left).toBeGreaterThanOrEqual(scene.fade.left + margin);
      expect(bounds.right).toBeLessThanOrEqual(scene.width - scene.fade.right - margin);
      expect(bounds.top).toBeGreaterThanOrEqual(scene.fade.top + margin);
      expect(bounds.bottom).toBeLessThanOrEqual(scene.height - scene.fade.bottom - margin);
      // Na frente da câmera e antes do plano de corte de trás.
      for (const point of points) expect(Math.abs(point.z)).toBeLessThan(1);
    },
  );
});

describe("sceneFade", () => {
  it("são as faixas do card em cada formato: a imagem guardada ao salvar usa a do link", () => {
    for (const { name, scene } of AREAS) {
      expect(sceneFade(name.split(" ")[0] as "story" | "feed" | "og")).toEqual(scene.fade);
    }
  });
});

describe("framedPose: a câmera", () => {
  const story = AREAS.find((area) => area.name === "story com 5 peças")!.scene;

  it.each(CAMERA_VIEW_IDS.flatMap((view) => DESK_MODEL_IDS.map((desk) => [view, desk] as const)))(
    "%s na %s: olha na mesma direção e com o mesmo campo de visão da vista da tela",
    (view, desk) => {
      const own = cameraViewFor(view, desk);
      const subject = subjectOf(desk, SETUPS["dois 27 em retrato"]);
      const pose = framedPose(own, subject, story.width, story.height, story.fade);
      expect(direction(pose).angleTo(direction(own))).toBeLessThan(1e-9);
      expect(pose.fov).toBe(poseForView(own, story.width / story.height).fov);
    },
  );

  it("as peças ficam centradas na área útil e a dimensão mais justa encosta na margem", () => {
    const desk: DeskModelId = "desk_120";
    const subject = subjectOf(desk, SETUPS["dois 27 em retrato"]);
    const insets: FrameInsets = { top: 96, right: 0, bottom: 96, left: 0 };
    const [width, height] = [1080, 1000];
    const pose = framedPose(cameraViewFor("tres_quartos", desk), subject, width, height, insets);
    const bounds = boundsOf(projected(subject, cameraAt(pose, width, height), width, height));
    const margin = FRAME_MARGIN * Math.min(width, height - 192);
    const slack = {
      x: bounds.left - margin,
      y: bounds.top - (96 + margin),
    };
    expect(bounds.left + bounds.right).toBeCloseTo(width, 6);
    expect(bounds.top + bounds.bottom).toBeCloseTo(height, 6);
    expect(Math.min(slack.x, slack.y)).toBeCloseTo(0, 6);
  });

  it("com a área útil para um lado (a imagem do link), as peças vão para o meio dela", () => {
    const subject = subjectOf("desk_140", SETUPS["dois 27 em paisagem com extras"]);
    const insets: FrameInsets = { top: 0, right: 120, bottom: 0, left: 0 };
    const pose = framedPose(cameraViewFor("tres_quartos", "desk_140"), subject, 720, 630, insets);
    const bounds = boundsOf(projected(subject, cameraAt(pose, 720, 630), 720, 630));
    expect((bounds.left + bounds.right) / 2).toBeCloseTo(300, 6);
  });

  it("numa mesa vazia, não chega mais perto que a fração mínima da distância da tela", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const view of CAMERA_VIEW_IDS) {
        const own = cameraViewFor(view, desk);
        const subject = subjectOf(desk, []);
        const pose = framedPose(own, subject, 1080, 1350, NO_FRAME_INSETS);
        expect(distanceTo(subject, pose.position)).toBeGreaterThanOrEqual(
          MIN_DISTANCE_RATIO * distanceTo(subject, own.position) - 1e-9,
        );
      }
    }
  });

  it("sem pontos, é a pose da vista", () => {
    const own = cameraViewFor("frontal", "desk_l");
    expect(framedPose(own, [], 720, 630)).toEqual(poseForView(own, 720 / 630));
  });

  it("recusa faixas que não deixam área para a cena", () => {
    expect(() =>
      framedPose(cameraViewFor("frontal", "desk_120"), subjectOf("desk_120", []), 100, 100, {
        top: 60,
        right: 0,
        bottom: 40,
        left: 0,
      }),
    ).toThrow("área");
  });
});

function patchMesh({ position, rotation, size: [width, height] }: RoomPatch): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial());
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.updateMatrixWorld();
  return mesh;
}

const ROOM_MESHES = [...ROOM_PATCHES, ...SURROUND_PATCHES].map(patchMesh);
const GRID = 13;

describe("framedPose: o quarto cobre a imagem inteira", () => {
  const cases = DESK_MODEL_IDS.flatMap((desk) =>
    CAMERA_VIEW_IDS.flatMap((view: CameraViewId) =>
      AREAS.flatMap((area) =>
        (["dois 32 em retrato", "só a mesa"] as const).map(
          (setup) => [`${desk}, ${view}, ${setup}, ${area.name}`, desk, view, setup, area.scene] as const,
        ),
      ),
    ),
  );

  it.each(cases)("%s", (_, desk, view, setup, scene) => {
    const subject = subjectOf(desk, SETUPS[setup]);
    const pose = framedPose(cameraViewFor(view, desk), subject, scene.width, scene.height, scene.fade);
    // A câmera fica dentro do quarto, do lado aberto das paredes.
    const [x, y, z] = pose.position;
    expect(x).toBeGreaterThan(ROOM.leftWallX);
    expect(z).toBeGreaterThan(ROOM.backWallZ);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(ROOM.wallHeight);
    const camera = cameraAt(pose, scene.width, scene.height);
    const raycaster = new Raycaster();
    raycaster.near = CAMERA_NEAR;
    raycaster.far = CAMERA_FAR;
    const missed: string[] = [];
    for (let row = 0; row < GRID; row += 1) {
      for (let column = 0; column < GRID; column += 1) {
        const point = new Vector2((column / (GRID - 1)) * 2 - 1, (row / (GRID - 1)) * 2 - 1);
        raycaster.setFromCamera(point, camera);
        if (raycaster.intersectObjects(ROOM_MESHES, false).length === 0) missed.push(`${point.x},${point.y}`);
      }
    }
    expect(missed).toEqual([]);
  });
});
