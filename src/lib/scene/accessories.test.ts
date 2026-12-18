import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACCESSORY_BOXES, ACCESSORY_MODEL_IDS, centerAndSize } from "@/lib/models/accessory-models";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { MONITOR_MODEL_IDS } from "@/lib/models/monitor-models";
import { extraBlockedReason, extraHiddenNotice } from "@/lib/panel/extras";
import { buildPartsList } from "@/lib/parts/parts-list";
import { describeExtra } from "@/lib/pieces/describe";
import { EXTRA_TYPE_INFO, EXTRA_TYPES } from "@/lib/pieces/options";
import { cardParts } from "@/lib/share-card/card-parts";
import { hangingPlantSpot, MIC_ARM_TURN, monitorTopSupport, SPEAKER_GAP } from "./accessory-spots";
import { ROOM } from "./anchors";
import { assembleScene, pcDeskFit, wallShelfFit, type AssembledItem } from "./assembly";
import { resolveBody } from "./assembly-body";
import { DESK_LAYOUTS, DESK_MODEL_IDS, mainTopRect, type DeskModelId } from "./desks";
import { extraItems, type ExtraChoice } from "./edit";
import { addExtraWhereItFits, hasPlaceChoice } from "./extra-fit";
import { itemBox, type SubjectBox } from "./framing-subject";
import {
  ACCENT_GLB_COLOR,
  ACCENT_MAX_LUMINANCE,
  glowKindOf,
  LIGHTING_PRESETS,
  linearLuminance,
  mixPresets,
} from "./lighting";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation, MonitorStand } from "./slots";

const ROOT = process.cwd();

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** Os extras dos casos: o tipo, a variante e a cor (sem ela, a da variante). */
type ExtraSpec = ExtraChoice & { cor?: string };

const SPEAKERS: ExtraSpec = { tipo: "caixas_de_som" };
const BLACK_SPEAKERS: ExtraSpec = { tipo: "caixas_de_som", cor: "#1e1f24" };
const MIC: ExtraSpec = { tipo: "microfone" };
const WHITE_MIC: ExtraSpec = { tipo: "microfone", cor: "#f1f1f1" };
const WEBCAM: ExtraSpec = { tipo: "webcam" };
const WHITE_WEBCAM: ExtraSpec = { tipo: "webcam", cor: "#f1f1f1" };
const STAND: ExtraSpec = { tipo: "suporte_de_headset" };
const HEADSET: ExtraSpec = { tipo: "headset" };
const HANGING: ExtraSpec = { tipo: "planta", variante: "pendente" };
const CACTUS: ExtraSpec = { tipo: "planta", variante: "cacto" };
const LAMP: ExtraSpec = { tipo: "luminaria" };
const MUSHROOM_LAMP: ExtraSpec = { tipo: "luminaria", variante: "cogumelo", cor: "#ec8fb0" };
const CLOCK: ExtraSpec = { tipo: "relogio" };
const FIGURE: ExtraSpec = { tipo: "figura" };
const LILAC_FIGURE: ExtraSpec = { tipo: "figura", cor: "#b8a1e3" };
const GAMEPAD: ExtraSpec = { tipo: "controle" };
const POSTER: ExtraSpec = { tipo: "poster" };
const WHITE_POSTER: ExtraSpec = { tipo: "poster", cor: "#f1f1f1" };

const monitor = (
  formato: "plano" | "ultrawide_curvo",
  orientacao: MonitorOrientation = "paisagem",
  suporte?: MonitorStand,
): SceneItem => ({
  slot: "monitor",
  formato,
  tamanho: formato === "plano" ? 27 : 34,
  orientacao,
  ...(suporte ? { suporte } : {}),
});
const M27 = "plano" as const;
const M34 = "ultrawide_curvo" as const;
const extra = (spec: ExtraSpec, superficie?: "mesa" | "prateleira"): SceneItem => ({
  slot: "extra",
  ...spec,
  ...(superficie ? { superficie } : {}),
});
/** O segundo monitor à esquerda do principal. */
const onLeft = (item: SceneItem): SceneItem => ({ ...item, lado: "esquerda" }) as SceneItem;
const pcOnDesk: SceneItem = { slot: "pc", tamanho: "medio", posicao: "mesa_direita" };
const pcOnFloor: SceneItem = { slot: "pc", tamanho: "medio", posicao: "chao" };

function sceneWith(itens: SceneItem[], desk: DeskModelId = "desk_120", extra: Partial<Scene> = {}): Scene {
  const empty = createEmptyScene();
  return { ...empty, ...extra, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function assemble(scene: Scene) {
  return assembleScene(scene, MANIFEST);
}

/** A posição na lista de extras do `nth` extra (1, 2…) do tipo do `spec`. */
function extraIndex(scene: Scene, spec: ExtraSpec, nth = 1): number {
  const indexes = extraItems(scene).flatMap((item, index) => (item.tipo === spec.tipo ? [index] : []));
  return indexes[nth - 1] ?? -1;
}

/** A chave na montagem do `nth` extra do tipo. */
const keyOf = (spec: ExtraSpec, nth = 1) => `extra-${spec.tipo.replaceAll("_", "-")}-${nth}`;

const outcomeOf = (scene: Scene, spec: ExtraSpec, nth = 1) =>
  assemble(scene).extras.find((entry) => entry.index === extraIndex(scene, spec, nth));
const itemsOf = (scene: Scene, key: string) => assemble(scene).items.filter((item) => item.key.startsWith(key));

function crosses(a: SubjectBox, b: SubjectBox): boolean {
  return [0, 1, 2].every((axis) => a.min[axis]! < b.max[axis]! - 1e-6 && a.max[axis]! > b.min[axis]! + 1e-6);
}

function monitorSpan(items: readonly AssembledItem[]) {
  const boxes = items.filter((item) => item.slot === "monitor").map(itemBox);
  return { left: Math.min(...boxes.map((box) => box.min[0])), right: Math.max(...boxes.map((box) => box.max[0])) };
}

describe("acessórios: modelos e opções", () => {
  it("as caixas do STYLE_KIT batem com as medidas do manifesto", () => {
    for (const id of ACCESSORY_MODEL_IDS) {
      const model = MANIFEST.models.find((entry) => entry.id === id);
      expect(model, id).toBeDefined();
      const { size } = centerAndSize(ACCESSORY_BOXES[id]);
      expect(Math.abs(size[0] - (model?.dimensions_m.x ?? 0)), id).toBeLessThan(0.002);
      expect(Math.abs(size[1] - (model?.dimensions_m.y ?? 0)), id).toBeLessThan(0.002);
      expect(Math.abs(size[2] - (model?.dimensions_m.z ?? 0)), id).toBeLessThan(0.002);
    }
  });

  it("cada acessório é o modelo de uma variante de extra, com a cor no formato da paleta", () => {
    const variants = EXTRA_TYPES.flatMap((tipo) => EXTRA_TYPE_INFO[tipo].variants);
    for (const id of ACCESSORY_MODEL_IDS) {
      const using = variants.filter((variant) => variant.modelId === id);
      expect(using.length, id).toBeGreaterThanOrEqual(1);
      for (const variant of using) expect(variant.cor).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("acessórios: caixas de som (par)", () => {
  it.each(DESK_MODEL_IDS)("%s: uma de cada lado dos monitores (o segundo à direita ou à esquerda), a 2 cm, dentro do tampo", (desk) => {
    const portrait24: SceneItem = { ...monitor(M27, "retrato"), tamanho: 24 } as SceneItem;
    const pairs = [
      [monitor(M27), monitor(M27)],
      [monitor(M27), portrait24],
      [monitor(M27), onLeft(portrait24)],
    ];
    for (const monitors of [[monitor(M27)], ...pairs, [monitor(M27, "retrato")]]) {
      const scene = sceneWith([...monitors, extra(SPEAKERS)], desk);
      const outcome = outcomeOf(scene, SPEAKERS);
      if (monitors.length === 2 && outcome?.blocker === "lados") continue; // dois monitores tomam o tampo
      expect(outcome, `${desk} ${monitors.length}`).toMatchObject({ encaixe: "mesa_par", blocker: null });
      const assembled = assemble(scene);
      const [left, right] = itemsOf(scene, keyOf(SPEAKERS));
      expect(left && right).toBeTruthy();
      if (!left || !right) continue;
      expect(right.mirrorX).toBe(true);
      const span = monitorSpan(assembled.items);
      expect(itemBox(left).max[0]).toBeCloseTo(span.left - SPEAKER_GAP, 6);
      expect(itemBox(right).min[0]).toBeCloseTo(span.right + SPEAKER_GAP, 6);
      const top = mainTopRect(DESK_LAYOUTS[desk]);
      for (const box of [itemBox(left), itemBox(right)]) {
        expect(box.min[0]).toBeGreaterThanOrEqual(top.minX - 1e-9);
        expect(box.max[0]).toBeLessThanOrEqual(top.maxX + 1e-9);
      }
    }
  });

  it.each(["desk_160", "desk_l"] as const)("%s: com o segundo à esquerda, o par fica em volta do conjunto, no tampo", (desk) => {
    const portrait24: SceneItem = { ...monitor(M27, "retrato"), tamanho: 24 } as SceneItem;
    for (const suporte of [undefined, "braco"] as const) {
      const pair = [monitor(M27, "paisagem", suporte), onLeft({ ...portrait24, ...(suporte ? { suporte } : {}) } as SceneItem)];
      const scene = sceneWith([...pair, pcOnFloor, extra(SPEAKERS)], desk);
      expect(outcomeOf(scene, SPEAKERS), `${desk} ${suporte ?? "pe"}`).toMatchObject({ encaixe: "mesa_par", blocker: null });
      const assembled = assemble(scene);
      const second = assembled.items.find((item) => item.key === "monitor-1");
      const main = assembled.items.find((item) => item.key === "monitor-0");
      expect((second?.position[0] ?? 0) < (main?.position[0] ?? 0)).toBe(true);
      const [left, right] = itemsOf(scene, keyOf(SPEAKERS));
      const span = monitorSpan(assembled.items);
      expect(itemBox(left!).max[0]).toBeCloseTo(span.left - SPEAKER_GAP, 6);
      expect(itemBox(right!).min[0]).toBeCloseTo(span.right + SPEAKER_GAP, 6);
      const top = mainTopRect(DESK_LAYOUTS[desk]);
      expect(itemBox(left!).min[0]).toBeGreaterThanOrEqual(top.minX - 1e-9);
      expect(itemBox(right!).max[0]).toBeLessThanOrEqual(top.maxX + 1e-9);
    }
  });

  it("no braço, ficam a 2 cm do conjunto de monitores e braço", () => {
    const scene = sceneWith([monitor(M27, "paisagem", "braco"), extra(SPEAKERS)]);
    const assembled = assemble(scene);
    expect(outcomeOf(scene, SPEAKERS)?.blocker).toBeNull();
    const [left, right] = itemsOf(scene, keyOf(SPEAKERS));
    const span = monitorSpan(assembled.items);
    expect(itemBox(left!).max[0]).toBeCloseTo(span.left - SPEAKER_GAP, 6);
    expect(itemBox(right!).min[0]).toBeCloseTo(span.right + SPEAKER_GAP, 6);
  });

  it("com o gabinete na mesa do lado dos monitores, o par é recusado com o motivo; no chão, cabe", () => {
    const blocked = sceneWith([monitor(M27), pcOnDesk, extra(SPEAKERS)]);
    expect(outcomeOf(blocked, SPEAKERS)).toMatchObject({ encaixe: null, blocker: "lados" });
    expect(itemsOf(blocked, keyOf(SPEAKERS))).toHaveLength(0);
    expect(extraBlockedReason("mesa", "lados")).toBe("Sem espaço dos dois lados dos monitores.");
    expect(() => addExtraWhereItFits(sceneWith([monitor(M27), pcOnDesk]), SPEAKERS, MANIFEST)).toThrow(
      "Sem espaço dos dois lados dos monitores.",
    );
    expect(outcomeOf(sceneWith([monitor(M27), pcOnFloor, extra(SPEAKERS)]), SPEAKERS)?.blocker).toBeNull();
  });

  it.each(DESK_MODEL_IDS)("%s: gabinete na mesa (esquerda ou direita), 1º extra e par: uma decisão só", (desk) => {
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    for (const posicao of ["mesa_esquerda", "mesa_direita"] as const) {
      for (const tamanho of ["medio", "mini"] as const) {
        for (const monitors of [[monitor(M27)], [monitor(M34)], [monitor(M27, "paisagem", "braco")]]) {
          for (const lead of [LAMP, CLOCK]) {
            const label = `${desk} ${posicao} ${tamanho} ${monitors.length} ${lead.tipo}`;
            const base = [...monitors, { slot: "pc", tamanho, posicao } as SceneItem, extra(lead)];
            const withPair = sceneWith([...base, extra(SPEAKERS)], desk);
            const assembled = assemble(withPair);
            const leadOf = (items: readonly AssembledItem[]) => items.find((item) => item.key === keyOf(lead));
            const pairShown = outcomeOf(withPair, SPEAKERS)?.blocker === null;
            // O 1º extra só sai do lugar de sempre quando o par aparece.
            if (!pairShown) {
              expect(leadOf(assembled.items)?.position, label).toEqual(leadOf(assemble(sceneWith(base, desk)).items)?.position);
            }
            // O gabinete fica onde o painel diz que cabe (a mesma conta), sem cruzar o par nem o 1º extra.
            const pc = assembled.items.find((item) => item.key === "pc");
            if (pcDeskFit(withPair, MANIFEST)?.[posicao] === null) {
              expect(pc?.position[1], label).toBeGreaterThan(0);
              expect((pc?.position[0] ?? 0) < (top.minX + top.maxX) / 2, label).toBe(posicao === "mesa_esquerda");
            }
            const desked = assembled.items.filter((item) => item.key === "pc" || item.key.startsWith("extra-"));
            for (const [index, a] of desked.entries()) {
              for (const b of desked.slice(index + 1)) {
                expect(crosses(itemBox(a), itemBox(b)), `${label}: ${a.key} x ${b.key}`).toBe(false);
              }
            }
          }
        }
      }
    }
  });

  it("máximo um par; os outros extras de cima se arrumam para fora delas", () => {
    const scene = sceneWith([
      monitor(M27),
      pcOnFloor,
      extra(CLOCK),
      extra(SPEAKERS),
      extra(BLACK_SPEAKERS),
      extra(FIGURE),
      extra(GAMEPAD),
    ]);
    expect(outcomeOf(scene, BLACK_SPEAKERS, 2)?.blocker).toBe("repetido");
    const assembled = assemble(scene);
    const extras = assembled.items.filter((item) => item.slot === "extra");
    const boxes = extras.map((item) => ({ key: item.key, box: itemBox(item) }));
    for (const [index, a] of boxes.entries()) {
      for (const b of boxes.slice(index + 1)) {
        expect(crosses(a.box, b.box), `${a.key} x ${b.key}`).toBe(false);
      }
    }
    const second = extraIndex(scene, BLACK_SPEAKERS, 2);
    expect(assembled.extras.every((entry) => entry.index === second || entry.blocker === null)).toBe(true);
  });
});

describe("acessórios: microfone com braço", () => {
  it.each(DESK_MODEL_IDS)("%s: grampo na borda de trás, ao lado dos monitores (o segundo de qualquer lado), girado para o centro", (desk) => {
    const pairs = [
      [monitor(M27), monitor(M27)],
      [monitor(M27), onLeft(monitor(M27))],
      [monitor(M27, "paisagem", "braco"), onLeft(monitor(M27, "paisagem", "braco"))],
    ];
    for (const monitors of [[monitor(M27)], ...pairs, [monitor(M27, "paisagem", "braco")]]) {
      const scene = sceneWith([...monitors, pcOnFloor, extra(MIC)], desk);
      const outcome = outcomeOf(scene, MIC);
      if (monitors.length === 2 && outcome?.blocker === "borda") continue; // dois monitores tomam a borda
      expect(outcome?.blocker, `${desk} ${monitors.length}`).toBeNull();
      const assembled = assemble(scene);
      const [mic] = itemsOf(scene, keyOf(MIC));
      const top = mainTopRect(DESK_LAYOUTS[desk]);
      expect(mic?.position[2]).toBeCloseTo(top.minZ, 6);
      expect(Math.abs(mic?.rotationY ?? 0)).toBeCloseTo(MIC_ARM_TURN, 6);
      // Nunca atrás do monitor: o braço não cruza nenhum monitor.
      const micBox = itemBox(mic!);
      const span = monitorSpan(assembled.items);
      const outside = micBox.max[0] <= span.left + 1e-6 || micBox.min[0] >= span.right - 1e-6;
      expect(outside, `${desk} ${monitors.length}`).toBe(true);
      // O tapete não levanta o grampo.
      expect(mic?.position[1]).toBeCloseTo(DESK_LAYOUTS[desk].origin[1] + 0.75, 6);
    }
  });

  it("padrão à esquerda; com a esquerda ocupada (uma luminária alta no lugar de sempre), à direita", () => {
    const left = itemsOf(sceneWith([monitor(M27), pcOnFloor, extra(MIC)]), keyOf(MIC))[0];
    expect(left?.rotationY).toBeGreaterThan(0);
    const scene = sceneWith([monitor(M27), pcOnFloor, extra(LAMP), extra(MIC)]);
    const right = itemsOf(scene, keyOf(MIC))[0];
    expect(outcomeOf(scene, MIC)).toMatchObject({ encaixe: "borda_direita", blocker: null });
    expect(right?.rotationY).toBeLessThan(0);
  });

  it.each(["desk_140", "desk_160", "desk_l"] as const)(
    "%s: com o segundo à esquerda, a borda da esquerda fica com ele e o grampo vai para a direita, girado para o centro",
    (desk) => {
      for (const suporte of [undefined, "braco"] as const) {
        const pair = [monitor(M27, "paisagem", suporte), onLeft(monitor(M27, "paisagem", suporte))];
        const scene = sceneWith([...pair, pcOnFloor, extra(MIC)], desk);
        expect(outcomeOf(scene, MIC), `${desk} ${suporte ?? "pe"}`).toMatchObject({ encaixe: "borda_direita", blocker: null });
        const [mic] = itemsOf(scene, keyOf(MIC));
        expect(mic?.rotationY).toBeCloseTo(-MIC_ARM_TURN, 6);
        const right = sceneWith([monitor(M27, "paisagem", suporte), monitor(M27, "paisagem", suporte), pcOnFloor, extra(MIC)], desk);
        expect(outcomeOf(right, MIC)?.encaixe).toBe("borda_esquerda");
      }
    },
  );

  it("sem lugar dos dois lados, recusa; máximo um", () => {
    const full = sceneWith([monitor(M34), pcOnDesk, extra(LAMP), extra(MIC), extra(WHITE_MIC)]);
    expect(outcomeOf(full, MIC)?.blocker).toBe("borda");
    const two = sceneWith([monitor(M27), pcOnFloor, extra(MIC), extra(WHITE_MIC)]);
    expect(outcomeOf(two, WHITE_MIC, 2)?.blocker).toBe("repetido");
  });

  it("o aviso do que só vai na mesa (microfone, par de caixas) não manda escolher outro lugar", () => {
    const notice = (spec: ExtraSpec, blocker: "borda" | "repetido" | "lados") =>
      extraHiddenNotice(describeExtra(spec).name, "mesa", blocker, hasPlaceChoice(spec));
    expect(notice(MIC, "borda")).toBe(
      `"${describeExtra(MIC).name}" continua no setup, mas não aparece na cena: sem espaço na borda de trás da mesa, ao lado dos monitores.`,
    );
    expect(notice(WHITE_MIC, "repetido")).not.toContain("Onde fica");
    expect(notice(BLACK_SPEAKERS, "repetido")).not.toContain("Onde fica");
    expect(notice(SPEAKERS, "lados")).not.toContain("Onde fica");
    // Quem tem outra superfície (o cacto: mesa ou prateleira) continua com a dica.
    expect(extraHiddenNotice(describeExtra(CACTUS).name, "mesa", "sem_espaco", hasPlaceChoice(CACTUS))).toContain(
      'Escolha outro lugar em "Onde fica" ou tire outra decoração.',
    );
  });
});

describe("acessórios: webcam no monitor 1", () => {
  it("no ponto de apoio do topo do monitor, em paisagem, retrato e no braço", () => {
    for (const [monitorItem, y] of [
      [monitor(M27), 0.75 + 0.4657],
      [monitor(M34), 0.75 + 0.463],
    ] as const) {
      const [cam] = itemsOf(sceneWith([monitorItem, extra(WEBCAM)]), keyOf(WEBCAM));
      expect(cam?.position[1]).toBeCloseTo(y, 4);
      expect(cam?.position[0]).toBeCloseTo(0, 6);
    }
    const portrait = assemble(sceneWith([monitor(M27, "retrato"), extra(WEBCAM)]));
    const screen = portrait.items.find((item) => item.key === "monitor-0");
    const cam = portrait.items.find((item) => item.key === keyOf(WEBCAM));
    expect(cam?.position[1]).toBeCloseTo((screen?.position[1] ?? 0) + itemBox(screen!).max[1] - (screen?.position[1] ?? 0), 4);
    const armed = assemble(sceneWith([monitor(M27, "paisagem", "braco"), extra(WEBCAM)]));
    const armedScreen = armed.items.find((item) => item.key === "monitor-0");
    const armedCam = armed.items.find((item) => item.key === keyOf(WEBCAM));
    expect(armedCam?.position[1]).toBeCloseTo((armedScreen?.position[1] ?? 0) + 0.4657, 4);
  });

  it("o ponto de apoio de cada monitor da família é o topo do modelo no manifesto", () => {
    for (const id of MONITOR_MODEL_IDS) {
      const model = MANIFEST.models.find((entry) => entry.id === id);
      expect(model, id).toBeDefined();
      const body = resolveBody("monitor", id, {}, MANIFEST);
      expect(body.kind, id).toBe("model");
      // O manifesto arredonda ao milímetro; o ponto de apoio fica no meio da borda de cima.
      expect(Math.abs(monitorTopSupport(body)[1] - (model?.dimensions_m.y ?? 0)), id).toBeLessThan(0.001);
    }
  });

  it("acompanha o monitor levantado pelo tapete", () => {
    const scene = sceneWith([monitor(M27), { slot: "tapete", tamanho: "90x40" }, extra(WEBCAM)]);
    const assembled = assemble(scene);
    const screen = assembled.items.find((item) => item.key === "monitor-0");
    const cam = assembled.items.find((item) => item.key === keyOf(WEBCAM));
    expect((cam?.position[1] ?? 0) - (screen?.position[1] ?? 0)).toBeCloseTo(0.4657, 6);
  });

  it("sem monitor, recusa e, salva, fica guardada com aviso; máximo uma", () => {
    expect(() => addExtraWhereItFits(sceneWith([]), WEBCAM, MANIFEST)).toThrow("Escolha um monitor primeiro.");
    const saved = sceneWith([extra(WEBCAM)]);
    expect(outcomeOf(saved, WEBCAM)).toMatchObject({ blocker: "sem_monitor", encaixe: null });
    expect(extraHiddenNotice("Webcam preta", "mesa", "sem_monitor", false)).toBe(
      '"Webcam preta" continua no setup, mas não aparece na cena: escolha um monitor primeiro.',
    );
    const two = sceneWith([monitor(M27), extra(WEBCAM), extra(WHITE_WEBCAM)]);
    expect(outcomeOf(two, WHITE_WEBCAM, 2)?.blocker).toBe("repetido");
  });
});

describe("acessórios: suporte de headset", () => {
  it("o 1º headset da mesma superfície vai para o socket_headset do suporte, sem giro", () => {
    const scene = sceneWith([monitor(M27), extra(HEADSET), extra(STAND), extra(HEADSET)]);
    const assembled = assemble(scene);
    const stand = assembled.items.find((item) => item.key === keyOf(STAND));
    expect(stand?.body.kind).toBe("model");
    if (stand?.body.kind !== "model") return;
    expect(stand.body.attachments).toEqual([
      expect.objectContaining({ key: keyOf(HEADSET), socket: "socket_headset", rotationY: 0 }),
    ]);
    expect(assembled.items.some((item) => item.key === keyOf(HEADSET))).toBe(false);
    expect(outcomeOf(scene, HEADSET)).toMatchObject({ encaixe: "socket_headset", blocker: null });
    expect(assembled.items.some((item) => item.key === keyOf(HEADSET, 2))).toBe(true);
  });

  it("cena sem suporte fica igual", () => {
    const scene = sceneWith([monitor(M27), extra(HEADSET)]);
    expect(assemble(scene).items.some((item) => item.key === keyOf(HEADSET))).toBe(true);
  });
});

describe("acessórios: planta pendente e cacto", () => {
  const shelf = { prateleira: {} };

  it("a pendente só fica na prateleira; na metade esquerda, espelhada, sem cruzar o monitor", () => {
    const scene = sceneWith([monitor(M27), extra(HANGING, "prateleira")], "desk_120", shelf);
    const outcome = outcomeOf(scene, HANGING);
    expect(outcome?.blocker).toBeNull();
    const assembled = assemble(scene);
    const plant = assembled.items.find((item) => item.key === keyOf(HANGING));
    const shelfX = assembled.wallShelf.layout.shelf?.position[0] ?? 0;
    expect(plant?.mirrorX).toBe((plant?.position[0] ?? 0) < shelfX);
    expect(() => addExtraWhereItFits(sceneWith([monitor(M27)]), HANGING, MANIFEST)).toThrow();
  });

  it("com a prateleira, ela sobe para os ramos pararem no topo do monitor; sem lugar para eles, recusa", () => {
    const assembled = assemble(sceneWith([monitor(M27), extra(HANGING, "prateleira")], "desk_120", shelf));
    const shelfTop = (assembled.wallShelf.layout.shelf?.position[1] ?? 0) + 0.025;
    const screen = assembled.items.find((item) => item.key === "monitor-0");
    expect(shelfTop - 0.36).toBeGreaterThanOrEqual(itemBox(screen!).max[1] - 1e-6);
    const placement = { position: [0, 1.5, ROOM.backWallZ] as const, width: 0.8 };
    const wall: SubjectBox = { min: [-1, 0, ROOM.backWallZ], max: [1, 1.5, ROOM.backWallZ + 0.4] };
    expect(hangingPlantSpot(0.163, placement, new Set(), [wall])).toBe("folhagem");
    expect(hangingPlantSpot(0.163, placement, new Set(), [])).toMatchObject({ socket: "socket_item_1", mirrorX: true });
    expect(extraBlockedReason("prateleira", "folhagem")).toBe("Sem espaço à frente da prateleira para os ramos caírem.");
  });

  it("a prateleira só sobe pela pendente que aparece: recusada (cheia, folhagem), fica na altura de sempre", () => {
    const shelfY = (scene: Scene) => assemble(scene).wallShelf.layout.shelf?.position[1];
    const onShelf = [CACTUS, CLOCK, FIGURE, GAMEPAD].map((spec) => extra(spec, "prateleira"));
    const full = sceneWith([monitor(M27), ...onShelf], "desk_120", shelf);
    const fullWithPlant = { ...full, itens: [...full.itens, extra(HANGING, "prateleira")] };
    expect(outcomeOf(fullWithPlant, HANGING, 2)?.blocker).toBe("cheia");
    expect(shelfY(fullWithPlant)).toBe(shelfY(full));
    const paneled = sceneWith(
      [monitor(M27), extra(POSTER), ...onShelf.slice(0, 2)],
      "desk_120",
      { prateleira: { painel: true } },
    );
    const paneledWithPlant = { ...paneled, itens: [...paneled.itens, extra(HANGING, "prateleira")] };
    expect(outcomeOf(paneledWithPlant, HANGING, 2)?.blocker).toBe("folhagem");
    expect(shelfY(paneledWithPlant)).toBe(shelfY(paneled));
    // A que aparece sobe a prateleira.
    const alone = sceneWith([monitor(M27)], "desk_120", shelf);
    const aloneWithPlant = { ...alone, itens: [...alone.itens, extra(HANGING, "prateleira")] };
    expect(outcomeOf(aloneWithPlant, HANGING)?.blocker).toBeNull();
    expect(shelfY(aloneWithPlant)).toBeGreaterThan(shelfY(alone) ?? Number.POSITIVE_INFINITY);
  });

  it.each(DESK_MODEL_IDS)("%s: com painel ligado e pôsteres, a pendente nunca tira o lugar do painel", (desk) => {
    const posters = [extra(POSTER), extra(WHITE_POSTER)];
    const monitorSets = [[monitor(M27)], [monitor(M34)], [monitor(M27), monitor(M27)], [monitor(M27, "paisagem", "braco")]];
    for (const monitors of monitorSets) {
      for (let count = 0; count <= posters.length; count += 1) {
        const scene = sceneWith([...monitors, ...posters.slice(0, count)], desk, { prateleira: { painel: true } });
        const withPlant = { ...scene, itens: [...scene.itens, extra(HANGING, "prateleira")] };
        const label = `${desk} ${monitors.length} ${count}`;
        const before = assemble(scene).wallShelf.layout;
        const after = assemble(withPlant);
        if (before.panel !== null) expect(after.wallShelf.layout.panel, label).not.toBeNull();
        if (outcomeOf(withPlant, HANGING)?.blocker !== null) {
          expect(after.wallShelf.layout.shelf?.position[1], label).toBe(before.shelf?.position[1]);
        }
        // O interruptor do painel decide como a cena.
        expect(wallShelfFit(withPlant, MANIFEST).panelBlocker, label).toBe(after.wallShelf.layout.panelBlocker);
      }
    }
  });

  it("o cacto vai para a mesa sem escolha e aceita a prateleira", () => {
    const added = addExtraWhereItFits(sceneWith([monitor(M27)], "desk_120", shelf), CACTUS, MANIFEST);
    // A mesa é a padrão do cacto: a cena não grava o campo.
    expect(added.itens.at(-1)).toEqual({ slot: "extra", id: "e1", tipo: "planta", variante: "cacto" });
    const onShelf = sceneWith([monitor(M27), extra(CACTUS, "prateleira")], "desk_120", shelf);
    expect(outcomeOf(onShelf, CACTUS)?.encaixe).toMatch(/^socket_item_/);
  });
});

describe("acessórios: cena completa, lista e card", () => {
  const ALL = [SPEAKERS, WEBCAM, MIC, STAND, HEADSET, MUSHROOM_LAMP, GAMEPAD];
  const ON_SHELF = [CLOCK, LILAC_FIGURE, CACTUS, HANGING];
  const scene = sceneWith(
    [monitor(M27), pcOnFloor, ...ALL.map((spec) => extra(spec)), ...ON_SHELF.map((spec) => extra(spec, "prateleira"))],
    "desk_140",
    { prateleira: {} },
  );

  it("todos aparecem, sem se cruzar, abaixo de 100 mil triângulos", () => {
    const assembled = assemble(scene);
    expect(assembled.extras.filter((entry) => entry.blocker !== null)).toEqual([]);
    const triangles = (item: AssembledItem): number =>
      item.body.kind === "model"
        ? item.body.model.triangles +
          item.body.attachments.reduce((sum, attached) => sum + (attached.body.kind === "model" ? attached.body.model.triangles : 0), 0)
        : 12;
    const room = ["desk_140", "room_basic", "wall_shelf"].reduce(
      (sum, id) => sum + (MANIFEST.models.find((model) => model.id === id)?.triangles ?? 0),
      0,
    );
    const total = assembled.items.reduce((sum, item) => sum + triangles(item), room);
    expect(total).toBeLessThan(100_000);
  });

  it("a lista de peças e o card mostram cada um com o nome em português; o par conta como um item", () => {
    const lines = buildPartsList(scene).find((group) => group.id === "extras")?.lines ?? [];
    const names = lines.map((line) => line.name);
    for (const spec of [...ALL, ...ON_SHELF]) {
      expect(names, spec.tipo).toContain(describeExtra(spec).name);
    }
    const speakers = describeExtra(SPEAKERS).name;
    expect(lines.find((line) => line.name === speakers)?.quantity).toBe(1);
    const card = cardParts(scene, 100);
    expect(card.some((line) => line.name === speakers && line.label === "Caixas de som")).toBe(true);
  });
});

describe("acessórios: brilho accent", () => {
  /** A emissão (linear) do `emissive_accent` de cada GLB do manifesto que tem um. */
  const accentFactors = new Map(
    MANIFEST.models.flatMap((model): [string, readonly number[]][] => {
      const buffer = readFileSync(path.join(ROOT, "public", "models", model.file));
      const json = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString("utf8")) as {
        materials?: { name?: string; emissiveFactor?: number[] }[];
      };
      const accent = json.materials?.find((material) => material.name === "emissive_accent");
      return accent ? [[model.id, accent.emissiveFactor ?? [0, 0, 0]]] : [];
    }),
  );
  const factorLuminance = ([r = 0, g = 0, b = 0]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  it("emissive_accent é um tipo próprio, sem luz, na cor do GLB", () => {
    expect(glowKindOf("emissive_accent")).toBe("accent");
    for (const id of ["lamp_small", "figure"]) {
      expect(accentFactors.get(id), id).toBeDefined();
    }
  });

  it("o teto vale para a cor real mais clara dos GLBs, não só para a cor de referência", () => {
    const luminances = [...accentFactors.values()].map(factorLuminance);
    const brightest = Math.max(...luminances);
    const dimmest = Math.min(...luminances);
    expect(brightest * LIGHTING_PRESETS.night.emissive.accent.intensity).toBeLessThanOrEqual(ACCENT_MAX_LUMINANCE);
    expect(brightest * LIGHTING_PRESETS.day.emissive.accent.intensity).toBeLessThan(
      LIGHTING_PRESETS.day.bloom.threshold / 2,
    );
    expect(dimmest * LIGHTING_PRESETS.night.emissive.accent.intensity).toBeGreaterThan(
      LIGHTING_PRESETS.night.bloom.threshold,
    );
    // A cor de referência é a dos GLBs (sRGB → linear, até o arredondamento do hexadecimal).
    expect(linearLuminance(ACCENT_GLB_COLOR)).toBeCloseTo(brightest, 3);
  });

  it("discreto de dia, um fio de bloom à noite, com teto de luminância", () => {
    const lum = (mode: "day" | "night") =>
      linearLuminance(ACCENT_GLB_COLOR) * LIGHTING_PRESETS[mode].emissive.accent.intensity;
    expect(lum("day")).toBeLessThan(LIGHTING_PRESETS.day.bloom.threshold / 2);
    expect(lum("night")).toBeGreaterThan(LIGHTING_PRESETS.night.bloom.threshold);
    expect(lum("night")).toBeLessThanOrEqual(ACCENT_MAX_LUMINANCE);
    expect(ACCENT_MAX_LUMINANCE).toBeLessThanOrEqual(
      LIGHTING_PRESETS.night.bloom.threshold + LIGHTING_PRESETS.night.bloom.smoothing,
    );
    const half = mixPresets(LIGHTING_PRESETS.day, LIGHTING_PRESETS.night, 0.5);
    expect(half.emissive.accent.intensity).toBeCloseTo(
      (LIGHTING_PRESETS.day.emissive.accent.intensity + LIGHTING_PRESETS.night.emissive.accent.intensity) / 2,
    );
  });
});
