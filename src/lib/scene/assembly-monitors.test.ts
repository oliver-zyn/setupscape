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
import { MONITOR_GAP, monitorStandWidth } from "./assembly-monitors";
import { MONITOR_ARM_PRODUCT_IDS } from "./monitor-arm";
import { MONITOR_PANEL } from "./assembly-body";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import { addSecondMonitor, setDeskModel, setMonitorOrientation } from "./edit";
import { allowsPortrait, portraitBlock } from "./monitors";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation } from "./slots";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function monitorProduct(
  id: string,
  escala: { x?: number; y?: number } | undefined,
  modelo = "monitor_27_flat",
): PublicProduct {
  return {
    id,
    categoria: "monitor",
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id: modelo,
    params_3d: escala ? { escala } : {},
  } as unknown as PublicProduct;
}

const PRODUCTS = {
  m24: monitorProduct("m24", { x: 0.89, y: 0.89 }),
  m27: monitorProduct("m27", undefined),
  m34: monitorProduct("m34", { x: 1.33, y: 0.99 }),
  m43: monitorProduct("m43", { x: 1.59, y: 1.59 }),
  m49: monitorProduct("m49", { x: 2 }),
  // A família da T98: a escala vale sobre a tela nominal de cada modelo.
  m27c: monitorProduct("m27c", undefined, "monitor_27_curved"),
  m34f: monitorProduct("m34f", undefined, "monitor_ultrawide_flat"),
  m34c: monitorProduct("m34c", undefined, "monitor_ultrawide_curved"),
  m45c: monitorProduct("m45c", { x: 1.31, y: 1.31 }, "monitor_ultrawide_curved"),
  m49s: monitorProduct("m49s", undefined, "monitor_superwide_curved"),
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
    expect(allowsPortrait(PRODUCTS.m34)).toBe(false);
    expect(allowsPortrait(PRODUCTS.m49)).toBe(false);
    expect(allowsPortrait(PRODUCTS.m43)).toBe(true);
    const [drawn] = monitorsOf(sceneOn("desk_120", monitor("m34", "retrato")));
    expect(drawn?.body.kind === "model" && drawn.body.portrait).toBe(false);
  });

  it("pelo modelo: só o 27\" plano vai para retrato; ultrawide, superwide e curvo não", () => {
    expect(portraitBlock(PRODUCTS.m27)).toBeNull();
    expect(portraitBlock(PRODUCTS.m34f)).toBe("ultrawide");
    expect(portraitBlock(PRODUCTS.m34c)).toBe("ultrawide");
    expect(portraitBlock(PRODUCTS.m49s)).toBe("ultrawide");
    expect(portraitBlock(PRODUCTS.m27c)).toBe("curvo");
    // Sem modelo da família, a regra antiga da razão da escala.
    expect(portraitBlock({ modelo_3d_id: null, params_3d: { escala: { x: 2 } } })).toBe("ultrawide");
    expect(portraitBlock({ modelo_3d_id: null, params_3d: {} })).toBeNull();
  });

  it.each([null, MANIFEST])("cena salva com o curvo em retrato abre em paisagem, sem erro (manifesto %#)", (manifest) => {
    const saved = parseScene(JSON.parse(JSON.stringify(sceneOn("desk_120", monitor("m27c", "retrato")))));
    if (!saved.ok) throw new Error(saved.error);
    const [drawn] = monitorsOf(saved.scene, manifest);
    const [width] = drawn ? sizeOf(drawn.body) : [0];
    expect(width).toBeCloseTo(0.617, 9);
    expect(shownMonitors(saved.scene, lookup)[0]?.portrait).toBe(false);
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
    const standHalf = (monitorStandWidth("monitor_27_flat") * 2) / 2;
    expect(only.position[0] - standHalf).toBeGreaterThanOrEqual(top.minX - 1e-9);
    expect(only.position[0] + standHalf).toBeLessThanOrEqual(top.maxX + 1e-9);
    expect(edges(only).left).toBeGreaterThanOrEqual(ROOM.leftWallX);
  });

  it("a largura do pé é a do modelo (0,26 nos 27\", 0,30 no ultrawide, 0,38 no superwide), vezes a escala x", () => {
    expect(monitorStandWidth("monitor_27_flat")).toBe(0.26);
    expect(monitorStandWidth("monitor_27_curved")).toBe(0.26);
    expect(monitorStandWidth("monitor_ultrawide_flat")).toBe(0.3);
    expect(monitorStandWidth("monitor_ultrawide_curved")).toBe(0.3);
    expect(monitorStandWidth("monitor_superwide_curved")).toBe(0.38);
    expect(monitorStandWidth(null)).toBe(0.26);
    // O superwide sozinho na desk_120: o pé de 0,38 cabe no tampo, centrado no encaixe.
    const [only] = monitorsOf(sceneOn("desk_120", monitor("m49s")));
    expect(only?.position[0]).toBeCloseTo(DESK_ANCHORS.desk_120.monitor.position[0], 9);
    expect(only ? sizeOf(only.body)[0] : 0).toBeCloseTo(1.159, 9);
  });

  it.each(DESK_MODEL_IDS)("%s: dois superwide (49\" 32:9) nunca cabem, com ou sem o manifesto", (desk) => {
    const scene = sceneOn(desk, monitor("m49s"), monitor("m49s"));
    expect(monitorsFit(scene, lookup, MANIFEST)).toBe(false);
    expect(monitorsFit(scene, lookup, null)).toBe(false);
    expect(monitorsOf(scene).map((item) => item.key)).toEqual(["monitor-0"]);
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
            const standHalf = (monitorStandWidth(product?.modelo_3d_id) * (product?.params_3d.escala?.x ?? 1)) / 2;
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

describe("papel de parede nas telas (T88)", () => {
  const dressed = (produto_id: string, orientacao: MonitorOrientation, papel_de_parede: "floresta" | "galaxia", suporte?: "braco"): SceneItem => ({
    slot: "monitor",
    produto_id,
    orientacao,
    papel_de_parede,
    ...(suporte ? { suporte } : {}),
  });

  it("cada tela leva o seu papel na proporção da família; sem papel, o corpo não ganha o campo", () => {
    const [ultrawide, portrait] = monitorsOf(
      sceneOn("desk_l", dressed("m34c", "paisagem", "floresta"), dressed("m24", "retrato", "galaxia")),
    );
    expect(ultrawide?.body).toMatchObject({ kind: "model", wallpaper: { theme: "floresta" } });
    expect(ultrawide?.body.kind === "model" && ultrawide.body.wallpaper?.aspect).toBeCloseTo(21 / 9);
    expect(portrait?.body).toMatchObject({ kind: "model", portrait: true, wallpaper: { theme: "galaxia" } });
    expect(portrait?.body.kind === "model" && portrait.body.wallpaper?.aspect).toBeCloseTo(16 / 9);

    const [plain] = monitorsOf(sceneOn("desk_l", monitor("m49s")));
    expect(plain?.body.kind).toBe("model");
    expect(Object.hasOwn(plain!.body, "wallpaper")).toBe(false);
  });

  it("no braço e na caixa genérica: o braço mantém o papel; a caixa fica sem ele", () => {
    const arm = monitorProduct(MONITOR_ARM_PRODUCT_IDS.single, undefined, "monitor_arm_single");
    const withArm = (id: string) => (id === arm.id ? { ...arm, categoria: "monitor_arm" } as PublicProduct : lookup(id));
    const armedScene = sceneOn("desk_l", dressed("m27", "retrato", "floresta", "braco"));
    const [armed] = assembleScene(armedScene, withArm, MANIFEST).items.filter((item) => item.slot === "monitor");
    expect(armed?.body.kind === "model" && armed.body.parts.part_stand).toBe(false);
    expect(armed?.body).toMatchObject({ portrait: true, wallpaper: { theme: "floresta" } });

    const [superwide] = monitorsOf(sceneOn("desk_l", dressed("m49s", "paisagem", "galaxia")));
    expect(superwide?.body.kind === "model" && superwide.body.wallpaper?.aspect).toBeCloseTo(32 / 9);

    const [box] = monitorsOf(sceneOn("desk_l", dressed("m27", "paisagem", "floresta")), null);
    expect(box?.body.kind).toBe("box");
    expect(Object.hasOwn(box!.body, "wallpaper")).toBe(false);
  });
});
