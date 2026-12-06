import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { sceneProductIds } from "@/lib/panel/scene-products";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { ROOM } from "./anchors";
import { assembleScene, wallShelfFit, wallShelfShown, type AssembledItem } from "./assembly";
import { DESK_LAYOUTS, DESK_MODEL_IDS, mainTopRect, type DeskModelId } from "./desks";
import { itemBox } from "./framing-subject";
import { LED_STRIP_PRODUCT_ID } from "./led-strips";
import {
  sceneLightingPreset,
  glowKindOf,
  HEX_GLOW_MAX_LUMINANCE,
  HEX_TINT,
  LIGHTING_PRESETS,
  lightingLuminanceBound,
  linearLuminance,
  mixPresets,
  type LightingMode,
} from "./lighting";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation, MonitorStand } from "./slots";
import {
  HEX_PANEL_GAP,
  HEX_PANEL_PRODUCT_ID,
  HEX_PANEL_SIZE,
  hexPanelColor,
  placeWallShelf,
  HEX_PANEL_CLEARANCE,
  SHELF_BOTTOM,
  SHELF_BOTTOM_WITH_PANEL,
  SHELF_CLEARANCE,
  WALL_SHELF_PRODUCT_ID,
  WALL_SHELF_SIZE,
  wallShelfItemWidth,
  wallShelfProductIds,
  wallShelfSockets,
  type WallShelfLayout,
} from "./wall-shelf";

const ROOT = process.cwd();

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

const MANUAL = (
  JSON.parse(readFileSync(path.join(ROOT, "data", "catalog", "manual.json"), "utf8")) as { produtos: PublicProduct[] }
).produtos;

function monitorProduct(id: string, modelo: string, escala?: number): PublicProduct {
  const params_3d = escala === undefined ? {} : { escala: { x: escala, y: escala } };
  return { id, categoria: "monitor", nome: id, marca: "Marca", specs: {}, modelo_3d_id: modelo, params_3d };
}

const PRODUCTS: PublicProduct[] = [
  ...MANUAL,
  monitorProduct("m27", "monitor_27_flat"),
  monitorProduct("m32", "monitor_27_flat", 32 / 27),
  monitorProduct("m34c", "monitor_ultrawide_curved"),
  monitorProduct("m49s", "monitor_superwide_curved"),
];
const lookup = (id: string) => PRODUCTS.find((product) => product.id === id);

const POSTER: SceneItem = { slot: "extra", produto_id: "poster-moldura-preta" };

function monitor(produto_id: string, orientacao: MonitorOrientation = "paisagem", suporte?: MonitorStand): SceneItem {
  return { slot: "monitor", produto_id, orientacao, ...(suporte ? { suporte } : {}) };
}

function sceneWith(itens: SceneItem[], desk: DeskModelId = "desk_120", extra: Partial<Scene> = {}): Scene {
  const empty = createEmptyScene();
  return { ...empty, ...extra, mesa: { ...empty.mesa, modelo: desk }, itens };
}

const CASES: readonly [string, SceneItem[]][] = [
  ["dois 32\"", [monitor("m32"), monitor("m32")]],
  ["sem nada", []],
  ["um 27\"", [monitor("m27")]],
  ["dois 27\"", [monitor("m27"), monitor("m27")]],
  ["27\" em retrato", [monitor("m27", "retrato")]],
  ["27\" e 27\" em retrato", [monitor("m27"), monitor("m27", "retrato")]],
  ["27\" no braço", [monitor("m27", "paisagem", "braco")]],
  ["dois 27\" no braço", [monitor("m27", "paisagem", "braco"), monitor("m27", "paisagem", "braco")]],
  ["27\" em retrato no braço", [monitor("m27", "retrato", "braco")]],
  ["ultrawide curvo", [monitor("m34c")]],
  ["superwide", [monitor("m49s")]],
  ["pôster", [POSTER]],
  ["27\" e pôster", [monitor("m27"), POSTER]],
  ["dois 27\" e pôster", [monitor("m27"), monitor("m27"), POSTER]],
];

interface Rect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const crosses = (a: Rect, b: Rect) => a.minX < b.maxX - 1e-9 && b.minX < a.maxX - 1e-9 && a.minY < b.maxY - 1e-9 && b.minY < a.maxY - 1e-9;

function wallRect(item: AssembledItem): Rect {
  const { min, max } = itemBox(item);
  return { minX: min[0], maxX: max[0], minY: min[1], maxY: max[1] };
}

function layoutOf(scene: Scene): { layout: WallShelfLayout; items: readonly AssembledItem[] } {
  const assembled = assembleScene({ ...scene, prateleira: { painel: true } }, lookup, MANIFEST);
  return { layout: assembled.wallShelf.layout, items: assembled.items };
}

describe("prateleira: lugar na parede, em todas as mesas", () => {
  it.each(DESK_MODEL_IDS.flatMap((desk) => CASES.map(([name, itens]) => [desk, name, itens] as const)))(
    "%s, %s: acima dos monitores e do braço, sobre o tampo principal, sem cruzar o pôster; o painel sob ela, fora deles",
    (desk, _name, itens) => {
      const { layout, items } = layoutOf(sceneWith(itens, desk));
      const shelf = layout.shelf;
      expect(shelf, "a prateleira cabe nesses casos").not.toBeNull();
      if (!shelf) return;
      const [x, bottom, z] = shelf.position;
      expect(z).toBe(ROOM.backWallZ);
      expect(bottom).toBeGreaterThanOrEqual(SHELF_BOTTOM.min);
      // Só o painel sobe a prateleira além de 1,60 m (até 1,85 m), e só para passar por cima dos monitores.
      expect(bottom).toBeLessThanOrEqual(SHELF_BOTTOM_WITH_PANEL + 1e-9);
      if (bottom > SHELF_BOTTOM.max + 1e-9) expect(layout.panel).not.toBeNull();
      expect(shelf.width).toBeGreaterThanOrEqual(0.6 - 1e-9);
      expect(shelf.width).toBeLessThanOrEqual(WALL_SHELF_SIZE.width + 1e-9);
      const top = mainTopRect(DESK_LAYOUTS[desk]);
      const shelfRect = { minX: x - shelf.width / 2, maxX: x + shelf.width / 2, minY: bottom, maxY: bottom + 0.275 };
      expect(shelfRect.minX).toBeGreaterThanOrEqual(top.minX - 1e-9);
      expect(shelfRect.maxX).toBeLessThanOrEqual(top.maxX + 1e-9);
      expect(shelfRect.minX).toBeGreaterThan(ROOM.leftWallX);
      for (const item of items) {
        if (item.slot === "monitor") {
          expect(bottom - itemBox(item).max[1], item.key).toBeGreaterThanOrEqual(SHELF_CLEARANCE - 1e-9);
        }
        if (item.slot === "extra") {
          expect(crosses(shelfRect, wallRect(item)), "a prateleira cruza o pôster").toBe(false);
        }
      }
      const panel = layout.panel;
      if (!panel) {
        expect(layout.panelBlocker).toBe("espaco");
        return;
      }
      const [px, py, pz] = panel.position;
      expect(pz).toBe(ROOM.backWallZ);
      const panelRect = {
        minX: px - HEX_PANEL_SIZE.width / 2,
        maxX: px + HEX_PANEL_SIZE.width / 2,
        minY: py - HEX_PANEL_SIZE.height / 2,
        maxY: py + HEX_PANEL_SIZE.height / 2,
      };
      expect(bottom - panelRect.maxY, "3 cm ou mais sob a prateleira").toBeGreaterThanOrEqual(HEX_PANEL_GAP.min - 1e-9);
      expect(panelRect.maxX > shelfRect.minX && panelRect.minX < shelfRect.maxX, "parte sob a prateleira").toBe(true);
      expect(panelRect.minX).toBeGreaterThan(ROOM.leftWallX);
      for (const item of items.filter((candidate) => candidate.slot === "monitor" || candidate.slot === "extra")) {
        const rect = wallRect(item);
        expect(crosses(panelRect, rect), `o painel fica atrás de ${item.key}`).toBe(false);
        // Na frente da faixa de um monitor (ou do braço), o painel fica inteiro acima dele, com folga.
        if (item.slot === "monitor" && panelRect.minX < rect.maxX && rect.minX < panelRect.maxX) {
          expect(panelRect.minY - rect.maxY, `folga sobre ${item.key}`).toBeGreaterThanOrEqual(
            HEX_PANEL_CLEARANCE.over - 1e-9,
          );
        }
      }
    },
  );

  it("sem nada na parede, fica no meio do tampo principal, a 1,45 m, com 0,8 m", () => {
    for (const desk of DESK_MODEL_IDS) {
      const { layout } = layoutOf(sceneWith([], desk));
      const top = mainTopRect(DESK_LAYOUTS[desk]);
      expect(layout.shelf).toEqual({ position: [(top.minX + top.maxX) / 2, 1.45, ROOM.backWallZ], width: 0.8 });
    }
  });

  it("com um 27\" no pé, o painel vai para a esquerda dele; com dois, a prateleira sobe e o painel passa por cima", () => {
    const one = layoutOf(sceneWith([monitor("m27")])).layout;
    expect(one.shelf?.position[1]).toBe(1.45);
    expect(one.panel?.position[0]).toBeLessThan(-0.3);
    const two = layoutOf(sceneWith([monitor("m27"), monitor("m27")])).layout;
    expect(two.shelf?.position[1]).toBeGreaterThan(1.45);
    expect(two.panel?.position[0]).toBeCloseTo(-0.12);
  });

  it("com o pôster à esquerda, a prateleira anda para a direita e o painel não cobre o pôster", () => {
    const { layout } = layoutOf(sceneWith([monitor("m27"), POSTER]));
    expect(layout.shelf?.position[0]).toBeGreaterThan(0);
    expect(layout.panel?.position[0]).toBeGreaterThan(0.3);
  });

  it("um monitor alto demais (32\" em retrato) recusa a prateleira e o painel, com o motivo", () => {
    for (const desk of DESK_MODEL_IDS) {
      const { layout } = layoutOf(sceneWith([monitor("m32", "retrato")], desk));
      expect(layout).toEqual({ shelf: null, shelfBlocker: "altura", panel: null, panelBlocker: "prateleira" });
    }
  });

  it.each([
    ["27\" e 27\" em retrato (a foto de referência)", [monitor("m27"), monitor("m27", "retrato")]],
    ["dois 27\" no braço", [monitor("m27", "paisagem", "braco"), monitor("m27", "paisagem", "braco")]],
    ["dois 32\"", [monitor("m32"), monitor("m32")]],
    ["ultrawide curvo", [monitor("m34c")]],
    ["ultrawide curvo no braço", [monitor("m34c", "paisagem", "braco")]],
  ] as const)("%s: sem lado livre, a prateleira sobe e o painel fica inteiro acima dos monitores", (_name, itens) => {
    const heights = DESK_MODEL_IDS.map((desk) => {
      const { layout } = layoutOf(sceneWith([...itens], desk));
      expect(layout.panel, desk).not.toBeNull();
      return layout.shelf?.position[1];
    });
    expect(heights).toMatchSnapshot();
  });

  it("os casos em que o painel ainda é recusado (de todas as mesas e casos acima)", () => {
    const refused = DESK_MODEL_IDS.flatMap((desk) =>
      CASES.filter(([, itens]) => layoutOf(sceneWith(itens, desk)).layout.panel === null).map(([name]) => `${desk}: ${name}`),
    );
    expect(refused).toEqual([]);
  });

  it("sem o painel, a prateleira nunca passa de 1,60 m", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const [, itens] of CASES) {
        const { items } = layoutOf(sceneWith(itens, desk));
        const bottom = placeWallShelf(desk, items, { panel: false }).shelf?.position[1] ?? 0;
        expect(bottom).toBeLessThanOrEqual(SHELF_BOTTOM.max + 1e-9);
      }
    }
  });

  it("sem pôster que deixe 0,6 m, recusa a prateleira por causa dele", () => {
    const wide: AssembledItem = {
      key: "extra-poster",
      slot: "extra",
      position: [0, 1.3, ROOM.backWallZ + 0.01],
      rotationY: 0,
      mirrorX: false,
      body: { kind: "box", size: [0.8, 0.5, 0.02], center: [0, 0.25, 0], color: "#000000" },
    };
    expect(placeWallShelf("desk_120", [wide], { panel: true })).toMatchObject({ shelf: null, shelfBlocker: "poster" });
  });

  it("sem o painel pedido, a prateleira não sobe por causa dele", () => {
    const { items } = layoutOf(sceneWith([monitor("m27"), monitor("m27")]));
    expect(placeWallShelf("desk_120", items, { panel: false })).toEqual({
      shelf: { position: [0, 1.45, ROOM.backWallZ], width: 0.8 },
      shelfBlocker: null,
      panel: null,
      panelBlocker: null,
    });
  });
});

describe("prateleira: encaixes para os objetos (T86)", () => {
  it("os encaixes acompanham a escala x da tábua; y e z não escalam", () => {
    const shelf = { position: [0.1, 1.5, ROOM.backWallZ] as const, width: 0.6 };
    const sockets = wallShelfSockets(shelf);
    expect(sockets.socket_item_1).toEqual([-0.125, 1.525, ROOM.backWallZ + 0.1]);
    expect(sockets.socket_hang_right).toEqual([0.3625, 1.5, ROOM.backWallZ + 0.2]);
    expect(sockets.socket_strip).toEqual([0.1, 1.5, ROOM.backWallZ + 0.185]);
    expect(Object.keys(sockets)).toHaveLength(7);
    expect(wallShelfItemWidth(shelf)).toBeCloseTo(0.15);
  });
});

describe("prateleira: montagem, peças, lista e card", () => {
  it("sem o campo, nada muda: nada desenhado, nenhuma peça pedida", () => {
    const scene = sceneWith([monitor("m27")]);
    const assembled = assembleScene(scene, lookup, MANIFEST);
    expect(assembled.wallShelf).toMatchObject({ shelf: null, panel: null, glow: [] });
    expect(wallShelfProductIds(scene)).toEqual([]);
    expect(hexPanelColor(scene)).toBeNull();
    expect(wallShelfShown(scene, lookup)).toEqual({ shelf: false, panel: false, strip: false });
  });

  it("a peças são genéricas, de categoria escondida, com os modelos wall_shelf e hex_panel", () => {
    expect(lookup(WALL_SHELF_PRODUCT_ID)).toMatchObject({
      categoria: "wall_shelf",
      nome: "Prateleira flutuante",
      marca: "Genérica",
      modelo_3d_id: "wall_shelf",
    });
    expect(lookup(HEX_PANEL_PRODUCT_ID)).toMatchObject({
      categoria: "hex_panel",
      nome: "Painel hexagonal de LED",
      marca: "Genérica",
      modelo_3d_id: "hex_panel",
    });
  });

  it("com prateleira, painel e fita: os modelos na parede, a fita no socket_strip e o halo do painel", () => {
    const scene = sceneWith([monitor("m27")], "desk_120", {
      prateleira: { cor: "#1e1f24", painel: true, cor_painel: "#ff4fa8" },
      fitas: { prateleira: true },
    });
    expect(sceneProductIds(scene)).toEqual(
      expect.arrayContaining([WALL_SHELF_PRODUCT_ID, HEX_PANEL_PRODUCT_ID, LED_STRIP_PRODUCT_ID]),
    );
    const { wallShelf, ledStrips } = assembleScene(scene, lookup, MANIFEST);
    const { shelf, panel, layout } = wallShelf;
    if (shelf?.body.kind !== "model" || panel?.body.kind !== "model") throw new Error("sem os modelos");
    expect(shelf.body.model.id).toBe("wall_shelf");
    expect(shelf.body.color).toBe("#1e1f24");
    expect(shelf.body.fallback.center[2]).toBeCloseTo(WALL_SHELF_SIZE.depth / 2);
    expect(panel.body.model.id).toBe("hex_panel");
    expect(panel.body.fallback.center).toEqual([0, 0, HEX_PANEL_SIZE.depth / 2]);
    expect(wallShelf.glow.map((decal) => decal.name)).toEqual(["brilho_painel_hexagonal"]);
    const strip = ledStrips.items.find((candidate) => candidate.place === "prateleira");
    expect(strip?.position).toEqual(layout.shelf && wallShelfSockets(layout.shelf).socket_strip);
    expect(strip?.length).toBeCloseTo(0.76);
    expect(ledStrips.glow.map((decal) => decal.name)).toContain("brilho_fita_prateleira");
    expect(hexPanelColor(scene)).toBe("#ff4fa8");

    const extras = buildPartsList(scene, lookup).find((group) => group.id === "extras");
    const names = extras?.lines.map((line) => (line.status === "ready" ? line.name : line.key));
    expect(names).toEqual(["Prateleira flutuante", "Painel hexagonal de LED", "Fita de LED"]);
    const card = cardParts(scene, lookup, 20).map((part) => part.name);
    expect(card).toEqual(expect.arrayContaining(["Prateleira flutuante", "Painel hexagonal de LED", "Fita de LED"]));
  });

  it("a fita da prateleira soma na quantidade de fitas", () => {
    const scene = sceneWith([monitor("m27")], "desk_120", { prateleira: {}, fitas: { mesa: true, prateleira: true } });
    const extras = buildPartsList(scene, lookup).find((group) => group.id === "extras");
    expect(extras?.lines.find((line) => line.key === "extra:fitas")?.quantity).toBe(2);
  });

  it("sem lugar na parede, nada aparece nem entra na lista, e o painel da cena sabe o motivo", () => {
    const scene = sceneWith([monitor("m32", "retrato")], "desk_120", { prateleira: { painel: true }, fitas: { prateleira: true } });
    const { wallShelf, ledStrips } = assembleScene(scene, lookup, MANIFEST);
    expect(wallShelf).toMatchObject({ shelf: null, panel: null, glow: [] });
    expect(ledStrips.items).toEqual([]);
    expect(wallShelfShown(scene, lookup)).toEqual({ shelf: false, panel: false, strip: false });
    expect(buildPartsList(scene, lookup).find((group) => group.id === "extras")).toBeUndefined();
    expect(wallShelfFit(scene, lookup, MANIFEST)).toMatchObject({ shelfBlocker: "altura", panelBlocker: "prateleira" });
  });

  it("a cor do painel: a própria, senão a da luz do quarto (também com \"ambiente\"), senão o roxo padrão", () => {
    expect(hexPanelColor(sceneWith([], "desk_120", { prateleira: { painel: true } }))).toBe("#9050ff");
    const lit = { ambiente: { cor: "#2cc8e8", intensidade: 0.5 } };
    expect(hexPanelColor(sceneWith([], "desk_120", { ...lit, prateleira: { painel: true } }))).toBe("#2cc8e8");
    expect(hexPanelColor(sceneWith([], "desk_120", { ...lit, prateleira: { painel: true, cor_painel: "ambiente" } }))).toBe(
      "#2cc8e8",
    );
    expect(hexPanelColor(sceneWith([], "desk_120", { prateleira: {} }))).toBeNull();
  });
});

describe("painel hexagonal: luz", () => {
  const MODES: readonly LightingMode[] = ["day", "night"];
  const COLORS = ["#9050ff", "#ff4fa8", "#2cc8e8", "#ffffff", "#ffd166", "#00ff00", "#000000"];
  const lum = ({ color, intensity }: { color: string; intensity: number }) => linearLuminance(color) * intensity;

  it("emissive_hex é um tipo de brilho próprio, sem luz pontual", () => {
    expect(glowKindOf("emissive_hex")).toBe("hex");
    for (const mode of MODES) {
      expect(Object.keys(LIGHTING_PRESETS[mode].glow)).not.toContain("hex");
      expect(LIGHTING_PRESETS[mode].hexGlow.intensity).toBe(0);
    }
  });

  it("sem painel, a luz é a de sempre", () => {
    for (const mode of MODES) {
      expect(sceneLightingPreset(mode, undefined, null, null, null)).toBe(LIGHTING_PRESETS[mode]);
    }
  });

  it("mais forte à noite, discreto de dia, com tetos de luminância para qualquer cor", () => {
    const day = sceneLightingPreset("day", undefined, null, null, "#ff4fa8");
    const night = sceneLightingPreset("night", undefined, null, null, "#ff4fa8");
    expect(night.emissive.hex.intensity).toBeGreaterThan(day.emissive.hex.intensity * 4);
    expect(night.hexGlow.intensity).toBeGreaterThan(day.hexGlow.intensity * 4);
    for (const mode of MODES) {
      for (const cor of COLORS) {
        const lit = sceneLightingPreset(mode, undefined, null, null, cor);
        expect(lum(lit.emissive.hex), `${mode} ${cor}`).toBeLessThanOrEqual(HEX_TINT[mode].maxEmissiveLuminance + 1e-9);
        expect(lum(lit.hexGlow), `${mode} ${cor}`).toBeLessThanOrEqual(HEX_GLOW_MAX_LUMINANCE + 1e-9);
      }
      expect(lum(sceneLightingPreset("day", undefined, null, null, "#ffffff").emissive.hex)).toBeLessThan(
        LIGHTING_PRESETS.day.bloom.threshold,
      );
    }
  });

  it("o bloom não estoura: nem com a luz do quarto no máximo, fitas e painel juntos", () => {
    for (const cor of COLORS) {
      const lit = sceneLightingPreset("night", { cor, intensidade: 1 }, cor, null, cor);
      expect(lightingLuminanceBound(lit), cor).toBeLessThan(LIGHTING_PRESETS.night.bloom.threshold);
    }
  });

  it("a troca dia↔noite leva o painel junto, sem salto", () => {
    const day = sceneLightingPreset("day", undefined, null, null, "#ff4fa8");
    const night = sceneLightingPreset("night", undefined, null, null, "#ff4fa8");
    const middle = mixPresets(day, night, 0.5);
    expect(middle.hexGlow.intensity).toBeCloseTo((day.hexGlow.intensity + night.hexGlow.intensity) / 2);
    expect(middle.emissive.hex.color).toBe("#ff4fa8");
  });
});
