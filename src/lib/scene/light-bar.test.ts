import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import { extraHiddenNotice } from "@/lib/panel/extras";
import { assemblyProductIds } from "@/lib/panel/scene-products";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { createSceneStore } from "@/store/scene-store";
import { monitorTopSupport } from "./accessory-spots";
import { assembleScene, type AssembledItem } from "./assembly";
import { DESK_MODEL_IDS, DESK_TOP_Y, DESK_LAYOUTS, mainTopRect, type DeskModelId } from "./desks";
import * as edit from "./edit";
import { addExtraWhereItFits } from "./extra-fit";
import {
  BAR_GLOW_MAX_LUMINANCE,
  BAR_LIGHT_MAX_LUMINANCE,
  BAR_TINT,
  glowKindOf,
  LIGHTING_PRESETS,
  lightingLuminanceBound,
  linearLuminance,
  mixPresets,
  sceneLightingPreset,
} from "./lighting";
import {
  DEFAULT_LIGHT_BAR_COLOR,
  LIGHT_BAR_FACE_TILT,
  LIGHT_BAR_KEY,
  LIGHT_BAR_PRODUCT_ID,
  lightBarColor,
  lightBarProductIds,
  lightBarScaleX,
  webcamShiftBesideBar,
} from "./light-bar";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation, MonitorStand } from "./slots";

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

function product(id: string, modelo: string, params_3d = {}): PublicProduct {
  return { id, categoria: "monitor", nome: id, marca: "Marca", specs: {}, modelo_3d_id: modelo, params_3d };
}

const PRODUCTS: PublicProduct[] = [
  ...MANUAL,
  product("m27", "monitor_27_flat"),
  product("m27-alto", "monitor_27_flat", { escala: { y: 1.1 } }),
  product("m27c", "monitor_27_curved"),
  product("m34", "monitor_ultrawide_curved"),
  product("m34f", "monitor_ultrawide_flat"),
  product("m49", "monitor_superwide_curved"),
];
const lookup = (id: string) => PRODUCTS.find((entry) => entry.id === id);
const WEBCAM = "webcam-preta";

function monitor(id: string, orientacao: MonitorOrientation = "paisagem", suporte?: MonitorStand): SceneItem {
  return { slot: "monitor", produto_id: id, orientacao, ...(suporte ? { suporte } : {}) };
}

function sceneWith(itens: SceneItem[], extra: Partial<Scene> = {}, desk: DeskModelId = "desk_120"): Scene {
  const empty = createEmptyScene();
  return { ...empty, ...extra, mesa: { ...empty.mesa, modelo: desk }, itens };
}

const withBar = (itens: SceneItem[], cor?: string, extra: Partial<Scene> = {}) =>
  sceneWith(itens, { ...extra, barra_luz: cor === undefined ? {} : { cor } });

function assemble(scene: Scene) {
  return assembleScene(scene, lookup, MANIFEST);
}

function itemOf(scene: Scene, key: string): AssembledItem | undefined {
  return assemble(scene).items.find((item) => item.key === key);
}

describe("barra de luz: schema e migração", () => {
  it("o campo é opcional: sem ele, a cena valida e fica sem barra", () => {
    const parsed = parseScene(sceneWith([monitor("m27")]));
    expect(parsed.ok && parsed.scene.barra_luz).toBeUndefined();
  });

  it("aceita a barra sem cor, com cor (em minúsculas) e com `ambiente`", () => {
    for (const barra_luz of [{}, { cor: "#ABCDEF" }, { cor: "ambiente" }]) {
      const parsed = parseScene({ ...sceneWith([monitor("m27")]), barra_luz });
      expect(parsed.ok, JSON.stringify(barra_luz)).toBe(true);
    }
    const parsed = parseScene({ ...sceneWith([monitor("m27")]), barra_luz: { cor: "#ABCDEF" } });
    expect(parsed.ok && parsed.scene.barra_luz).toEqual({ cor: "#abcdef" });
  });

  it("recusa cor fora do formato e chave desconhecida, com erro em português", () => {
    const badColor = parseScene({ ...sceneWith([monitor("m27")]), barra_luz: { cor: "azul" } });
    expect(badColor).toEqual({ ok: false, error: expect.stringContaining("cor da barra de luz inválida") });
    const badKey = parseScene({ ...sceneWith([monitor("m27")]), barra_luz: { brilho: 2 } });
    expect(badKey.ok).toBe(false);
    expect(badKey.ok ? "" : badKey.error).toMatch(/barra_luz/);
  });

  it("v1 e v2 migram sem barra", () => {
    const v2 = { ...sceneWith([monitor("m27")]), versao: 2 };
    const parsed = parseScene(v2);
    expect(parsed.ok && parsed.scene.barra_luz).toBeUndefined();
    const v1 = { ...v2, versao: 1, itens: [{ slot: "monitor", produto_id: "m27" }] };
    const parsedV1 = parseScene(v1);
    expect(parsedV1.ok && "barra_luz" in parsedV1.scene).toBe(false);
  });

  it("sem o campo, a montagem é a mesma de antes (nenhuma peça, luz ou poça nova)", () => {
    const plain = assemble(sceneWith([monitor("m27"), { slot: "extra", produto_id: WEBCAM }]));
    expect(plain.lightBar).toBeNull();
    expect(plain.items.some((item) => item.key === LIGHT_BAR_KEY)).toBe(false);
    expect(plain.extras.find((entry) => entry.produtoId === WEBCAM)?.blocker).toBeNull();
  });
});

describe("barra de luz: edição", () => {
  it("liga sem cor, troca a cor, segue a luz do quarto e volta ao padrão", () => {
    const on = edit.setLightBar(sceneWith([monitor("m27")]), true);
    expect(on.barra_luz).toEqual({});
    expect(edit.setLightBar(on, true)).toBe(on);
    const colored = edit.setLightBarColor(on, "#FF00AA");
    expect(colored.barra_luz).toEqual({ cor: "#ff00aa" });
    expect(edit.setLightBarColor(colored, "ambiente").barra_luz).toEqual({ cor: "ambiente" });
    expect(edit.setLightBarColor(colored, null).barra_luz).toEqual({});
    expect(edit.setLightBarColor(on, null)).toBe(on);
    expect("barra_luz" in edit.setLightBar(colored, false)).toBe(false);
    for (const scene of [on, colored]) expect(parseScene(scene).ok).toBe(true);
  });

  it("recusa ligar sem monitor, cor sem barra e cor inválida", () => {
    expect(() => edit.setLightBar(sceneWith([]), true)).toThrow("escolha um monitor antes da barra de luz");
    expect(() => edit.setLightBarColor(sceneWith([monitor("m27")]), "#ffffff")).toThrow("ligue a barra");
    expect(() => edit.setLightBarColor(withBar([monitor("m27")]), "roxo")).toThrow("cor inválida");
  });

  it("tirar o último monitor apaga a barra; tirar só o 2º ou trocar o produto a mantém", () => {
    const pair = withBar([monitor("m27"), monitor("m27")], "#ff00aa");
    expect(edit.removeMonitor(pair, 1).barra_luz).toEqual({ cor: "#ff00aa" });
    expect(edit.removeMonitor(pair, 0).barra_luz).toEqual({ cor: "#ff00aa" });
    expect("barra_luz" in edit.removeMonitor(edit.removeMonitor(pair, 1), 0)).toBe(false);
    expect("barra_luz" in edit.removeSlotItem(pair, "monitor")).toBe(false);
    expect(edit.setMonitorProduct(pair, 0, "m34", "paisagem").barra_luz).toEqual({ cor: "#ff00aa" });
  });

  it("o store liga, pinta e tira a barra junto com o último monitor", () => {
    const store = createSceneStore(sceneWith([monitor("m27")]));
    store.getState().setLightBar(true);
    store.getState().setLightBarColor("ambiente");
    expect(store.getState().scene.barra_luz).toEqual({ cor: "ambiente" });
    store.getState().removeMonitor(0);
    expect(store.getState().scene.barra_luz).toBeUndefined();
    expect(() => store.getState().setLightBar(true)).toThrow(edit.SceneEditError);
  });
});

describe("barra de luz: cor e peça", () => {
  it("padrão branca quente; `ambiente` segue a luz do quarto (ou o roxo padrão); sem monitor, nada", () => {
    expect(lightBarColor(withBar([monitor("m27")]))).toBe(DEFAULT_LIGHT_BAR_COLOR);
    expect(lightBarColor(withBar([monitor("m27")], "#00ff88"))).toBe("#00ff88");
    expect(lightBarColor(withBar([monitor("m27")], "ambiente"))).toBe(DEFAULT_ROOM_LIGHT_COLOR);
    expect(lightBarColor(withBar([monitor("m27")], "ambiente", { ambiente: { cor: "#ff3366", intensidade: 1 } }))).toBe(
      "#ff3366",
    );
    expect(lightBarColor(sceneWith([monitor("m27")]))).toBeNull();
    expect(lightBarColor(withBar([]))).toBeNull();
  });

  it("a peça entra no cache, na lista (após o monitor) e no card só com a barra num monitor", () => {
    const scene = withBar([monitor("m27")], "#00ff88");
    expect(lightBarProductIds(scene)).toEqual([LIGHT_BAR_PRODUCT_ID]);
    expect(assemblyProductIds(scene)).toContain(LIGHT_BAR_PRODUCT_ID);
    expect(lightBarProductIds(withBar([]))).toEqual([]);
    const lines = buildPartsList(scene, lookup).find((group) => group.id === "monitor")?.lines ?? [];
    expect(lines.map((line) => line.key)).toEqual(["monitor", "monitor:barra_luz"]);
    expect(lines[1]).toMatchObject({ status: "ready", name: expect.stringContaining("Barra de luz"), color: "#00ff88" });
    expect(cardParts(scene, lookup).map((part) => part.label)).toContain("Barra de luz");
    for (const empty of [withBar([]), sceneWith([monitor("m27")])]) {
      const keys = buildPartsList(empty, lookup).flatMap((group) => group.lines.map((line) => line.key));
      expect(keys).not.toContain("monitor:barra_luz");
      expect(cardParts(empty, lookup).map((part) => part.label)).not.toContain("Barra de luz");
    }
  });
});

describe("barra de luz: lugar no monitor 1", () => {
  it("escala x: inteira em paisagem e nos largos, mais curta em retrato", () => {
    expect(lightBarScaleX(0.615)).toBe(1);
    expect(lightBarScaleX(0.814)).toBe(1);
    expect(lightBarScaleX(1.159)).toBe(1);
    expect(lightBarScaleX(0.3607)).toBeCloseTo((0.3607 - 0.02) / 0.45, 6);
  });

  it("no ponto de apoio do monitor 1, com y × escala y, em todos os monitores e mesas", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const id of ["m27", "m27-alto", "m27c", "m34", "m34f", "m49"]) {
        const scene = withBar([monitor(id)]);
        const placed = assemble({ ...scene, mesa: { ...scene.mesa, modelo: desk } });
        const screen = placed.items.find((item) => item.key === "monitor-0")!;
        const bar = placed.items.find((item) => item.key === LIGHT_BAR_KEY)!;
        const [, y, z] = monitorTopSupport(screen.body);
        expect(bar.position[0], `${desk} ${id}`).toBeCloseTo(screen.position[0], 6);
        expect(bar.position[1], `${desk} ${id}`).toBeCloseTo(screen.position[1] + y, 6);
        expect(bar.position[2], `${desk} ${id}`).toBeCloseTo(screen.position[2] + z, 6);
        expect(z).toBe(0.007);
        expect(bar.slot).toBe("monitor");
        expect(bar.body.kind === "model" && bar.body.scale[0]).toBe(1);
      }
    }
    const tall = itemOf(withBar([monitor("m27-alto")]), "monitor-0")!;
    expect(monitorTopSupport(tall.body)[1]).toBeCloseTo(0.4657 * 1.1, 6);
  });

  it("em retrato fica no centro da borda de cima, mais curta; no braço, no monitor posado", () => {
    const portrait = assemble(withBar([monitor("m27", "retrato")]));
    const screen = portrait.items.find((item) => item.key === "monitor-0")!;
    const bar = portrait.items.find((item) => item.key === LIGHT_BAR_KEY)!;
    expect(bar.position[1]).toBeCloseTo(screen.position[1] + monitorTopSupport(screen.body)[1], 6);
    expect(bar.body.kind === "model" && bar.body.scale[0]).toBeCloseTo(lightBarScaleX(0.3607), 6);

    const onArm = assemble(withBar([monitor("m27", "paisagem", "braco")]));
    const armed = onArm.items.find((item) => item.key === "monitor-0")!;
    const armBar = onArm.items.find((item) => item.key === LIGHT_BAR_KEY)!;
    expect(armBar.position[1]).toBeCloseTo(armed.position[1] + 0.4657, 6);
    expect(armBar.rotationY).toBe(armed.rotationY);
  });

  it("só no monitor 1: com dois monitores, uma barra só", () => {
    const pair = assemble(withBar([monitor("m27"), monitor("m27")]));
    const bars = pair.items.filter((item) => item.key === LIGHT_BAR_KEY);
    const first = pair.items.find((item) => item.key === "monitor-0")!;
    expect(bars).toHaveLength(1);
    expect(bars[0]!.position[0]).toBeCloseTo(first.position[0], 6);
  });

  it("link com a barra e sem monitor: nada desenhado, nenhuma luz", () => {
    const placed = assemble(withBar([]));
    expect(placed.items.some((item) => item.key === LIGHT_BAR_KEY)).toBe(false);
    expect(placed.lightBar).toBeNull();
  });
});

describe("barra de luz: webcam no topo do monitor", () => {
  const webcamOf = (scene: Scene) => assemble(scene).items.find((item) => item.key === `extra-${WEBCAM}`);
  const webcam = { slot: "extra", produto_id: WEBCAM } as const;

  it("nos ultrawide e no superwide, a webcam vai para o lado da barra (|x| ≥ 0,27)", () => {
    for (const id of ["m34", "m34f", "m49"]) {
      const scene = withBar([monitor(id), webcam]);
      const screen = itemOf(scene, "monitor-0")!;
      expect(webcamShiftBesideBar(screen), id).toBeGreaterThanOrEqual(0.27);
      const cam = webcamOf(scene)!;
      expect(cam.position[0] - screen.position[0], id).toBeGreaterThanOrEqual(0.27 - 1e-9);
      expect(cam.position[1], id).toBeCloseTo(screen.position[1] + monitorTopSupport(screen.body)[1], 6);
      expect(assemble(scene).extras.find((entry) => entry.produtoId === WEBCAM)?.blocker).toBeNull();
    }
  });

  it("no curvo, a webcam ao lado acompanha a curva: vem para a frente e gira", () => {
    const curved = withBar([monitor("m34"), webcam]);
    const flat = withBar([monitor("m34f"), webcam]);
    const screen = itemOf(curved, "monitor-0")!;
    const camCurved = webcamOf(curved)!;
    const camFlat = webcamOf(flat)!;
    expect(camCurved.position[2] - screen.position[2]).toBeGreaterThan(0.007 + 0.015);
    expect(camCurved.rotationY).toBeLessThan(screen.rotationY - 0.1);
    expect(camFlat.position[2] - itemOf(flat, "monitor-0")!.position[2]).toBeCloseTo(0.007, 6);
    expect(camFlat.rotationY).toBe(0);
  });

  it("num monitor mais estreito, a webcam fica guardada com o aviso; sem a barra, volta ao centro", () => {
    for (const scene of [withBar([monitor("m27"), webcam]), withBar([monitor("m27", "retrato"), webcam])]) {
      expect(webcamOf(scene)).toBeUndefined();
      expect(assemble(scene).extras.find((entry) => entry.produtoId === WEBCAM)).toMatchObject({
        blocker: "barra_luz",
        encaixe: null,
      });
    }
    expect(extraHiddenNotice("Webcam preta", "mesa", "barra_luz", false)).toBe(
      '"Webcam preta" continua no setup, mas não aparece na cena: a barra de luz ocupa o topo do monitor.',
    );
    const scene = sceneWith([monitor("m27"), webcam]);
    const screen = itemOf(scene, "monitor-0")!;
    expect(webcamOf(scene)?.position[0]).toBeCloseTo(screen.position[0], 6);
  });

  it("pôr a webcam com a barra num monitor estreito é recusado com o motivo", () => {
    expect(() => addExtraWhereItFits(withBar([monitor("m27")]), lookup(WEBCAM)!, lookup, MANIFEST)).toThrow(
      "A barra de luz ocupa o topo do monitor.",
    );
  });
});

describe("barra de luz: luz no tampo", () => {
  it("o spot sai da face e aponta para o tampo a tan(35°) × a altura, à frente da tela", () => {
    const { lightBar, items } = assemble(withBar([monitor("m27")]));
    const bar = items.find((item) => item.key === LIGHT_BAR_KEY)!;
    expect(lightBar).not.toBeNull();
    const { source, target } = lightBar!;
    expect(source[1]).toBeCloseTo(bar.position[1] + 0.0125, 6);
    expect(target[1]).toBe(DESK_TOP_Y);
    const reach = target[2] - source[2];
    expect(reach).toBeCloseTo((source[1] - DESK_TOP_Y) * Math.tan(LIGHT_BAR_FACE_TILT), 6);
    expect(reach).toBeGreaterThan(0.3);
    expect(reach).toBeLessThan(0.4);
  });

  it("a poça fica no tampo principal, logo acima do desk mat e abaixo da sombra de contato", () => {
    for (const desk of DESK_MODEL_IDS) {
      const placed = assemble({ ...withBar([monitor("m27")]), mesa: { modelo: desk, cor: "#f1f1f1" } });
      const top = mainTopRect(DESK_LAYOUTS[desk]);
      expect(placed.lightBar?.pool, desk).toHaveLength(1);
      for (const decal of placed.lightBar?.pool ?? []) {
        expect(decal.position[1]).toBeGreaterThan(DESK_TOP_Y + 0.003);
        expect(decal.position[1]).toBeLessThan(DESK_TOP_Y + 0.004);
        expect(decal.position[2] + decal.size[1] / 2, desk).toBeLessThanOrEqual(top.maxZ + 1e-9);
        expect(decal.position[0] - decal.size[0] / 2, desk).toBeGreaterThanOrEqual(top.minX - 1e-9);
      }
    }
  });

  it("emissive_bar é um tipo de brilho próprio", () => {
    expect(glowKindOf("emissive_bar")).toBe("bar");
  });

  it("sem barra, o estado de luz é o de sempre; com ela, a face, a poça e o spot acendem, mais à noite", () => {
    for (const mode of ["day", "night"] as const) {
      expect(sceneLightingPreset(mode, undefined, null, null, null, null)).toBe(LIGHTING_PRESETS[mode]);
    }
    const day = sceneLightingPreset("day", undefined, null, null, null, DEFAULT_LIGHT_BAR_COLOR);
    const night = sceneLightingPreset("night", undefined, null, null, null, DEFAULT_LIGHT_BAR_COLOR);
    expect(day.barLight.intensity).toBeGreaterThan(0);
    expect(night.barLight.intensity).toBeGreaterThan(day.barLight.intensity * 2);
    expect(night.barGlow.intensity).toBeGreaterThan(day.barGlow.intensity);
    expect(night.emissive.bar.intensity).toBeGreaterThan(day.emissive.bar.intensity);
    const halfway = mixPresets(day, night, 0.5);
    expect(halfway.barLight.intensity).toBeGreaterThan(day.barLight.intensity);
    expect(halfway.barLight.intensity).toBeLessThan(night.barLight.intensity);
  });

  it("os tetos seguram qualquer cor: a face, a poça e o spot não estouram o bloom", () => {
    for (const cor of ["#ffffff", "#ffff00", DEFAULT_LIGHT_BAR_COLOR, "#9050ff", "#00ffff"]) {
      for (const mode of ["day", "night"] as const) {
        const lit = sceneLightingPreset(mode, undefined, null, null, null, cor);
        expect(linearLuminance(cor) * lit.barGlow.intensity, cor).toBeLessThanOrEqual(BAR_GLOW_MAX_LUMINANCE + 1e-9);
        expect(linearLuminance(cor) * lit.barLight.intensity, cor).toBeLessThanOrEqual(BAR_LIGHT_MAX_LUMINANCE + 1e-9);
        expect(linearLuminance(cor) * lit.emissive.bar.intensity, cor).toBeLessThanOrEqual(
          BAR_TINT[mode].maxEmissiveLuminance + 1e-9,
        );
        const added = lightingLuminanceBound(lit) - lightingLuminanceBound(LIGHTING_PRESETS[mode]);
        expect(added, cor).toBeLessThanOrEqual(BAR_GLOW_MAX_LUMINANCE + BAR_LIGHT_MAX_LUMINANCE / Math.PI + 1e-9);
      }
      const night = sceneLightingPreset("night", undefined, null, null, null, cor);
      expect(lightingLuminanceBound(night), cor).toBeLessThan(LIGHTING_PRESETS.night.bloom.threshold);
    }
  });
});
