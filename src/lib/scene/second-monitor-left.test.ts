import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { itemBoxes } from "@/components/scene/markers";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { EXTRA_TYPES } from "@/lib/pieces/options";
import { axisSolid, monitorSolids, solidsCross, type Solid } from "@/test/monitor-solids";
import { micPartBoxes } from "./accessory-spots";
import { assembleScene, MONITOR_ARM_KEY, pcDeskFit, SECOND_MONITOR_TURN, type AssembledItem } from "./assembly";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import { LIGHT_BAR_KEY } from "./light-bar";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { PcPosition } from "./slots";

/**
 * As peças em volta com o segundo monitor à esquerda: cenas cheias (caixas de
 * som, microfone, extras de cima, webcam, barra de luz, prateleira com
 * painel, fitas, tapete, cadeira e o gabinete em cada lugar) em todas as
 * mesas. Com o segundo à direita, a montagem é a de antes da escolha do lado.
 */

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

type MonitorItem = Extract<SceneItem, { slot: "monitor" }>;

const monitor = (
  formato: MonitorItem["formato"],
  tamanho: number,
  orientacao: MonitorItem["orientacao"] = "paisagem",
): MonitorItem => ({ slot: "monitor", formato, tamanho, orientacao });

/** Pares de tamanhos, formatos e orientações diferentes (o principal primeiro). */
const PAIRS: readonly (readonly [MonitorItem, MonitorItem])[] = [
  [monitor("plano", 24), monitor("plano", 24)],
  [monitor("plano", 27), monitor("plano", 27)],
  [monitor("plano", 27), monitor("plano", 32)],
  [monitor("plano", 32), monitor("plano", 24)],
  [monitor("curvo", 27), monitor("curvo", 32)],
  [monitor("plano", 24), monitor("ultrawide_plano", 34)],
  [monitor("ultrawide_curvo", 34), monitor("plano", 27)],
  [monitor("plano", 27), monitor("plano", 27, "retrato")],
  [monitor("plano", 27, "retrato"), monitor("plano", 24)],
];

const extra = (tipo: string): SceneItem => ({ slot: "extra", tipo }) as SceneItem;

/** Dois conjuntos: os acessórios de lugar próprio com extras de cima, e só extras de cima. */
const EXTRA_SETS: readonly (readonly SceneItem[])[] = [
  ["caixas_de_som", "microfone", "luminaria", "webcam", "headset", "relogio", "poster", "planta"].map(extra),
  ["luminaria", "figura", "controle", "relogio", "webcam"].map(extra),
];

const PC_POSITIONS: readonly (PcPosition | undefined)[] = [undefined, "mesa_esquerda", "mesa_direita", "chao"];

function sceneOf(
  desk: DeskModelId,
  [main, second]: readonly [MonitorItem, MonitorItem],
  suporte: "braco" | undefined,
  posicao: PcPosition | undefined,
  extras: readonly SceneItem[],
): Scene {
  const stand = suporte ? { suporte } : {};
  return {
    ...createEmptyScene(),
    mesa: { modelo: desk, cor: "#f1f1f1" },
    prateleira: { painel: true },
    fitas: { mesa: true, monitor: true, prateleira: true },
    barra_luz: {},
    itens: [
      { slot: "pc", tamanho: "medio", ...(posicao ? { posicao } : {}) },
      { ...main, ...stand },
      { ...second, ...stand, lado: "esquerda" },
      { slot: "teclado", formato: "full" },
      { slot: "mouse" },
      { slot: "tapete", tamanho: "90x40" },
      { slot: "cadeira", tipo: "gamer" },
      ...extras,
    ],
  };
}

/**
 * As partes de cada peça: os monitores em painel, base e pescoço (girados com
 * eles), o microfone nas partes do braço dele, o resto na caixa dos
 * marcadores (a cadeira em duas).
 */
function solidsOf(item: AssembledItem): Solid[] {
  if (item.key === "monitor-0" || item.key === "monitor-1") return monitorSolids(item);
  const boxes = item.key.startsWith("extra-microfone") ? micPartBoxes(item) : itemBoxes(item);
  return boxes.map((box) => axisSolid(item.key, box.min, box.max));
}

/**
 * Peças que se tocam de propósito: a webcam e a barra de luz no topo do
 * principal; o braço nos monitores e na barra. O braço com o teclado, o mouse
 * e o tapete fica com `monitor-arm.test.ts`, que confere as partes dele (a
 * caixa inteira do braço cobre o ar sobre eles).
 */
function attached(a: string, b: string): boolean {
  const keys = new Set([a, b]);
  const onMain = keys.has("monitor-0") && [...keys].some((key) => key === LIGHT_BAR_KEY || key.startsWith("extra-webcam"));
  const onArm =
    keys.has(MONITOR_ARM_KEY) &&
    [...keys].some((key) => ["monitor-0", "monitor-1", LIGHT_BAR_KEY, "teclado", "mouse", "tapete"].includes(key));
  return onMain || onArm;
}

function crossings(items: readonly AssembledItem[]): string[] {
  const solids = items.map((item) => ({ key: item.key, solids: solidsOf(item) }));
  return solids.flatMap((a, index) =>
    solids
      .slice(index + 1)
      .filter((b) => !attached(a.key, b.key))
      .filter((b) => a.solids.some((solidA) => b.solids.some((solidB) => solidsCross(solidA, solidB))))
      .map((b) => `${a.key} atravessa ${b.key}`),
  );
}

describe("o segundo monitor à esquerda: as peças em volta", () => {
  it.each(DESK_MODEL_IDS)(
    "%s: nada se cruza; webcam e barra de luz no principal; o gabinete na mesa só do lado em que cabe",
    (desk) => {
      const problems: string[] = [];
      let drawnLeft = 0;
      for (const pair of PAIRS) {
        for (const suporte of [undefined, "braco"] as const) {
          for (const posicao of PC_POSITIONS) {
            for (const extras of EXTRA_SETS) {
              const scene = sceneOf(desk, pair, suporte, posicao, extras);
              const label = `${pair.map((item) => `${item.formato} ${item.tamanho}" ${item.orientacao}`).join(" + ")}, ${suporte ?? "pé"}, gabinete ${posicao ?? "automático"}, ${extras.length} extras`;
              const { items } = assembleScene(scene, MANIFEST);
              const main = items.find((item) => item.key === "monitor-0");
              const second = items.find((item) => item.key === "monitor-1");
              if (!main) throw new Error(`${label}: sem o principal`);
              problems.push(...crossings(items).map((problem) => `${label}: ${problem}`));
              if (second) {
                drawnLeft += 1;
                if (second.position[0] >= main.position[0]) problems.push(`${label}: o segundo não ficou à esquerda`);
                if (second.rotationY !== 0 && Math.abs(second.rotationY - SECOND_MONITOR_TURN) > 1e-9) {
                  problems.push(`${label}: o segundo girado para o lado errado`);
                }
              }
              // A webcam e a barra de luz ficam no principal.
              const bar = items.find((item) => item.key === LIGHT_BAR_KEY);
              if (bar && Math.abs(bar.position[0] - main.position[0]) > 1e-9) problems.push(`${label}: a barra fora do principal`);
              const webcam = items.find((item) => item.key.startsWith("extra-webcam"));
              const [mainBox] = itemBoxes(main);
              const [x = 0] = webcam?.position ?? [];
              if (webcam && mainBox && (x < mainBox.min[0] || x > mainBox.max[0])) {
                problems.push(`${label}: a webcam fora do principal`);
              }
              // O gabinete pedido na mesa fica lá só se o painel diz que cabe.
              const pc = items.find((item) => item.key === "pc");
              if (posicao === "mesa_esquerda" || posicao === "mesa_direita") {
                const fits = pcDeskFit(scene, MANIFEST)?.[posicao] === null;
                const onTop = (pc?.position[1] ?? 0) > 0;
                const onLeftHalf = (pc?.position[0] ?? 0) < main.position[0];
                if (fits && !(onTop && onLeftHalf === (posicao === "mesa_esquerda"))) {
                  problems.push(`${label}: o gabinete cabia em ${posicao} e não ficou lá`);
                }
                if (!fits && onTop && onLeftHalf === (posicao === "mesa_esquerda")) {
                  problems.push(`${label}: o gabinete ficou em ${posicao} sem caber`);
                }
              }
            }
          }
        }
      }
      expect(problems.slice(0, 10)).toEqual([]);
      expect(drawnLeft).toBeGreaterThan(0);
    },
  );
});

describe("o 1º extra da mesa com o segundo monitor à esquerda", () => {
  // À direita, o lugar da frente fica perto do mouse (o mouse fica à direita do teclado, como sempre).
  it.each(DESK_MODEL_IDS)("%s: cada tipo de extra, como o 1º da mesa, não cruza o teclado nem o mouse", (desk) => {
    const problems: string[] = [];
    let front = 0;
    // O microfone tem lugar próprio (a borda da mesa), conferido nas partes do braço dele acima.
    for (const tipo of EXTRA_TYPES.filter((type) => type !== "microfone")) {
      for (const pair of PAIRS) {
        for (const suporte of [undefined, "braco"] as const) {
          const stand = suporte ? { suporte } : {};
          const scene: Scene = {
            ...createEmptyScene(),
            mesa: { modelo: desk, cor: "#f1f1f1" },
            itens: [
              { ...pair[0], ...stand },
              { ...pair[1], ...stand, lado: "esquerda" },
              { slot: "teclado", formato: "full" },
              { slot: "mouse" },
              extra(tipo),
            ],
          };
          const { items } = assembleScene(scene, MANIFEST);
          const lead = items.find((item) => item.slot === "extra");
          if (!lead) continue;
          if (lead.position[2] > 0) front += 1;
          const peripherals = items.filter((item) => item.slot === "teclado" || item.slot === "mouse");
          const crossed = crossings([lead, ...peripherals]).filter((problem) => problem.startsWith(lead.key));
          const label = `${tipo}, ${pair.map((item) => `${item.formato} ${item.tamanho}" ${item.orientacao}`).join(" + ")}, ${suporte ?? "pé"}`;
          problems.push(...crossed.map((problem) => `${label}: ${problem}`));
        }
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
    if (desk !== "desk_160") expect(front).toBeGreaterThan(0);
  });
});
