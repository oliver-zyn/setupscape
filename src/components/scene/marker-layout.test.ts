import { readFileSync } from "node:fs";
import path from "node:path";
import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS } from "@/lib/scene/anchors";
import { assembleScene, type AssembledScene } from "@/lib/scene/assembly";
import { createEmptyScene, type SceneItem } from "@/lib/scene/schema";
import { chromeLayout, editorLayouts, FOUR_SIDES } from "@/test/stage-layouts";
import { applyPose, CAMERA_VIEW_IDS, CAMERA_VIEWS, poseForView, poseInStage, type CameraViewId } from "./camera";
import {
  COMPACT_SCENE_WIDTH,
  FOCUS_RING,
  coveredRects,
  freeSceneWidth,
  MARKER_GAP,
  MARKER_METRICS,
  candidateSpots,
  markerSize,
  openShift,
  overlapArea,
  placeMarkers,
  projectMarkers,
  rectAt,
  restingDisplay,
  shownDisplay,
  type BoxSize,
  type MarkerDisplay,
  type MarkerRequest,
  type MarkerSide,
} from "./marker-layout";
import {
  buildSlotMarkers,
  type MarkerProjection,
  type ScreenRect,
  type SlotMarkerModel,
} from "./markers";

describe("restingDisplay e shownDisplay", () => {
  const cases: [filled: boolean, selected: boolean, compact: boolean, MarkerDisplay][] = [
    [true, false, false, "dot"],
    [true, false, true, "dot"],
    [true, true, false, "label"],
    [true, true, true, "label"],
    [false, false, false, "label"],
    [false, false, true, "plus"],
    [false, true, true, "label"],
  ];

  it.each(cases)("preenchido %s, escolhido %s, estreito %s: %s em repouso", (filled, selected, compact, display) => {
    expect(restingDisplay({ filled, selected, compact })).toBe(display);
    expect(shownDisplay({ filled, selected, compact, highlighted: false })).toBe(display);
  });

  it("hover e foco abrem a etiqueta inteira em qualquer estado", () => {
    for (const [filled, selected, compact] of cases) {
      expect(shownDisplay({ filled, selected, compact, highlighted: true })).toBe("label");
    }
  });
});

describe("markerSize", () => {
  it("recolhido não depende do texto; a etiqueta cresce com ele", () => {
    for (const metrics of Object.values(MARKER_METRICS)) {
      expect(markerSize("dot", metrics, 200)).toEqual({ width: metrics.dot, height: metrics.dot });
      expect(markerSize("plus", metrics, 200)).toEqual({ width: metrics.plus, height: metrics.plus });
      const short = markerSize("label", metrics, 40);
      const long = markerSize("label", metrics, 140);
      expect(long.width - short.width).toBe(100);
      expect(short.height).toBe(metrics.labelHeight);
    }
  });

  it("no toque, o indicador é maior e a área de toque tem 44 px", () => {
    expect(MARKER_METRICS.coarse.dot).toBeGreaterThan(MARKER_METRICS.fine.dot);
    expect(MARKER_METRICS.coarse.hit).toBe(44);
    expect(MARKER_METRICS.fine.hit).toBeGreaterThanOrEqual(24);
  });
});

describe("rectAt", () => {
  const size = { width: 40, height: 20 };
  it.each<[MarkerSide, ScreenRect]>([
    ["above", { left: 80, right: 120, top: 30, bottom: 50 }],
    ["below", { left: 80, right: 120, top: 50, bottom: 70 }],
    ["left", { left: 60, right: 100, top: 40, bottom: 60 }],
    ["right", { left: 100, right: 140, top: 40, bottom: 60 }],
  ])("%s: o lado encostado fica no ponto", (side, rect) => {
    expect(rectAt(100, 50, side, size)).toEqual(rect);
  });
});

const OWN: ScreenRect = { left: 100, top: 100, right: 200, bottom: 220 };
const filledProjection: MarkerProjection = {
  base: { x: 150, y: 220 },
  // O ponto preferido cai dentro da silhueta, como no gabinete visto de cima.
  label: { x: 150, y: 120 },
  own: OWN,
  items: [OWN],
};

describe("candidateSpots", () => {
  it("com peça, nenhum lugar cruza a silhueta, e o preferido fica acima dela com folga", () => {
    for (const size of [{ width: 18, height: 18 }, { width: 120, height: 26 }]) {
      const spots = candidateSpots(filledProjection, size);
      expect(spots[0]).toMatchObject({ side: "above", x: 150 });
      expect(spots[0]?.y).toBeLessThanOrEqual(OWN.top - MARKER_GAP);
      for (const spot of spots) {
        expect(overlapArea(rectAt(spot.x, spot.y, spot.side, size), OWN)).toBe(0);
      }
    }
  });

  it("sem peça e com o ponto preferido perto do encaixe na tela (vista de frente), nenhum lugar cobre o disco", () => {
    // Teclado e mouse de frente: o ponto preferido fica 15 px acima do encaixe.
    const projection: MarkerProjection = { base: { x: 203, y: 245 }, label: { x: 203, y: 230 }, own: null, items: [] };
    const disc = { left: 196, top: 238, right: 210, bottom: 252 };
    for (const size of [{ width: 24, height: 24 }, { width: 32, height: 32 }, { width: 120, height: 26 }]) {
      for (const spot of candidateSpots(projection, size)) {
        expect(overlapArea(rectAt(spot.x, spot.y, spot.side, size), disc), `${spot.side} ${size.width}`).toBe(0);
      }
    }
  });

  it("sem peça, o preferido fica no ponto acima do encaixe e nenhum cobre o disco", () => {
    const projection: MarkerProjection = { base: { x: 50, y: 200 }, label: { x: 50, y: 150 }, own: null, items: [] };
    const size = { width: 120, height: 26 };
    const spots = candidateSpots(projection, size);
    expect(spots[0]).toEqual({ x: 50, y: 150, side: "above" });
    const disc = { left: 43, top: 193, right: 57, bottom: 207 };
    for (const spot of spots) {
      expect(overlapArea(rectAt(spot.x, spot.y, spot.side, size), disc)).toBe(0);
    }
  });
});

describe("openShift", () => {
  const viewport = { width: 300, height: 200 };
  const open = { width: 120, height: 26 };

  it("longe da borda, a etiqueta aberta não anda", () => {
    const spot = { x: 150, y: 100, side: "above" as const, rect: rectAt(150, 100, "above", { width: 18, height: 18 }) };
    expect(openShift(spot, open, viewport)).toEqual({ x: 0, y: 0 });
  });

  it.each<[string, number, number, MarkerSide]>([
    ["direita", 290, 100, "above"],
    ["esquerda", 10, 100, "above"],
    ["topo", 150, 12, "above"],
    ["base", 150, 195, "below"],
    ["ao lado, na direita", 285, 100, "right"],
  ])("na borda da %s, entra no canvas com o anel de foco inteiro", (_edge, x, y, side) => {
    const spot = { x, y, side, rect: rectAt(x, y, side, { width: 18, height: 18 }) };
    const shift = openShift(spot, open, viewport);
    const moved = rectAt(x + shift.x, y + shift.y, side, open);
    expect(moved.left).toBeGreaterThanOrEqual(FOCUS_RING);
    expect(moved.top).toBeGreaterThanOrEqual(FOCUS_RING);
    expect(moved.right).toBeLessThanOrEqual(viewport.width - FOCUS_RING);
    expect(moved.bottom).toBeLessThanOrEqual(viewport.height - FOCUS_RING);
  });

  it("o ponto em repouso continua dentro da etiqueta que andou (o ponteiro não sai dela)", () => {
    const dot = { width: 18, height: 18 };
    for (const [x, y] of [[291, 100], [9, 100], [150, 18]] as const) {
      const spot = { x, y, side: "above" as const, rect: rectAt(x, y, "above", dot) };
      const shift = openShift(spot, open, viewport);
      const moved = rectAt(x + shift.x, y + shift.y, "above", open);
      const center = { x: (spot.rect.left + spot.rect.right) / 2, y: (spot.rect.top + spot.rect.bottom) / 2 };
      expect(center.x).toBeGreaterThanOrEqual(moved.left);
      expect(center.x).toBeLessThanOrEqual(moved.right);
      expect(center.y).toBeGreaterThanOrEqual(moved.top);
      expect(center.y).toBeLessThanOrEqual(moved.bottom);
    }
  });

  it("perto de um painel, anda até sair de baixo dele", () => {
    const insets = { top: 20, right: 60, bottom: 0, left: 40 };
    for (const [x, side] of [[225, "above"], [70, "above"], [200, "right"]] as const) {
      const spot = { x, y: 100, side, rect: rectAt(x, 100, side, { width: 18, height: 18 }) };
      const shift = openShift(spot, open, viewport, insets);
      const moved = rectAt(x + shift.x, 100 + shift.y, side, open);
      expect(moved.left, `${x}`).toBeGreaterThanOrEqual(insets.left + FOCUS_RING);
      expect(moved.right, `${x}`).toBeLessThanOrEqual(viewport.width - insets.right - FOCUS_RING);
    }
  });

  it("perto do cabeçalho ou da doca, anda até sair de baixo deles", () => {
    const insets = { top: 40, right: 0, bottom: 50, left: 0 };
    for (const [y, side] of [[62, "above"], [44, "left"], [138, "below"], [146, "right"]] as const) {
      const spot = { x: 150, y, side, rect: rectAt(150, y, side, { width: 18, height: 18 }) };
      const shift = openShift(spot, open, viewport, insets);
      expect(shift.y, `${y}`).not.toBe(0);
      const moved = rectAt(150 + shift.x, y + shift.y, side, open);
      expect(moved.top, `${y}`).toBeGreaterThanOrEqual(insets.top + FOCUS_RING);
      expect(moved.bottom, `${y}`).toBeLessThanOrEqual(viewport.height - insets.bottom - FOCUS_RING);
    }
  });

  it("mais larga que o canvas, fica presa à borda da esquerda", () => {
    const spot = { x: 100, y: 100, side: "above" as const, rect: rectAt(100, 100, "above", { width: 18, height: 18 }) };
    const shift = openShift(spot, { width: 400, height: 26 }, viewport);
    expect(rectAt(100 + shift.x, 100, "above", { width: 400, height: 26 }).left).toBe(FOCUS_RING);
  });
});

function request(groupId: MarkerRequest["groupId"], projection: MarkerProjection, size: BoxSize, priority = 1): MarkerRequest {
  return { groupId, projection, size, hit: 24, priority };
}

describe("placeMarkers", () => {
  const viewport = { width: 400, height: 400 };

  it("põe o indicador acima da peça quando há espaço", () => {
    const spots = placeMarkers([request("pc", filledProjection, { width: 18, height: 18 })], viewport);
    expect(spots.pc?.side).toBe("above");
    expect(spots.pc?.rect.bottom).toBeLessThanOrEqual(OWN.top - MARKER_GAP);
  });

  it("perto da borda de cima, vai para o lado em vez de sair do canvas", () => {
    const own = { left: 100, top: 10, right: 200, bottom: 200 };
    const projection = { ...filledProjection, own, items: [own], label: { x: 150, y: 20 } };
    const spot = placeMarkers([request("pc", projection, { width: 18, height: 18 })], viewport).pc;
    expect(spot?.side).toBe("right");
    expect(spot?.rect.left).toBeGreaterThanOrEqual(own.right);
  });

  it("desvia da peça de outro grupo que está no caminho", () => {
    const monitor: ScreenRect = { left: 120, top: 40, right: 180, bottom: 95 };
    const spots = placeMarkers(
      [
        request("pc", filledProjection, { width: 18, height: 18 }),
        request("monitor", { base: { x: 150, y: 95 }, label: { x: 150, y: 30 }, own: monitor, items: [monitor] }, { width: 18, height: 18 }),
      ],
      viewport,
    );
    expect(spots.pc && overlapArea(spots.pc.rect, monitor)).toBe(0);
  });

  it("dois marcadores com o mesmo lugar preferido não se sobrepõem", () => {
    const empty = (x: number): MarkerProjection => ({ base: { x, y: 300 }, label: { x, y: 250 }, own: null, items: [] });
    const size = { width: 120, height: 26 };
    const spots = placeMarkers(
      [request("pc", empty(200), size), request("monitor", empty(210), size), request("extras", empty(190), size)],
      viewport,
    );
    const rects = Object.values(spots).map((spot) => spot.rect);
    expect(rects).toHaveLength(3);
    for (const [index, rect] of rects.entries()) {
      for (const other of rects.slice(index + 1)) {
        expect(overlapArea(rect, other)).toBe(0);
      }
    }
  });

  it("não fica embaixo dos controles da cena", () => {
    const controls: ScreenRect = { left: 130, top: 60, right: 260, bottom: 98 };
    const spot = placeMarkers([request("pc", filledProjection, { width: 18, height: 18 })], viewport, [controls]).pc;
    expect(spot && overlapArea(spot.rect, controls)).toBe(0);
    expect(spot && overlapArea(spot.rect, OWN)).toBe(0);
  });

  it("o de menor prioridade cede o lugar", () => {
    const empty: MarkerProjection = { base: { x: 200, y: 300 }, label: { x: 200, y: 250 }, own: null, items: [] };
    const size = { width: 120, height: 26 };
    const spots = placeMarkers([request("pc", empty, size, 2), request("monitor", empty, size, 0)], viewport);
    expect(spots.monitor).toMatchObject({ x: 200, y: 250 });
    expect(spots.pc).not.toMatchObject({ x: 200, y: 250 });
  });
});

/* Cena montada de verdade, vista pelas câmeras do site. */

function loadRealManifest(): ModelManifest {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadRealManifest();

const PC: SceneItem = { slot: "pc", tamanho: "medio" };
const KEYBOARD: SceneItem = { slot: "teclado", formato: "full" };
const MOUSE: SceneItem = { slot: "mouse" };
const CHAIR: SceneItem = { slot: "cadeira", tipo: "gamer" };
const extra = (tipo: "luminaria" | "planta" | "poster"): SceneItem => ({ slot: "extra", tipo });
/** Um monitor plano de 27" em paisagem, ou dois iguais lado a lado. */
const monitor = (quantidade: 1 | 2): SceneItem[] =>
  Array.from({ length: quantidade }, () => ({ slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }));

const FULL: SceneItem[] = [PC, ...monitor(1), KEYBOARD, MOUSE, CHAIR, extra("luminaria"), extra("planta"), extra("poster")];

const SCENES: Record<string, SceneItem[]> = {
  vazia: [],
  "só o PC": [PC],
  "monitor sem periféricos": [PC, ...monitor(1), extra("luminaria")],
  cheia: FULL,
  "cheia com dois monitores": [PC, ...monitor(2), KEYBOARD, MOUSE, CHAIR, extra("luminaria"), extra("planta"), extra("poster")],
};

/** Canvas sem interface por cima, no computador e no celular. */
const WIDE: BoxSize = { width: 912, height: 676 };

const VIEWPORTS: Record<string, BoxSize> = {
  "1280": WIDE,
  "390": { width: 356, height: 410 },
};

/**
 * As cenas cheias daqui têm um extra na mesa, no chão e na parede. Com vários
 * extras por superfície ainda sobraria lugar na mesa: elas montam como se não
 * sobrasse encaixe (12 extras), com o marcador no 1º pôster e os extras preenchidos.
 */
function withoutFreeExtra(assembled: AssembledScene): AssembledScene {
  if (assembled.usedExtraSurfaces.size < 3) return assembled;
  const extra = DESK_ANCHORS.desk_120.extras.wall;
  return { ...assembled, extrasFull: true, slotAnchors: { ...assembled.slotAnchors, extra } };
}

function markersOf(itens: SceneItem[]): SlotMarkerModel[] {
  return buildSlotMarkers(
    withoutFreeExtra(assembleScene({ ...createEmptyScene(), itens }, MANIFEST)),
  );
}

function cameraFor(view: CameraViewId, viewport: BoxSize): PerspectiveCamera {
  const aspect = viewport.width / viewport.height;
  const camera = new PerspectiveCamera(40, aspect, 0.05, 50);
  applyPose(camera, poseForView(CAMERA_VIEWS[view], aspect));
  return camera;
}

/** Os marcadores em repouso, como a camada de rótulos pede (texto medido por estimativa). */
function layout(itens: SceneItem[], view: CameraViewId, viewport: BoxSize) {
  const markers = markersOf(itens);
  const projections = projectMarkers(markers, cameraFor(view, viewport), viewport);
  const compact = viewport.width < 576;
  // O celular é toque: indicador maior e área de 44 px.
  const metrics = MARKER_METRICS[compact ? "coarse" : "fine"];
  const requests = markers.map((marker): MarkerRequest => {
    const display = restingDisplay({ filled: marker.filled, selected: false, compact });
    const projection = projections[marker.groupId];
    if (!projection) {
      throw new Error(`sem projeção para ${marker.groupId}`);
    }
    return {
      groupId: marker.groupId,
      projection,
      size: markerSize(display, metrics, marker.label.length * 7),
      hit: metrics.hit,
      priority: display === "label" ? 1 : 2,
    };
  });
  return { markers, projections, metrics, spots: placeMarkers(requests, viewport) };
}

/** Área de toque centrada no marcador, com pelo menos `hit` px de lado. */
function hitArea(rect: ScreenRect, hit: number): ScreenRect {
  const grow = (size: number) => Math.max(0, (hit - size) / 2);
  const x = grow(rect.right - rect.left);
  const y = grow(rect.bottom - rect.top);
  return { left: rect.left - x, right: rect.right + x, top: rect.top - y, bottom: rect.bottom + y };
}

describe("placeMarkers na cena montada, por vista e por tela", () => {
  for (const [sceneName, itens] of Object.entries(SCENES)) {
    for (const view of CAMERA_VIEW_IDS) {
      for (const [screen, viewport] of Object.entries(VIEWPORTS)) {
        it(`${sceneName}, vista ${view}, ${screen} px`, () => {
          const { markers, projections, metrics, spots } = layout(itens, view, viewport);
          const placed = markers.map((marker) => {
            const spot = spots[marker.groupId];
            expect(spot, marker.groupId).toBeDefined();
            return { marker, rect: spot?.rect ?? { left: 0, top: 0, right: 0, bottom: 0 } };
          });
          placed.forEach(({ marker, rect }, index) => {
            const own = projections[marker.groupId]?.own;
            // Nunca cruza a silhueta da própria peça.
            if (marker.filled) {
              expect(own, marker.groupId).toBeTruthy();
              expect(overlapArea(rect, own ?? rect), marker.groupId).toBe(0);
            }
            // Fica dentro do canvas.
            expect(rect.left, marker.groupId).toBeGreaterThanOrEqual(0);
            expect(rect.top, marker.groupId).toBeGreaterThanOrEqual(0);
            expect(rect.right, marker.groupId).toBeLessThanOrEqual(viewport.width);
            expect(rect.bottom, marker.groupId).toBeLessThanOrEqual(viewport.height);
            // Não encosta em outro marcador, nem na área de toque dele.
            for (const other of placed.slice(index + 1)) {
              expect(overlapArea(hitArea(rect, metrics.hit), hitArea(other.rect, metrics.hit)), `${marker.groupId} × ${other.marker.groupId}`).toBe(0);
            }
          });
        });
      }
    }
  }

  it("cena cheia: os indicadores recolhidos não cobrem nenhuma peça", () => {
    for (const view of CAMERA_VIEW_IDS) {
      const { markers, projections, spots } = layout(FULL, view, WIDE);
      for (const marker of markers) {
        const rect = spots[marker.groupId]?.rect;
        const own = projections[marker.groupId]?.own;
        expect(rect && own && overlapArea(rect, own), `${view} ${marker.groupId}`).toBe(0);
      }
    }
  });
});

describe("coveredRects e freeSceneWidth: a interface por cima do palco", () => {
  const viewport = { width: 1280, height: 800 };

  it("cada faixa vira um obstáculo do lado dela; faixa zerada não entra", () => {
    // O cartão do editor aberto: cabeçalho, doca com a barra da câmera e o cartão à esquerda.
    const card = chromeLayout("editor 1280×800 cartão aberto");
    expect(coveredRects(card.insets, card.size)).toEqual([
      { left: 0, top: 0, right: 1280, bottom: 52 },
      { left: 0, top: 680, right: 1280, bottom: 800 },
      { left: 0, top: 0, right: 356, bottom: 800 },
    ]);
    expect(coveredRects(FOUR_SIDES.insets, viewport)).toEqual([
      { left: 0, top: 0, right: 1280, bottom: 52 },
      { left: 0, top: 774, right: 1280, bottom: 800 },
      { left: 0, top: 0, right: 300, bottom: 800 },
      { left: 1012, top: 0, right: 1280, bottom: 800 },
    ]);
    expect(coveredRects({ top: 44, right: 0, bottom: 0, left: 0 }, viewport)).toEqual([
      { left: 0, top: 0, right: 1280, bottom: 44 },
    ]);
  });

  it("a cena estreita conta só o espaço ao lado do cartão", () => {
    const open = chromeLayout("editor 720×600 cartão aberto");
    const closed = chromeLayout("editor 720×600 cartão fechado");
    expect(freeSceneWidth(open.insets, open.size)).toBe(364);
    expect(freeSceneWidth(open.insets, open.size)).toBeLessThan(COMPACT_SCENE_WIDTH);
    expect(freeSceneWidth(closed.insets, closed.size)).toBe(720);
    expect(freeSceneWidth({ top: 52, right: 268, bottom: 26, left: 300 }, { width: 900, height: 700 })).toBe(332);
  });

  it("um marcador que cairia sob o cabeçalho desce para fora dele", () => {
    const own = { left: 100, top: 60, right: 200, bottom: 200 };
    const projection = { base: { x: 150, y: 200 }, label: { x: 150, y: 40 }, own, items: [own] };
    const size = { width: 18, height: 18 };
    const free = placeMarkers([request("pc", projection, size)], { width: 400, height: 400 }).pc;
    expect(free?.side).toBe("above");
    const header = coveredRects({ top: 52, right: 0, bottom: 0, left: 0 }, { width: 400, height: 400 });
    const spot = placeMarkers([request("pc", projection, size)], { width: 400, height: 400 }, header).pc;
    expect(spot && overlapArea(spot.rect, header[0]!)).toBe(0);
  });

  /** Só o editor tem marcadores. O cartão também abre no tablet, que é toque; a folha, só no celular. */
  const STAGES = [...editorLayouts(), FOUR_SIDES].flatMap((layout) =>
    (layout.name.includes("folha") ? (["coarse"] as const) : (["fine", "coarse"] as const)).map((pointer) => ({ ...layout, pointer })),
  );
  /** Entre o aviso e a folha sobram 96 px de altura, menos que as peças: um marcador pode ficar sob a folha. */
  const SQUEEZED = "editor 360×640 folha aberta e aviso";

  function placeInStage({ size: stage, insets, pointer }: (typeof STAGES)[number], view: CameraViewId) {
    const markers = markersOf(FULL);
    const camera = new PerspectiveCamera(40, stage.width / stage.height, 0.05, 50);
    applyPose(camera, poseInStage(CAMERA_VIEWS[view], stage, insets));
    const projections = projectMarkers(markers, camera, stage);
    const requests = requestsFor(markers, projections, { ...stage, width: freeSceneWidth(insets, stage) }, pointer);
    const covered = coveredRects(insets, stage);
    const spots = placeMarkers(requests, stage, covered);
    return markers.map(({ groupId }) => {
      const rect = spots[groupId]?.rect;
      expect(rect, groupId).toBeDefined();
      return { groupId, rect: rect!, own: projections[groupId]?.own, under: covered.filter((band) => overlapArea(rect!, band) > 0) };
    });
  }

  for (const stage of STAGES.filter(({ name }) => name !== SQUEEZED)) {
    for (const view of CAMERA_VIEW_IDS) {
      it(`${stage.name} (${stage.pointer}), vista ${view}: com a câmera centrada no espaço livre, os marcadores ficam nele, fora da interface`, () => {
        for (const { groupId, own, under } of placeInStage(stage, view)) {
          expect(under, `${groupId} sob a interface`).toEqual([]);
          // A peça segue embaixo do marcador: a projeção já leva o deslocamento.
          if (own) {
            expect(own.left, groupId).toBeGreaterThanOrEqual(stage.insets.left);
            expect(own.right, groupId).toBeLessThanOrEqual(stage.size.width - stage.insets.right);
          }
        }
      });
    }
  }

  it.each(CAMERA_VIEW_IDS)(`${SQUEEZED}, vista %s: no máximo um marcador fica sob a folha, e nenhum sob o cabeçalho`, (view) => {
    const stage = STAGES.find(({ name }) => name === SQUEEZED)!;
    const covered = placeInStage(stage, view).filter(({ under }) => under.length > 0);
    expect(covered.length).toBeLessThanOrEqual(1);
    for (const { groupId, rect } of covered) {
      expect(rect.top, groupId).toBeGreaterThanOrEqual(stage.insets.top);
      expect(rect.bottom, groupId).toBeLessThanOrEqual(stage.size.height);
    }
  });
});

/* Bordas: tamanho do canvas, cena toda cheia ou vazia, peça ainda sem caixa, repetição. */

type Pointer = "fine" | "coarse";

/** Como a camada de rótulos pede, com o ponteiro escolhido e um grupo opcional escolhido no painel. */
function requestsFor(
  markers: readonly SlotMarkerModel[],
  projections: ReturnType<typeof projectMarkers>,
  viewport: BoxSize,
  pointer: Pointer,
  selectedGroup: MarkerRequest["groupId"] | null = null,
): MarkerRequest[] {
  const compact = viewport.width < 576;
  const metrics = MARKER_METRICS[pointer];
  return markers.flatMap((marker): MarkerRequest[] => {
    const projection = projections[marker.groupId];
    if (!projection) {
      return [];
    }
    const selected = marker.groupId === selectedGroup;
    const display = restingDisplay({ filled: marker.filled, selected, compact });
    return [
      {
        groupId: marker.groupId,
        projection,
        size: markerSize(display, metrics, marker.label.length * 7),
        hit: metrics.hit,
        priority: selected ? 0 : display === "label" ? 1 : 2,
      },
    ];
  });
}

function placeScene(itens: SceneItem[], view: CameraViewId, viewport: BoxSize, pointer: Pointer, selectedGroup: MarkerRequest["groupId"] | null = null) {
  const markers = markersOf(itens);
  const projections = projectMarkers(markers, cameraFor(view, viewport), viewport);
  const spots = placeMarkers(requestsFor(markers, projections, viewport, pointer, selectedGroup), viewport);
  return { markers, projections, spots };
}

function expectInside(rect: ScreenRect, viewport: BoxSize, label: string) {
  expect(rect.left, label).toBeGreaterThanOrEqual(0);
  expect(rect.top, label).toBeGreaterThanOrEqual(0);
  expect(rect.right, label).toBeLessThanOrEqual(viewport.width);
  expect(rect.bottom, label).toBeLessThanOrEqual(viewport.height);
}

describe("placeMarkers: canvas muito pequeno e muito grande", () => {
  const TINY: Record<string, BoxSize> = {
    "320 px (celular pequeno)": { width: 296, height: 330 },
    "280 px": { width: 280, height: 260 },
  };
  /** Menor que qualquer celular: o lugar fica apertado, mas ninguém some nem cobre a própria peça. */
  const EXTREME: BoxSize = { width: 240, height: 180 };
  const HUGE: Record<string, BoxSize> = {
    "2560×1440": { width: 2240, height: 1300 },
    "3840×2160": { width: 3520, height: 2020 },
    "ultrawide 3440×1440": { width: 3120, height: 1300 },
  };

  for (const [screen, viewport] of Object.entries(TINY)) {
    for (const [sceneName, itens] of Object.entries(SCENES)) {
      for (const view of CAMERA_VIEW_IDS) {
        it(`${screen}, ${sceneName}, vista ${view}: todo grupo tem marcador, dentro do canvas e fora da própria peça`, () => {
          for (const pointer of ["coarse", "fine"] as const) {
            const { markers, projections, spots } = placeScene(itens, view, viewport, pointer);
            for (const marker of markers) {
              const rect = spots[marker.groupId]?.rect;
              const label = `${pointer} ${marker.groupId}`;
              expect(rect, label).toBeDefined();
              if (!rect) {
                continue;
              }
              for (const value of Object.values(rect)) {
                expect(Number.isFinite(value), label).toBe(true);
              }
              expectInside(rect, viewport, label);
              const own = projections[marker.groupId]?.own;
              if (own) {
                expect(overlapArea(rect, own), label).toBe(0);
              }
            }
          }
        });
      }
    }
  }

  it("320 px no toque: as áreas de 44 px de dois marcadores não se sobrepõem", () => {
    const viewport = TINY["320 px (celular pequeno)"] ?? WIDE;
    for (const [sceneName, itens] of Object.entries(SCENES)) {
      for (const view of CAMERA_VIEW_IDS) {
        const { markers, spots } = placeScene(itens, view, viewport, "coarse");
        const rects = markers.map((marker) => ({ id: marker.groupId, rect: spots[marker.groupId]?.rect }));
        rects.forEach(({ id, rect }, index) => {
          for (const other of rects.slice(index + 1)) {
            if (rect && other.rect) {
              expect(overlapArea(hitArea(rect, 44), hitArea(other.rect, 44)), `${sceneName} ${view} ${id} × ${other.id}`).toBe(0);
            }
          }
        });
      }
    }
  });

  it("240×180: todo grupo tem marcador, fora da própria peça e com a maior parte visível", () => {
    for (const [sceneName, itens] of Object.entries(SCENES)) {
      for (const view of CAMERA_VIEW_IDS) {
        for (const pointer of ["coarse", "fine"] as const) {
          const { markers, projections, spots } = placeScene(itens, view, EXTREME, pointer);
          for (const marker of markers) {
            const label = `${sceneName} ${view} ${pointer} ${marker.groupId}`;
            const rect = spots[marker.groupId]?.rect;
            if (!rect) {
              throw new Error(`${label} sem marcador`);
            }
            const own = projections[marker.groupId]?.own;
            if (own) {
              expect(overlapArea(rect, own), label).toBe(0);
            }
            const area = (rect.right - rect.left) * (rect.bottom - rect.top);
            const visible = overlapArea(rect, { left: 0, top: 0, right: EXTREME.width, bottom: EXTREME.height });
            expect(visible / area, label).toBeGreaterThanOrEqual(0.5);
          }
        }
      }
    }
  });

  for (const [screen, viewport] of Object.entries(HUGE)) {
    for (const [sceneName, itens] of Object.entries(SCENES)) {
      for (const view of CAMERA_VIEW_IDS) {
        it(`${screen}, ${sceneName}, vista ${view}: sem sobreposição e sem cobrir a própria peça`, () => {
          const { markers, projections, spots } = placeScene(itens, view, viewport, "fine");
          const rects = markers.map((marker) => {
            const rect = spots[marker.groupId]?.rect;
            expect(rect, marker.groupId).toBeDefined();
            return { marker, rect: rect ?? { left: 0, top: 0, right: 0, bottom: 0 } };
          });
          rects.forEach(({ marker, rect }, index) => {
            expectInside(rect, viewport, marker.groupId);
            const own = projections[marker.groupId]?.own;
            if (own) {
              expect(overlapArea(rect, own), marker.groupId).toBe(0);
            }
            for (const other of rects.slice(index + 1)) {
              expect(overlapArea(hitArea(rect, MARKER_METRICS.fine.hit), hitArea(other.rect, MARKER_METRICS.fine.hit)), `${marker.groupId} × ${other.marker.groupId}`).toBe(0);
            }
          });
        });
      }
    }
  }

  it("canvas ainda sem medida (0×0) não quebra: devolve um lugar para cada pedido, finito", () => {
    const viewport = { width: 0, height: 0 };
    const projection: MarkerProjection = { base: { x: 0, y: 0 }, label: { x: 0, y: 0 }, own: null, items: [] };
    const spots = placeMarkers([request("pc", projection, { width: 18, height: 18 })], viewport);
    expect(spots.pc).toBeDefined();
    expect(Object.values(spots.pc?.rect ?? {}).every(Number.isFinite)).toBe(true);
  });
});

describe("placeMarkers: todos os grupos cheios ou todos vazios", () => {
  const ALL_EMPTY: SceneItem[] = [];

  it("tudo cheio: todo grupo fica preenchido e recolhe no indicador, acima ou ao lado da peça", () => {
    for (const itens of [FULL, SCENES["cheia com dois monitores"] ?? []]) {
      const markers = markersOf(itens);
      expect(markers.every((marker) => marker.filled)).toBe(true);
      for (const view of CAMERA_VIEW_IDS) {
        for (const [screen, viewport] of Object.entries(VIEWPORTS)) {
          const pointer: Pointer = viewport.width < 576 ? "coarse" : "fine";
          const requests = requestsFor(markers, projectMarkers(markers, cameraFor(view, viewport), viewport), viewport, pointer);
          expect(requests).toHaveLength(markers.length);
          for (const item of requests) {
            const metrics = MARKER_METRICS[pointer];
            expect(item.size, `${screen} ${item.groupId}`).toEqual({ width: metrics.dot, height: metrics.dot });
          }
          const spots = placeMarkers(requests, viewport);
          for (const item of requests) {
            const spot = spots[item.groupId];
            expect(spot, `${view} ${screen} ${item.groupId}`).toBeDefined();
            expect(spot && item.projection.own && overlapArea(spot.rect, item.projection.own), `${view} ${screen} ${item.groupId}`).toBe(0);
          }
        }
      }
    }
  });

  it("tudo vazio: nenhum grupo aponta peça; a etiqueta inteira (ou o \"+\" no estreito) fica fora do disco", () => {
    const markers = markersOf(ALL_EMPTY);
    expect(markers.some((marker) => marker.filled)).toBe(false);
    for (const view of CAMERA_VIEW_IDS) {
      for (const [screen, viewport] of Object.entries(VIEWPORTS)) {
        const compact = viewport.width < 576;
        const { projections, spots } = placeScene(ALL_EMPTY, view, viewport, compact ? "coarse" : "fine");
        for (const marker of markers) {
          const projection = projections[marker.groupId];
          const spot = spots[marker.groupId];
          expect(projection?.own, marker.groupId).toBeNull();
          expect(projection?.items, marker.groupId).toEqual([]);
          expect(restingDisplay({ filled: false, selected: false, compact })).toBe(compact ? "plus" : "label");
          if (!spot || !projection) {
            throw new Error(`${view} ${screen} ${marker.groupId} sem lugar`);
          }
          const disc = { left: projection.base.x - 7, top: projection.base.y - 7, right: projection.base.x + 7, bottom: projection.base.y + 7 };
          expect(overlapArea(spot.rect, disc), `${view} ${screen} ${marker.groupId}`).toBe(0);
        }
      }
    }
  });

  it("grupo escolhido abre a etiqueta inteira e continua fora da própria peça e dentro do canvas", () => {
    for (const view of CAMERA_VIEW_IDS) {
      for (const [screen, viewport] of Object.entries(VIEWPORTS)) {
        const pointer: Pointer = viewport.width < 576 ? "coarse" : "fine";
        for (const marker of markersOf(FULL)) {
          const { projections, spots } = placeScene(FULL, view, viewport, pointer, marker.groupId);
          const spot = spots[marker.groupId];
          const own = projections[marker.groupId]?.own;
          const label = `${view} ${screen} ${marker.groupId}`;
          if (!spot || !own) {
            throw new Error(`${label} sem lugar ou sem peça`);
          }
          expect(spot.rect.right - spot.rect.left, label).toBeGreaterThan(MARKER_METRICS[pointer].dot);
          expect(overlapArea(spot.rect, own), label).toBe(0);
          expectInside(spot.rect, viewport, label);
        }
      }
    }
  });
});

describe("placeMarkers: peça ainda sem caixa", () => {
  it("quadro de transição: o grupo já está cheio, mas a projeção ainda não tem a silhueta", () => {
    for (const view of CAMERA_VIEW_IDS) {
      const before = markersOf([]);
      const stale = projectMarkers(before, cameraFor(view, WIDE), WIDE);
      const after = markersOf(FULL);
      const requests = requestsFor(after, stale, WIDE, "fine");
      expect(requests).toHaveLength(after.length);
      const spots = placeMarkers(requests, WIDE);
      for (const marker of after) {
        const rect = spots[marker.groupId]?.rect;
        expect(rect, marker.groupId).toBeDefined();
        if (rect) {
          expectInside(rect, WIDE, marker.groupId);
        }
      }
    }
  });

  it("sem projeção para um grupo (antes do primeiro quadro), os outros são postos e ele fica de fora", () => {
    const projection: MarkerProjection = { base: { x: 200, y: 300 }, label: { x: 200, y: 250 }, own: null, items: [] };
    const spots = placeMarkers([request("monitor", projection, { width: 120, height: 26 })], { width: 400, height: 400 });
    expect(Object.keys(spots)).toEqual(["monitor"]);
  });

  it("peça sem modelo (caixa genérica) também tem silhueta, e o marcador desvia dela", () => {
    const markers = buildSlotMarkers(withoutFreeExtra(assembleScene({ ...createEmptyScene(), itens: FULL }, null)));
    expect(markers.every((marker) => marker.filled && marker.ownBoxes.length > 0)).toBe(true);
    for (const view of CAMERA_VIEW_IDS) {
      const projections = projectMarkers(markers, cameraFor(view, WIDE), WIDE);
      const spots = placeMarkers(requestsFor(markers, projections, WIDE, "fine"), WIDE);
      for (const marker of markers) {
        const own = projections[marker.groupId]?.own;
        const rect = spots[marker.groupId]?.rect;
        expect(own && rect && overlapArea(rect, own), `${view} ${marker.groupId}`).toBe(0);
      }
    }
  });
});

describe("placeMarkers: determinístico e estável entre quadros", () => {
  it("mesma entrada, mesmo resultado (inclusive com uma cópia profunda da entrada)", () => {
    for (const itens of Object.values(SCENES)) {
      for (const view of CAMERA_VIEW_IDS) {
        for (const viewport of Object.values(VIEWPORTS)) {
          const markers = markersOf(itens);
          const projections = projectMarkers(markers, cameraFor(view, viewport), viewport);
          const requests = requestsFor(markers, projections, viewport, "fine");
          const first = placeMarkers(requests, viewport);
          const copy = JSON.parse(JSON.stringify(requests)) as MarkerRequest[];
          expect(placeMarkers(copy, viewport)).toEqual(first);
          expect(JSON.stringify(placeMarkers(requests, viewport))).toBe(JSON.stringify(first));
        }
      }
    }
  });

  it("não muda a entrada (a ordem dos pedidos e as projeções ficam como estavam)", () => {
    const markers = markersOf(FULL);
    const projections = projectMarkers(markers, cameraFor("tres_quartos", WIDE), WIDE);
    const requests = requestsFor(markers, projections, WIDE, "fine").reverse();
    const before = JSON.stringify(requests);
    placeMarkers(requests, WIDE, [{ left: 0, top: 0, right: 100, bottom: 40 }]);
    expect(JSON.stringify(requests)).toBe(before);
  });

  it("com a câmera parada, quadros seguidos projetam igual e o lugar não oscila", () => {
    for (const itens of Object.values(SCENES)) {
      for (const view of CAMERA_VIEW_IDS) {
        const markers = markersOf(itens);
        const camera = cameraFor(view, WIDE);
        let lastKey = "";
        let lastSpots = "";
        let changes = 0;
        for (let frame = 0; frame < 30; frame += 1) {
          // Como o LabelProjector: atualiza a matriz e só avisa quando a projeção muda.
          camera.updateMatrixWorld();
          const projections = projectMarkers(markers, camera, WIDE);
          const key = JSON.stringify(projections);
          if (key !== lastKey) {
            lastKey = key;
            changes += 1;
          }
          const spots = JSON.stringify(placeMarkers(requestsFor(markers, projections, WIDE, "fine"), WIDE));
          if (frame > 0) {
            expect(spots).toBe(lastSpots);
          }
          lastSpots = spots;
        }
        expect(changes).toBe(1);
      }
    }
  });

  it("reaplicar a mesma pose (fim da transição de vista) não move nenhum marcador", () => {
    for (const view of CAMERA_VIEW_IDS) {
      const markers = markersOf(FULL);
      const camera = cameraFor(view, WIDE);
      const first = projectMarkers(markers, camera, WIDE);
      applyPose(camera, poseForView(CAMERA_VIEWS[view], WIDE.width / WIDE.height));
      camera.updateMatrixWorld();
      expect(projectMarkers(markers, camera, WIDE)).toEqual(first);
    }
  });

  it("a projeção é em pixels inteiros: ruído de ponto flutuante na câmera não mexe nos marcadores", () => {
    const markers = markersOf(FULL);
    const camera = cameraFor("tres_quartos", WIDE);
    const projections = projectMarkers(markers, camera, WIDE);
    for (const projection of Object.values(projections)) {
      expect(Number.isInteger(projection.base.x) && Number.isInteger(projection.base.y)).toBe(true);
      expect(Number.isInteger(projection.label.x) && Number.isInteger(projection.label.y)).toBe(true);
    }
  });

  it("trocar de vista e voltar devolve o mesmo lugar", () => {
    const markers = markersOf(FULL);
    const place = (view: CameraViewId) =>
      placeMarkers(requestsFor(markers, projectMarkers(markers, cameraFor(view, WIDE), WIDE), WIDE, "fine"), WIDE);
    const start = place("tres_quartos");
    const front = place("frontal");
    expect(front).not.toEqual(start);
    expect(place("tres_quartos")).toEqual(start);
  });
});





