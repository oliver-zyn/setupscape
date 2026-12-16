import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { sameBodyInPlace } from "@/components/scene/items/item-motion";
import { groupPieceNames } from "@/components/scene/markers";
import { buildPartsList } from "@/lib/parts/parts-list";
import { MONITOR_FORMAT_MODELS, type MonitorFormat } from "@/lib/pieces/options";
import { monitorPiece } from "@/lib/pieces/resolve";
import { cardParts } from "@/lib/share-card/card-parts";
import { DESK_ANCHORS, ROOM } from "./anchors";
import { assembleScene, monitorsFit, shownMonitors, sizeOf, type AssembledItem } from "./assembly";
import { MONITOR_GAP, monitorStandWidth } from "./assembly-monitors";
import { MONITOR_PANEL } from "./assembly-body";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import {
  addSecondMonitor,
  setDeskModel,
  setMonitorFormat,
  setMonitorOrientation,
  setMonitorSize,
} from "./edit";
import { portraitBlock } from "./monitors";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation } from "./slots";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** Cada formato em cada tamanho que o editor oferece. */
const MONITORS = {
  m24: { formato: "plano", tamanho: 24 },
  m27: { formato: "plano", tamanho: 27 },
  m32: { formato: "plano", tamanho: 32 },
  m24c: { formato: "curvo", tamanho: 24 },
  m27c: { formato: "curvo", tamanho: 27 },
  m32c: { formato: "curvo", tamanho: 32 },
  m29f: { formato: "ultrawide_plano", tamanho: 29 },
  m34f: { formato: "ultrawide_plano", tamanho: 34 },
  m34c: { formato: "ultrawide_curvo", tamanho: 34 },
  m38c: { formato: "ultrawide_curvo", tamanho: 38 },
  m49s: { formato: "superwide_curvo", tamanho: 49 },
} as const satisfies Readonly<Record<string, { formato: MonitorFormat; tamanho: number }>>;
type MonitorName = keyof typeof MONITORS;
const MONITOR_NAMES = Object.keys(MONITORS) as MonitorName[];

const monitor = (name: MonitorName, orientacao: MonitorOrientation = "paisagem"): SceneItem => ({
  slot: "monitor",
  ...MONITORS[name],
  orientacao,
});

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function monitorsOf(scene: Scene, manifest: ModelManifest | null = MANIFEST): AssembledItem[] {
  return assembleScene(scene, manifest).items.filter((item) => item.slot === "monitor");
}

function edges(item: AssembledItem): { left: number; right: number } {
  const [width] = sizeOf(item.body);
  return { left: item.position[0] - width / 2, right: item.position[0] + width / 2 };
}

/** Meia largura do pé do monitor: a do modelo do formato, vezes a escala x. */
function standHalf(name: MonitorName): number {
  const piece = monitorPiece(MONITORS[name]);
  return (monitorStandWidth(MONITOR_FORMAT_MODELS[MONITORS[name].formato]) * (piece.params.escala?.x ?? 1)) / 2;
}

/** Só o plano vai para retrato: os outros pedem paisagem. */
const portraitOrNot = (name: MonitorName): MonitorOrientation =>
  MONITORS[name].formato === "plano" ? "retrato" : "paisagem";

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

  it("pelo formato: só o plano vai para retrato; ultrawide, superwide e curvo não", () => {
    expect(portraitBlock("plano")).toBeNull();
    expect(portraitBlock("ultrawide_plano")).toBe("ultrawide");
    expect(portraitBlock("ultrawide_curvo")).toBe("ultrawide");
    expect(portraitBlock("superwide_curvo")).toBe("ultrawide");
    expect(portraitBlock("curvo")).toBe("curvo");
  });

  it("o schema recusa o retrato fora do plano; uma cena que chega assim mesmo desenha em paisagem", () => {
    const saved = parseScene(JSON.parse(JSON.stringify(sceneOn("desk_120", monitor("m27c", "retrato")))));
    expect(saved).toEqual({ ok: false, error: "itens[0].orientacao: só o monitor plano fica em retrato" });
    for (const manifest of [null, MANIFEST]) {
      const scene = sceneOn("desk_120", monitor("m34f", "retrato"));
      const [drawn] = monitorsOf(scene, manifest);
      expect(drawn?.body.kind === "model" && drawn.body.portrait).toBe(false);
      expect(shownMonitors(scene)[0]?.portrait).toBe(false);
    }
  });

  it("virar retrato é troca para a animação", () => {
    const landscape = sceneOn("desk_120", monitor("m27"), monitor("m24"));
    const portrait = setMonitorOrientation(landscape, 1, "retrato");
    const before = monitorsOf(landscape)[1];
    const after = monitorsOf(portrait)[1];
    if (!before || !after) throw new Error("sem o segundo monitor");
    expect(sameBodyInPlace(before, after)).toBe(false);
  });
});

describe("dois monitores lado a lado", () => {
  it("um 27\" em paisagem e um 24\" em retrato: o segundo à direita, com a folga, e o marcador no centro do conjunto", () => {
    const scene = sceneOn("desk_140", monitor("m27"), monitor("m24", "retrato"));
    const assembled = assembleScene(scene, MANIFEST);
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
    expect(monitorsFit(scene, MANIFEST)).toBe(true);
    const drawn = monitorsOf(scene);
    expect(drawn).toHaveLength(2);
    const [first, second] = drawn.map(edges);
    expect(((first?.left ?? 0) + (second?.right ?? 0)) / 2).toBeCloseTo(DESK_ANCHORS[desk].monitor.position[0], 9);
  });

  it.each(DESK_MODEL_IDS)("%s: dois 49\" não cabem; só o principal aparece, com o pé no tampo e a tela fora da parede", (desk) => {
    const scene = sceneOn(desk, monitor("m49s"), monitor("m49s"));
    expect(monitorsFit(scene, MANIFEST)).toBe(false);
    const drawn = monitorsOf(scene);
    expect(drawn.map((item) => item.key)).toEqual(["monitor-0"]);
    const [only] = drawn;
    if (!only) throw new Error("sem monitor");
    const { top } = DESK_ANCHORS[desk];
    expect(only.position[0] - standHalf("m49s")).toBeGreaterThanOrEqual(top.minX - 1e-9);
    expect(only.position[0] + standHalf("m49s")).toBeLessThanOrEqual(top.maxX + 1e-9);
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
    expect(monitorsFit(scene, MANIFEST)).toBe(false);
    expect(monitorsFit(scene, null)).toBe(false);
    expect(monitorsOf(scene).map((item) => item.key)).toEqual(["monitor-0"]);
  });

  it.each(DESK_MODEL_IDS)("%s: todo par que cabe tem os pés no tampo e as telas entre as paredes", (desk) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const orientacao of ["paisagem", portraitOrNot(b)] as const) {
          const scene = sceneOn(desk, monitor(a), monitor(b, orientacao));
          const drawn = monitorsOf(scene);
          expect(drawn).toHaveLength(monitorsFit(scene, MANIFEST) ? 2 : 1);
          const { top } = DESK_ANCHORS[desk];
          for (const item of drawn) {
            const half = standHalf(item.key === "monitor-0" ? a : b);
            expect(item.position[0] - half).toBeGreaterThanOrEqual(top.minX - 1e-9);
            expect(item.position[0] + half).toBeLessThanOrEqual(top.maxX + 1e-9);
            expect(edges(item).left).toBeGreaterThanOrEqual(ROOM.leftWallX - 1e-9);
          }
        }
      }
    }
  });

  it.each(DESK_MODEL_IDS)("%s: sem o manifesto (servidor), as caixas decidem e põem igual ao modelo", (desk) => {
    for (const a of MONITOR_NAMES) {
      for (const b of MONITOR_NAMES) {
        for (const orientacao of ["paisagem", portraitOrNot(a)] as const) {
          const scene = sceneOn(desk, monitor(a, orientacao), monitor(b));
          expect(monitorsFit(scene, null)).toBe(monitorsFit(scene, MANIFEST));
          const xs = (manifest: ModelManifest | null) => monitorsOf(scene, manifest).map((item) => item.position);
          expect(xs(null)).toEqual(xs(MANIFEST));
        }
      }
    }
  });

  it('o painel confere a edição antes: dois ultrawides de 38" não cabem na desk_120; com o segundo plano em retrato, cabem', () => {
    const one = sceneOn("desk_120", monitor("m38c"));
    const pair = addSecondMonitor(one);
    expect(monitorsFit(pair, MANIFEST)).toBe(false);
    const mixed = setMonitorOrientation(setMonitorSize(setMonitorFormat(pair, 1, "plano"), 1, 32), 1, "retrato");
    expect(monitorsFit(mixed, MANIFEST)).toBe(true);
    expect(monitorsFit(setMonitorOrientation(mixed, 1, "paisagem"), MANIFEST)).toBe(true);
    expect(monitorsFit(setDeskModel(pair, "desk_140"), MANIFEST)).toBe(true);
  });
});

/** As linhas de monitor da lista de peças: nome com a nota e quantidade. */
function monitorListLines(scene: Scene): (readonly [string, number])[] {
  const lines = buildPartsList(scene).find((group) => group.id === "monitor")?.lines ?? [];
  return lines.map((line) => [line.name, line.quantity] as const);
}

const UW38 = 'Monitor ultrawide curvo de 38" preto';

describe("o par que não cabe na mesa", () => {
  it('troca de mesa: dois ultrawides de 38" cabem na desk_140; na desk_120 o segundo sai da cena, da lista do 2×, do card e do marcador', () => {
    const wide = sceneOn("desk_140", monitor("m38c"), monitor("m38c"));
    expect(monitorsOf(wide)).toHaveLength(2);
    expect(shownMonitors(wide).map((entry) => entry.shown)).toEqual([true, true]);
    expect(monitorListLines(wide)).toEqual([[UW38, 2]]);

    const narrow = setDeskModel(wide, "desk_120");
    expect(narrow.itens.filter((item) => item.slot === "monitor")).toHaveLength(2);
    expect(monitorsOf(narrow).map((item) => item.key)).toEqual(["monitor-0"]);
    expect(shownMonitors(narrow).map((entry) => entry.shown)).toEqual([true, false]);
    expect(monitorListLines(narrow)).toEqual([
      [UW38, 1],
      [`${UW38} (não coube na mesa)`, 1],
    ]);
    expect(cardParts(narrow).map((part) => part.name)).toEqual([UW38]);
    expect(groupPieceNames("monitor", narrow)).toEqual([UW38]);
  });

  it('dois superwides de 49": a cena desenha um, e lista, card e marcador contam um', () => {
    const scene = sceneOn("desk_160", monitor("m49s"), monitor("m49s"));
    const name = 'Monitor superwide curvo de 49" preto';
    expect(monitorsOf(scene)).toHaveLength(1);
    expect(shownMonitors(scene).map((entry) => entry.shown)).toEqual([true, false]);
    expect(monitorListLines(scene)).toEqual([
      [name, 1],
      [`${name} (não coube na mesa)`, 1],
    ]);
    expect(cardParts(scene).map((part) => part.name)).toEqual([name]);
    expect(groupPieceNames("monitor", scene)).toEqual([name]);
  });
});

const M27 = 'Monitor plano de 27" preto';
const M24 = 'Monitor plano de 24" preto';

describe("lista de peças e card", () => {
  it("dois iguais viram 2×; diferentes ficam um por linha, com o retrato marcado", () => {
    const same = sceneOn("desk_120", monitor("m27"), monitor("m27"));
    expect(monitorListLines(same)).toEqual([[M27, 2]]);
    expect(cardParts(same).map((part) => part.name)).toEqual([`2× ${M27}`]);
    const mixed = sceneOn("desk_120", monitor("m27"), monitor("m24", "retrato"));
    expect(monitorListLines(mixed)).toEqual([
      [M27, 1],
      [`${M24} (retrato)`, 1],
    ]);
    expect(cardParts(mixed).map((part) => part.name)).toEqual([M27, M24]);
  });

  it("o mesmo monitor em paisagem e em retrato: duas linhas na lista, 2× no card e no marcador", () => {
    const scene = sceneOn("desk_120", monitor("m24"), monitor("m24", "retrato"));
    expect(monitorListLines(scene)).toEqual([
      [M24, 1],
      [`${M24} (retrato)`, 1],
    ]);
    expect(cardParts(scene).map((part) => part.name)).toEqual([`2× ${M24}`]);
    expect(groupPieceNames("monitor", scene)).toEqual([`2× ${M24}`]);
  });

  it("outra cor é outro monitor: uma linha para cada", () => {
    const scene = sceneOn("desk_120", monitor("m27"), { ...monitor("m27"), cor: "#f1f1f1" } as SceneItem);
    expect(monitorListLines(scene)).toEqual([
      [M27, 1],
      ['Monitor plano de 27" branco', 1],
    ]);
  });

  it("ultrawide pedindo retrato (cena que não passou pelo schema) aparece em paisagem também na lista", () => {
    const scene = sceneOn("desk_120", monitor("m34f", "retrato"));
    expect(monitorListLines(scene)).toEqual([['Monitor ultrawide plano de 34" preto', 1]]);
  });
});

describe("papel de parede nas telas (T88)", () => {
  const dressed = (name: MonitorName, orientacao: MonitorOrientation, papel_de_parede: "floresta" | "galaxia", suporte?: "braco"): SceneItem => ({
    slot: "monitor",
    ...MONITORS[name],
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
    const armedScene = sceneOn("desk_l", dressed("m27", "retrato", "floresta", "braco"));
    const [armed] = monitorsOf(armedScene);
    expect(armed?.body.kind === "model" && armed.body.parts.part_stand).toBe(false);
    expect(armed?.body).toMatchObject({ portrait: true, wallpaper: { theme: "floresta" } });

    const [superwide] = monitorsOf(sceneOn("desk_l", dressed("m49s", "paisagem", "galaxia")));
    expect(superwide?.body.kind === "model" && superwide.body.wallpaper?.aspect).toBeCloseTo(32 / 9);

    const [box] = monitorsOf(sceneOn("desk_l", dressed("m27", "paisagem", "floresta")), null);
    expect(box?.body.kind).toBe("box");
    expect(Object.hasOwn(box!.body, "wallpaper")).toBe(false);
  });
});
