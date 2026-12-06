import { readFileSync } from "node:fs";
import path from "node:path";
import { AdditiveBlending } from "three";
import { describe, expect, it } from "vitest";
import { createStarPoints, MAX_POINT_SIZE } from "@/components/scene/SceneStars";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { sceneProductIds } from "@/lib/panel/scene-products";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { ROOM } from "./anchors";
import { assembleScene, roomDecorFit, roomDecorShown, type AssembledItem } from "./assembly";
import { DESK_LAYOUTS, DESK_MODEL_IDS, mainTopRect, type DeskModelId } from "./desks";
import { resetRoomDecorColor, SceneEditError, setRoomDecor, setRoomDecorColor } from "./edit";
import { itemBox, type SubjectBox } from "./framing-subject";
import { backWallHook, HOOK_HEIGHT, LEFT_WALL_HOOK_SPAN, LEFT_WALL_ROTATION_Y, leftWallHook } from "./hook-spots";
import { QUALITY_SETTINGS } from "./quality";
import {
  mountOnSlatPanel,
  pieceBox,
  placeRug,
  placeSlatPanel,
  placeStool,
  RUG_SIZE,
  SLAT_PANEL_BOTTOM,
  SLAT_PANEL_SIZE,
  type SlatPanelPlacement,
  STOOL_SIZE,
  type WallMounts,
} from "./room-decor";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";
import { showsStars, STAR_BAND, STAR_COUNT, starColor, starField, TWINKLE, twinkleTime } from "./stars";

const ROOT = process.cwd();
const MANIFEST: ModelManifest = (() => {
  const result = parseModelManifest(
    JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown,
  );
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();
const MANUAL = (
  JSON.parse(readFileSync(path.join(ROOT, "data", "catalog", "manual.json"), "utf8")) as { produtos: PublicProduct[] }
).produtos;
const PRODUCTS: PublicProduct[] = [
  ...MANUAL,
  { id: "m27", categoria: "monitor", nome: "m27", marca: "M", specs: {}, modelo_3d_id: "monitor_27_flat", params_3d: {} },
  { id: "gab", categoria: "pc_case", nome: "Gabinete", marca: "M", specs: {}, modelo_3d_id: "pc_case_mid", params_3d: {} },
];
const lookup = (id: string) => PRODUCTS.find((product) => product.id === id);

const ALL_DECOR: NonNullable<Scene["decoracao"]> = { tapete: {}, banquinho: {}, painel_ripado: {} };
const MONITOR: SceneItem = { slot: "monitor", produto_id: "m27", orientacao: "paisagem" };
const FLOOR_CASE: SceneItem = { slot: "pc", produto_id: "gab", config: {}, posicao: "chao" };
const extra = (produto_id: string): SceneItem => ({ slot: "extra", produto_id });

function sceneWith(itens: SceneItem[], desk: DeskModelId = "desk_120", extraFields: Partial<Scene> = {}): Scene {
  const empty = createEmptyScene();
  return { ...empty, ...extraFields, mesa: { ...empty.mesa, modelo: desk }, itens };
}

const overlaps = (a: SubjectBox, b: SubjectBox) =>
  ([0, 1, 2] as const).every((axis) => a.min[axis] < b.max[axis] - 1e-9 && a.max[axis] > b.min[axis] + 1e-9);

describe("schema: decoracao (v3, opcional)", () => {
  it("aceita as três peças, com e sem cor, e normaliza a cor", () => {
    const result = parseScene({ ...createEmptyScene(), decoracao: { tapete: { cor: "#ABCDEF" }, banquinho: {}, painel_ripado: {} } });
    expect(result.ok && result.scene.decoracao).toEqual({ tapete: { cor: "#abcdef" }, banquinho: {}, painel_ripado: {} });
  });

  it("recusa peça desconhecida e cor fora do formato, em português", () => {
    const unknown = parseScene({ ...createEmptyScene(), decoracao: { cortina: {} } });
    expect(unknown).toEqual({ ok: false, error: 'decoracao: chave desconhecida: "cortina"' });
    const color = parseScene({ ...createEmptyScene(), decoracao: { tapete: { cor: "rosa" } } });
    expect(color.ok ? "" : color.error).toContain("decoracao.tapete.cor: cor inválida");
  });

  it("as cenas v1 e v2 migram sem o campo", () => {
    for (const versao of [1, 2]) {
      const result = parseScene({ ...createEmptyScene(), versao });
      expect(result.ok && result.scene.versao).toBe(3);
      expect(result.ok && "decoracao" in result.scene).toBe(false);
    }
  });
});

describe("edição do quarto vestido", () => {
  it("liga, pinta, volta à cor original e tirar a última peça tira o campo", () => {
    const empty = createEmptyScene();
    const rug = setRoomDecor(empty, "tapete", true);
    expect(rug.decoracao).toEqual({ tapete: {} });
    expect(setRoomDecor(rug, "tapete", true)).toBe(rug);
    const pink = setRoomDecorColor(rug, "tapete", "#EC8FB0");
    expect(pink.decoracao).toEqual({ tapete: { cor: "#ec8fb0" } });
    expect(resetRoomDecorColor(pink, "tapete").decoracao).toEqual({ tapete: {} });
    const both = setRoomDecor(pink, "banquinho", true);
    expect(setRoomDecor(both, "tapete", false).decoracao).toEqual({ banquinho: {} });
    expect("decoracao" in setRoomDecor(rug, "tapete", false)).toBe(false);
    expect(parseScene(both).ok).toBe(true);
  });

  it("recusa cor sem a peça e peça desconhecida", () => {
    expect(() => setRoomDecorColor(createEmptyScene(), "painel_ripado", "#000000")).toThrow(SceneEditError);
    expect(() => setRoomDecor(createEmptyScene(), "cortina" as never, true)).toThrow(SceneEditError);
  });
});

describe("lugar do tapete, do banquinho e do painel ripado", () => {
  it.each(DESK_MODEL_IDS)("%s: tapete centrado no tampo, sob a cadeira, dentro do quarto e sem escala", (desk) => {
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    const { position, scale } = placeRug(desk);
    expect(position[0]).toBeCloseTo((top.minX + top.maxX) / 2, 9);
    expect(position[1]).toBe(0);
    expect(position[2] - RUG_SIZE.depth / 2).toBeLessThan((top.minZ + top.maxZ) / 2);
    expect(position[2] + RUG_SIZE.depth / 2).toBeGreaterThan(DESK_LAYOUTS[desk].sockets.chair[2] + DESK_LAYOUTS[desk].origin[2]);
    expect(position[0] - RUG_SIZE.width / 2).toBeGreaterThan(ROOM.leftWallX);
    expect(scale).toEqual({ x: 1, z: 1 });
  });

  it.each(DESK_MODEL_IDS)("%s: o banquinho fica sob a mesa sem bater em nada, com o gabinete no chão ou não", (desk) => {
    for (const itens of [[MONITOR], [MONITOR, FLOOR_CASE]]) {
      for (const gaveteiro of ["esquerda", "direita"] as const) {
        const scene = sceneWith(itens, desk, { decoracao: ALL_DECOR });
        const assembled = assembleScene({ ...scene, mesa: { ...scene.mesa, gaveteiro } }, lookup, MANIFEST);
        const stool = assembled.roomDecor.stool;
        expect(stool, `${desk} ${gaveteiro}`).not.toBeNull();
        if (!stool) continue;
        const box = pieceBox(stool);
        const legs = DESK_LAYOUTS[desk].rightLegInnerX;
        expect(box.min[0]).toBeGreaterThan(DESK_LAYOUTS[desk].origin[0] - legs);
        expect(box.max[0]).toBeLessThan(DESK_LAYOUTS[desk].origin[0] + legs);
        for (const item of assembled.items) expect(overlaps(box, itemBox(item)), item.key).toBe(false);
      }
    }
  });

  it("à direita sem nada; do outro lado com o gabinete no chão à direita; longe do gaveteiro", () => {
    const x = (scene: Scene) => assembleScene(scene, lookup, MANIFEST).roomDecor.layout.stool?.[0];
    expect(x(sceneWith([], "desk_120"))).toBeCloseTo(0.26, 9);
    expect(x(sceneWith([FLOOR_CASE], "desk_120"))).toBeCloseTo(-0.26, 9);
    expect(x(sceneWith([], "desk_120_drawers"))).toBeCloseTo(0.26, 9);
    const right = sceneWith([], "desk_120_drawers");
    expect(x({ ...right, mesa: { ...right.mesa, gaveteiro: "direita" } })).toBeCloseTo(-0.26, 9);
    // Gaveteiro à esquerda e gabinete no chão à direita: o vão entre os dois.
    const between = x(sceneWith([FLOOR_CASE], "desk_120_drawers")) ?? Number.NaN;
    expect(between - STOOL_SIZE.diameter / 2).toBeGreaterThanOrEqual(-0.155 + 0.02 - 1e-9);
  });

  it("sem vão livre, o banquinho não tem lugar e o painel da cena sabe", () => {
    const wall: SubjectBox = { min: [-1, 0, -0.3], max: [1, 0.5, 0.3] };
    expect(placeStool("desk_120", false, [wall])).toBeNull();
    const scene = sceneWith([], "desk_120", { decoracao: { banquinho: {} } });
    expect(roomDecorFit(scene, lookup, MANIFEST).stool).not.toBeNull();
  });

  it.each(DESK_MODEL_IDS)("%s: painel ripado atrás da mesa, centrado no tampo, a 0,80 m", (desk) => {
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    const panel = placeSlatPanel(desk, []);
    expect(panel?.position).toEqual([(top.minX + top.maxX) / 2, SLAT_PANEL_BOTTOM + SLAT_PANEL_SIZE.height / 2, ROOM.backWallZ]);
    expect(panel?.width).toBeCloseTo(Math.min(1.8, Math.max(0.9, top.maxX - top.minX)), 9);
  });

  it("sobe acima do que encosta na parede e recusa se passaria do alto dela", () => {
    const tall: SubjectBox = { min: [-0.1, 0.75, -0.31], max: [0.1, 1.2, 0] };
    expect(placeSlatPanel("desk_120", [tall])?.position[1]).toBeCloseTo(1.22 + 0.5, 9);
    expect(placeSlatPanel("desk_120", [{ ...tall, max: [0.1, 2, 0] }])).toBeNull();
  });
});

describe("o que está na parede vai para as ripas", () => {
  const WALL: SceneItem[] = [MONITOR, extra("poster-moldura-preta"), extra("quadro-a4-moldura-madeira"), extra("apanhador-de-sonhos-lilas")];

  it.each(DESK_MODEL_IDS)("%s: pôsteres, prateleira, painel hexagonal e halos 3 cm à frente, sem atravessar as ripas", (desk) => {
    const scene = sceneWith(WALL, desk, { decoracao: { painel_ripado: {} }, prateleira: { painel: true } });
    const plain = assembleScene({ ...scene, decoracao: undefined }, lookup, MANIFEST);
    const mounted = assembleScene(scene, lookup, MANIFEST);
    const slats = mounted.roomDecor.slatPanel;
    expect(slats).not.toBeNull();
    if (!slats) return;
    const volume = pieceBox(slats);
    const front = ROOM.backWallZ + SLAT_PANEL_SIZE.depth;
    for (const item of mounted.items) {
      const box = itemBox(item);
      if (item.key === "braco-monitor" || box.max[1] <= volume.min[1]) continue;
      expect(overlaps(box, volume), item.key).toBe(false);
    }
    for (const piece of [mounted.wallShelf.shelf, mounted.wallShelf.panel]) {
      if (piece) expect(pieceBox(piece).min[2]).toBeGreaterThanOrEqual(front - 1e-9);
    }
    // O que mudou foi só o z, de 3 cm, e só no que estava sobre o painel.
    const before = new Map(plain.items.map((item) => [item.key, item.position]));
    const moved = mounted.items.filter((item) => item.position[2] !== before.get(item.key)?.[2]);
    expect(moved.length).toBeGreaterThan(0);
    for (const item of moved) {
      const [x, y, z] = before.get(item.key) ?? [0, 0, 0];
      expect(item.position[0]).toBe(x);
      expect(item.position[1]).toBe(y);
      expect(item.position[2] - z).toBeCloseTo(SLAT_PANEL_SIZE.depth, 9);
    }
    for (const decal of [...mounted.wallShelf.glow, ...mounted.ledStrips.glow]) {
      if (Math.abs(decal.position[2] - ROOM.backWallZ) < 0.05) expect(decal.position[2]).toBeGreaterThan(front);
    }
  });

  it("a prateleira e o painel hexagonal sob ela andam juntos: um sobre as ripas leva os dois", () => {
    const plain = assembleScene(sceneWith([], "desk_120", { prateleira: { painel: true } }), lookup, MANIFEST);
    const { shelf, panel } = plain.wallShelf;
    expect(shelf).not.toBeNull();
    expect(panel).not.toBeNull();
    if (!shelf || !panel) return;
    const mounts: WallMounts = {
      items: plain.items,
      shelfItemKeys: new Set(),
      wallShelf: plain.wallShelf,
      ledStrips: plain.ledStrips,
    };
    // Ripas só atrás do miolo de uma das duas peças, longe da outra.
    const behindMiddleOf = ({ min, max }: SubjectBox): SlatPanelPlacement => ({
      position: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, ROOM.backWallZ],
      width: (max[0] - min[0]) / 2,
      height: (max[1] - min[1]) / 2,
    });
    for (const [covered, other] of [
      [shelf, panel],
      [panel, shelf],
    ] as const) {
      const slats = behindMiddleOf(pieceBox(covered));
      const otherBox = pieceBox(other);
      const slatsTop = slats.position[1] + slats.height / 2;
      const slatsBottom = slats.position[1] - slats.height / 2;
      expect(otherBox.min[1] >= slatsTop || otherBox.max[1] <= slatsBottom, covered.key).toBe(true);
      const mounted = mountOnSlatPanel(slats, mounts).wallShelf;
      for (const [before, after] of [
        [shelf, mounted.shelf],
        [panel, mounted.panel],
      ] as const) {
        const [x, y, z] = before.position;
        expect(after?.position, `${covered.key}: ${before.key}`).toEqual([x, y, expect.closeTo(z + SLAT_PANEL_SIZE.depth, 9)]);
      }
    }
    // Ripas longe das duas: nenhuma sai da parede.
    const far: SlatPanelPlacement = { position: [ROOM.leftWallX + 0.2, 0.5, ROOM.backWallZ], width: 0.2, height: 0.2 };
    const untouched = mountOnSlatPanel(far, mounts).wallShelf;
    expect([untouched.shelf, untouched.panel]).toEqual([shelf, panel]);
  });

  it("sem o painel ripado (ou com o campo vazio, ou só o tapete e o banquinho), a cena fica igual", () => {
    const scene = sceneWith([...WALL, FLOOR_CASE], "desk_120", { prateleira: { painel: true } });
    const plain = assembleScene(scene, lookup, MANIFEST);
    for (const decoracao of [{}, { tapete: {}, banquinho: {} }]) {
      const dressed = assembleScene({ ...scene, decoracao }, lookup, MANIFEST);
      expect(dressed.items).toEqual(plain.items);
      expect(dressed.wallShelf).toEqual(plain.wallShelf);
      expect(dressed.ledStrips).toEqual(plain.ledStrips);
      expect(dressed.slotAnchors).toEqual(plain.slotAnchors);
    }
    expect(plain.roomDecor).toMatchObject({ rug: null, stool: null, slatPanel: null });
  });
});

describe("apanhador de sonhos", () => {
  const EXTENT = { width: 0.25, bottom: -0.549, top: 0.0035 };

  it("na parede de fundo, à direita do tampo, pendurado no prego a 1,80 m", () => {
    const assembled = assembleScene(sceneWith([extra("apanhador-de-sonhos-lilas")]), lookup, MANIFEST);
    const item = assembled.items.find((entry) => entry.key.includes("apanhador"));
    expect(item?.position).toEqual([0.95, HOOK_HEIGHT, ROOM.backWallZ]);
    const box = itemBox(item as AssembledItem);
    expect(box.min[1]).toBeCloseTo(HOOK_HEIGHT - 0.549, 6);
    expect(box.min[2]).toBeCloseTo(ROOM.backWallZ, 9);
    expect(assembled.extras).toEqual([
      { produtoId: "apanhador-de-sonhos-lilas", superficie: "parede", encaixe: "parede_1", blocker: null },
    ]);
  });

  it("sem lugar na de fundo, vai para a da esquerda, longe da janela; sem lugar nas duas, recusa", () => {
    const full = [{ minX: -5, maxX: 5, minY: 0, maxY: 3 }];
    expect(backWallHook(EXTENT, full, mainTopRect(DESK_LAYOUTS.desk_120))).toBeNull();
    const left = leftWallHook(EXTENT, []);
    expect(left?.rotationY).toBe(LEFT_WALL_ROTATION_Y);
    expect(left?.position[0]).toBe(ROOM.leftWallX);
    const z = left?.position[2] ?? Number.NaN;
    expect(z - 0.125).toBeGreaterThanOrEqual(LEFT_WALL_HOOK_SPAN.min);
    expect(z + 0.125).toBeLessThanOrEqual(LEFT_WALL_HOOK_SPAN.max);
    const blocking: SubjectBox = { min: [ROOM.leftWallX, 0, -1], max: [ROOM.leftWallX + 0.02, 2.5, 2] };
    expect(leftWallHook(EXTENT, [blocking])).toBeNull();
  });
});

describe("projetor de estrelas e estrelas", () => {
  it("o projetor vai na mesa (ou na prateleira) e a montagem diz que ele está desenhado", () => {
    const assembled = assembleScene(sceneWith([extra("projetor-de-estrelas-branco")]), lookup, MANIFEST);
    expect(assembled.extras[0]).toMatchObject({ superficie: "mesa", blocker: null });
    expect(assembled.starProjector).toBe(true);
    expect(assembleScene(sceneWith([]), lookup, MANIFEST).starProjector).toBe(false);
  });

  it("só à noite, só na Alta e só com o projetor", () => {
    expect(showsStars(QUALITY_SETTINGS.high, "night", true)).toBe(true);
    expect(showsStars(QUALITY_SETTINGS.high, "day", true)).toBe(false);
    expect(showsStars(QUALITY_SETTINGS.medium, "night", true)).toBe(false);
    expect(showsStars(QUALITY_SETTINGS.low, "night", true)).toBe(false);
    expect(showsStars(QUALITY_SETTINGS.high, "night", false)).toBe(false);
  });

  it("os pontos são sempre os mesmos, no alto das paredes de fundo e da esquerda", () => {
    const field = starField();
    expect(starField()).toEqual(field);
    expect(field.positions).toHaveLength(STAR_COUNT * 3);
    let back = 0;
    for (let index = 0; index < STAR_COUNT; index += 1) {
      const [x = Number.NaN, y = Number.NaN, z = Number.NaN] = field.positions.subarray(index * 3, index * 3 + 3);
      expect(y).toBeGreaterThanOrEqual(STAR_BAND.minY - 1e-6);
      expect(y).toBeLessThanOrEqual(STAR_BAND.maxY + 1e-6);
      const onBack = Math.abs(z - ROOM.backWallZ) < 0.01;
      const onLeft = Math.abs(x - ROOM.leftWallX) < 0.01;
      expect(onBack || onLeft).toBe(true);
      if (onBack) back += 1;
    }
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan(STAR_COUNT);
  });

  it("cintilam devagar, sem apagar, e com prefers-reduced-motion o relógio fica no zero", () => {
    expect(TWINKLE.base - TWINKLE.depth).toBeGreaterThan(0.2);
    expect(TWINKLE.base + TWINKLE.depth).toBeLessThanOrEqual(1);
    // A volta mais rápida leva mais de 5 s.
    expect((2 * Math.PI) / (TWINKLE.speed + TWINKLE.speedByPhase)).toBeGreaterThan(5);
    expect(twinkleTime(12.5, true)).toBe(0);
    expect(twinkleTime(12.5, false)).toBe(12.5);
  });

  it("cor clara, puxando para a luz do quarto", () => {
    expect(starColor(undefined)).toBe("#f4f1ff");
    expect(starColor("#7b2cff")).not.toBe("#f4f1ff");
  });

  it("um THREE.Points só, aditivo, sem escrever profundidade, sem luz e sem sombra", () => {
    const { points } = createStarPoints("#f4f1ff");
    expect(points.type).toBe("Points");
    expect(points.children).toHaveLength(0);
    expect(points.material.blending).toBe(AdditiveBlending);
    expect(points.material.depthWrite).toBe(false);
    expect(points.castShadow).toBe(false);
    expect(points.geometry.getAttribute("position").count).toBe(STAR_COUNT);
    // O shader usa a cintilação de `TWINKLE` e limita o tamanho do ponto.
    const shader = points.material.vertexShader;
    for (const value of Object.values(TWINKLE)) expect(shader).toContain(String(value));
    expect(shader).toContain(`min(pointSize, ${MAX_POINT_SIZE.toFixed(1)})`);
    points.geometry.dispose();
    points.material.dispose();
  });
});

describe("catálogo, lista de peças e card", () => {
  it("as peças da decoração entram no cache, na lista e no card só quando aparecem", () => {
    const scene = sceneWith([MONITOR], "desk_120", { decoracao: { ...ALL_DECOR, tapete: { cor: "#ec8fb0" } } });
    expect(sceneProductIds(scene)).toEqual(expect.arrayContaining(["tapete-felpudo", "banquinho", "painel-ripado"]));
    expect(roomDecorShown(scene, lookup)).toEqual({ tapete: true, banquinho: true, painel_ripado: true });
    const extras = buildPartsList(scene, lookup).find((group) => group.id === "extras");
    const names = extras?.lines.map((line) => (line.status === "ready" ? line.name : line.key));
    expect(names).toEqual(["Tapete felpudo", "Banquinho", "Painel ripado"]);
    const card = cardParts(scene, lookup, 20).map((part) => part.name);
    expect(card).toEqual(expect.arrayContaining(["Tapete felpudo", "Banquinho", "Painel ripado"]));
    expect(roomDecorShown(sceneWith([MONITOR]), lookup)).toEqual({ tapete: false, banquinho: false, painel_ripado: false });
  });

  it("os quadros novos são pôsteres do poster_frame com a mesma escala em x e y", () => {
    const frames = MANUAL.filter((entry) => entry.id.startsWith("quadro-"));
    expect(frames).toHaveLength(4);
    for (const entry of frames) {
      expect(entry.categoria).toBe("poster");
      expect(entry.modelo_3d_id).toBe("poster_frame");
      expect(entry.params_3d.escala?.x).toBe(entry.params_3d.escala?.y);
    }
  });
});
