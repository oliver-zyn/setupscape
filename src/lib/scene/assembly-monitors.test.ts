import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { productOfScene, sameBodyInPlace } from "@/components/scene/items/item-motion";
import { groupProductNames } from "@/components/scene/markers";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { DESK_ANCHORS, ROOM } from "./anchors";
import { assembleScene, monitorsFit, shownMonitors, sizeOf, type AssembledItem } from "./assembly";
import { MONITOR_GAP, MONITOR_STAND_WIDTH } from "./assembly-monitors";
import { MONITOR_PANEL } from "./assembly-body";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import { addSecondMonitor, setDeskModel, setMonitorOrientation } from "./edit";
import { allowsPortrait } from "./monitors";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation } from "./slots";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function monitorProduct(id: string, escala: { x?: number; y?: number } | undefined): PublicProduct {
  return {
    id,
    categoria: "monitor",
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id: "monitor_27_flat",
    params_3d: escala ? { escala } : {},
  } as unknown as PublicProduct;
}

const PRODUCTS = {
  m24: monitorProduct("m24", { x: 0.89, y: 0.89 }),
  m27: monitorProduct("m27", undefined),
  m34: monitorProduct("m34", { x: 1.33, y: 0.99 }),
  m43: monitorProduct("m43", { x: 1.59, y: 1.59 }),
  m49: monitorProduct("m49", { x: 2 }),
};
const lookup = (id: string) => Object.values(PRODUCTS).find((product) => product.id === id);

const monitor = (produto_id: string, orientacao: MonitorOrientation = "paisagem"): SceneItem => ({
  slot: "monitor",
  produto_id,
  orientacao,
});

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function monitorsOf(scene: Scene, manifest: ModelManifest | null = MANIFEST): AssembledItem[] {
  return assembleScene(scene, lookup, manifest).items.filter((item) => item.slot === "monitor");
}

function edges(item: AssembledItem): { left: number; right: number } {
  const [width] = sizeOf(item.body);
  return { left: item.position[0] - width / 2, right: item.position[0] + width / 2 };
}

describe("retrato", () => {
  it("o modelo gira só o painel: a largura no tampo é a altura do painel e a borda de baixo fica na mesma folga", () => {
    const [drawn] = monitorsOf(sceneOn("desk_120", monitor("m24", "retrato")));
    expect(drawn?.body.kind).toBe("model");
    if (drawn?.body.kind !== "model") return;
    expect(drawn.body.portrait).toBe(true);
    const [width, height] = sizeOf(drawn.body);
    expect(width).toBeCloseTo(MONITOR_PANEL.height * 0.89, 9);
    expect(height).toBeCloseTo(MONITOR_PANEL.lift * 0.89 + 0.615 * 0.89, 9);
    expect(drawn.rotationY).toBe(0);
  });

  it("a caixa genérica fica de pé com as medidas do modelo em retrato", () => {
    const [drawn] = monitorsOf(sceneOn("desk_120", monitor("m27", "retrato")), null);
    const standing = MONITOR_PANEL.lift + 0.615;
    expect(drawn?.body).toMatchObject({
      kind: "box",
      size: [MONITOR_PANEL.height, standing, 0.06],
      center: [0, standing / 2, 0],
    });
  });

  it("ultrawide não fica em retrato: uma cena vinda de fora desenha em paisagem", () => {
    expect(allowsPortrait(PRODUCTS.m34.params_3d)).toBe(false);
    expect(allowsPortrait(PRODUCTS.m49.params_3d)).toBe(false);
    expect(allowsPortrait(PRODUCTS.m43.params_3d)).toBe(true);
    const [drawn] = monitorsOf(sceneOn("desk_120", monitor("m34", "retrato")));
    expect(drawn?.body.kind === "model" && drawn.body.portrait).toBe(false);
  });

  it("virar retrato é troca para a animação, e cada monitor tem a própria peça", () => {
    const landscape = sceneOn("desk_120", monitor("m27"), monitor("m24"));
    const portrait = setMonitorOrientation(landscape, 1, "retrato");
    const before = monitorsOf(landscape)[1];
    const after = monitorsOf(portrait)[1];
    if (!before || !after) throw new Error("sem o segundo monitor");
    expect(sameBodyInPlace(before, after)).toBe(false);
    expect(productOfScene(landscape)(before)).toBe("m24");
    expect(productOfScene(landscape)(monitorsOf(landscape)[0] as AssembledItem)).toBe("m27");
  });
});

describe("dois monitores lado a lado", () => {
  it("um 27\" em paisagem e um 24\" em retrato: o segundo à direita, com a folga, e o marcador no centro do conjunto", () => {
    const scene = sceneOn("desk_140", monitor("m27"), monitor("m24", "retrato"));
    const assembled = assembleScene(scene, lookup, MANIFEST);
    const [first, second] = assembled.items.filter((item) => item.slot === "monitor");
    if (!first || !second) throw new Error("faltou monitor");
    expect(first.key).toBe("monitor-0");
    expect(second.key).toBe("monitor-1");
    expect(edges(second).left - edges(first).right).toBeCloseTo(MONITOR_GAP, 9);
    const center = (edges(first).left + edges(second).right) / 2;
    expect(assembled.slotAnchors.monitor.position[0]).toBeCloseTo(center, 9);
    expect(center).toBeCloseTo(DESK_ANCHORS.desk_140.monitor.position[0], 9);
  });

  it.each(DESK_MODEL_IDS)("%s: dois em retrato cabem, centrados no encaixe", (desk) => {
    const scene = sceneOn(desk, monitor("m27", "retrato"), monitor("m27", "retrato"));
    expect(monitorsFit(scene, lookup, MANIFEST)).toBe(true);
    const drawn = monitorsOf(scene);
    expect(drawn).toHaveLength(2);
    const [first, second] = drawn.map(edges);
    expect(((first?.left ?? 0) + (second?.right ?? 0)) / 2).toBeCloseTo(DESK_ANCHORS[desk].monitor.position[0], 9);
  });

  it.each(DESK_MODEL_IDS)("%s: dois 49\" não cabem; só o principal aparece, com o pé no tampo e a tela fora da parede", (desk) => {
    const scene = sceneOn(desk, monitor("m49"), monitor("m49"));
    expect(monitorsFit(scene, lookup, MANIFEST)).toBe(false);
    const drawn = monitorsOf(scene);
    expect(drawn.map((item) => item.key)).toEqual(["monitor-0"]);
    const [only] = drawn;
    if (!only) throw new Error("sem monitor");
    const { top } = DESK_ANCHORS[desk];
    const standHalf = (MONITOR_STAND_WIDTH * 2) / 2;
    expect(only.position[0] - standHalf).toBeGreaterThanOrEqual(top.minX - 1e-9);
    expect(only.position[0] + standHalf).toBeLessThanOrEqual(top.maxX + 1e-9);
    expect(edges(only).left).toBeGreaterThanOrEqual(ROOM.leftWallX);
  });

  it.each(DESK_MODEL_IDS)("%s: todo par que cabe tem os pés no tampo e as telas entre as paredes", (desk) => {
    const ids = Object.keys(PRODUCTS);
    for (const a of ids) {
      for (const b of ids) {
        for (const orientacao of ["paisagem", "retrato"] as const) {
          const scene = sceneOn(desk, monitor(a), monitor(b, orientacao));
          const drawn = monitorsOf(scene);
          expect(drawn).toHaveLength(monitorsFit(scene, lookup, MANIFEST) ? 2 : 1);
          const { top } = DESK_ANCHORS[desk];
          for (const item of drawn) {
            const product = lookup(item.key === "monitor-0" ? a : b);
            const standHalf = (MONITOR_STAND_WIDTH * (product?.params_3d.escala?.x ?? 1)) / 2;
            expect(item.position[0] - standHalf).toBeGreaterThanOrEqual(top.minX - 1e-9);
            expect(item.position[0] + standHalf).toBeLessThanOrEqual(top.maxX + 1e-9);
            expect(edges(item).left).toBeGreaterThanOrEqual(ROOM.leftWallX - 1e-9);
          }
        }
      }
    }
  });

  it.each(DESK_MODEL_IDS)("%s: sem o manifesto (servidor), as caixas decidem e põem igual ao modelo", (desk) => {
    const ids = Object.keys(PRODUCTS);
    for (const a of ids) {
      for (const b of ids) {
        for (const orientacao of ["paisagem", "retrato"] as const) {
          const scene = sceneOn(desk, monitor(a, orientacao), monitor(b));
          expect(monitorsFit(scene, lookup, null)).toBe(monitorsFit(scene, lookup, MANIFEST));
          const xs = (manifest: ModelManifest | null) => monitorsOf(scene, manifest).map((item) => item.position);
          expect(xs(null)).toEqual(xs(MANIFEST));
        }
      }
    }
  });

  it("o painel confere a edição antes: dois 43\" não cabem na desk_140, com um em retrato cabem", () => {
    const one = sceneOn("desk_140", monitor("m43"));
    expect(monitorsFit(addSecondMonitor(one), lookup, MANIFEST)).toBe(false);
    const portrait = sceneOn("desk_140", monitor("m43"), monitor("m43", "retrato"));
    expect(monitorsFit(portrait, lookup, MANIFEST)).toBe(true);
    expect(monitorsFit(setMonitorOrientation(portrait, 1, "paisagem"), lookup, MANIFEST)).toBe(false);
  });
});

/** As linhas de monitor da lista de peças: nome com a nota e quantidade. */
function monitorListLines(scene: Scene): (readonly [string, number] | null)[] {
  const lines = buildPartsList(scene, lookup).find((group) => group.id === "monitor")?.lines ?? [];
  return lines.map((line) => (line.status === "ready" ? ([line.name, line.quantity] as const) : null));
}

describe("o par que não cabe na mesa", () => {
  it("troca de mesa: dois 43\" cabem na desk_160; na desk_140 o segundo sai da cena, da lista do 2×, do card e do marcador", () => {
    const wide = sceneOn("desk_160", monitor("m43"), monitor("m43"));
    expect(monitorsOf(wide)).toHaveLength(2);
    expect(shownMonitors(wide, lookup).map((entry) => entry.shown)).toEqual([true, true]);
    expect(monitorListLines(wide)).toEqual([["Marca m43", 2]]);

    const narrow = setDeskModel(wide, "desk_140");
    expect(narrow.itens.filter((item) => item.slot === "monitor")).toHaveLength(2);
    expect(monitorsOf(narrow).map((item) => item.key)).toEqual(["monitor-0"]);
    expect(shownMonitors(narrow, lookup).map((entry) => entry.shown)).toEqual([true, false]);
    expect(monitorListLines(narrow)).toEqual([
      ["Marca m43", 1],
      ["Marca m43 (não coube na mesa)", 1],
    ]);
    expect(cardParts(narrow, lookup).map((part) => part.name)).toEqual(["Marca m43"]);
    expect(groupProductNames("monitor", narrow, lookup)).toEqual(["Marca m43"]);
  });

  it("link da versão 1 com 2× 49\": a cena desenha um, e lista, card e marcador contam um", () => {
    const empty = createEmptyScene();
    const result = parseScene({
      ...empty,
      versao: 1,
      mesa: { ...empty.mesa, modelo: "desk_160" },
      itens: [{ slot: "monitor", produto_id: "m49", quantidade: 2 }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const scene = result.scene;
    expect(monitorsOf(scene)).toHaveLength(1);
    expect(shownMonitors(scene, lookup).map((entry) => entry.shown)).toEqual([true, false]);
    expect(monitorListLines(scene)).toEqual([
      ["Marca m49", 1],
      ["Marca m49 (não coube na mesa)", 1],
    ]);
    expect(cardParts(scene, lookup).map((part) => part.name)).toEqual(["Marca m49"]);
    expect(groupProductNames("monitor", scene, lookup)).toEqual(["Marca m49"]);
  });
});

describe("lista de peças e card", () => {
  it("dois iguais viram 2×; diferentes ficam um por linha, com o retrato marcado", () => {
    const same = sceneOn("desk_120", monitor("m27"), monitor("m27"));
    expect(buildPartsList(same, lookup).find((group) => group.id === "monitor")?.lines).toMatchObject([
      { status: "ready", quantity: 2 },
    ]);
    expect(cardParts(same, lookup).map((part) => part.name)).toEqual(["2× Marca m27"]);
    const mixed = sceneOn("desk_120", monitor("m27"), monitor("m24", "retrato"));
    const lines = buildPartsList(mixed, lookup).find((group) => group.id === "monitor")?.lines ?? [];
    expect(lines.map((line) => (line.status === "ready" ? [line.name, line.quantity] : null))).toEqual([
      ["Marca m27", 1],
      ["Marca m24 (retrato)", 1],
    ]);
    expect(cardParts(mixed, lookup).map((part) => part.name)).toEqual(["Marca m27", "Marca m24"]);
  });

  it("a mesma peça em paisagem e em retrato: duas linhas na lista, 2× no card e no marcador", () => {
    const scene = sceneOn("desk_120", monitor("m24"), monitor("m24", "retrato"));
    expect(monitorListLines(scene)).toEqual([
      ["Marca m24", 1],
      ["Marca m24 (retrato)", 1],
    ]);
    expect(cardParts(scene, lookup).map((part) => part.name)).toEqual(["2× Marca m24"]);
    expect(groupProductNames("monitor", scene, lookup)).toEqual(["2× Marca m24"]);
  });

  it("ultrawide pedindo retrato (cena vinda de fora) aparece em paisagem também na lista", () => {
    const scene = sceneOn("desk_120", monitor("m34", "retrato"));
    expect(monitorListLines(scene)).toEqual([["Marca m34", 1]]);
    const pair = sceneOn("desk_160", monitor("m27"), monitor("m27", "retrato"));
    expect(monitorListLines(pair)).toEqual([
      ["Marca m27", 1],
      ["Marca m27 (retrato)", 1],
    ]);
  });
});
