import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { ACCESSORY_BOXES, ACCESSORY_MODEL_IDS, centerAndSize } from "@/lib/models/accessory-models";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { MONITOR_MODEL_IDS } from "@/lib/models/monitor-models";
import { extraBlockedReason, extraHiddenNotice } from "@/lib/panel/extras";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { hangingPlantSpot, MIC_ARM_TURN, monitorTopSupport, SPEAKER_GAP } from "./accessory-spots";
import { ROOM } from "./anchors";
import { assembleScene, pcDeskFit, wallShelfFit, type AssembledItem } from "./assembly";
import { resolveBody } from "./assembly-body";
import { DESK_LAYOUTS, DESK_MODEL_IDS, mainTopRect, type DeskModelId } from "./desks";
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

const MANUAL = (
  JSON.parse(readFileSync(path.join(ROOT, "data", "catalog", "manual.json"), "utf8")) as { produtos: PublicProduct[] }
).produtos;

function product(id: string, categoria: PublicProduct["categoria"], modelo: string, params_3d = {}): PublicProduct {
  return { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id: modelo, params_3d };
}

const PRODUCTS: PublicProduct[] = [
  ...MANUAL,
  product("m27", "monitor", "monitor_27_flat"),
  product("m34", "monitor", "monitor_ultrawide_curved"),
  product("gabinete", "pc_case", "pc_case_mid"),
  product("gabinete-mini", "pc_case", "case_mini"),
  product("headset", "headset", "headset_basic"),
  product("headset-2", "headset", "headset_basic"),
];
const lookup = (id: string) => PRODUCTS.find((entry) => entry.id === id);

const SPEAKERS = "caixas-de-som-madeira-par";
const MIC = "microfone-com-braco-preto";
const WEBCAM = "webcam-preta";
const STAND = "suporte-de-headset-preto";
const HANGING = "planta-pendente";
const CACTUS = "cacto-pequeno";

const monitor = (produto_id: string, orientacao: MonitorOrientation = "paisagem", suporte?: MonitorStand): SceneItem => ({
  slot: "monitor",
  produto_id,
  orientacao,
  ...(suporte ? { suporte } : {}),
});
const extra = (produto_id: string, superficie?: "mesa" | "prateleira"): SceneItem => ({
  slot: "extra",
  produto_id,
  ...(superficie ? { superficie } : {}),
});
const pcOnDesk: SceneItem = { slot: "pc", produto_id: "gabinete", config: {}, posicao: "mesa_direita" };
const pcOnFloor: SceneItem = { slot: "pc", produto_id: "gabinete", config: {}, posicao: "chao" };

function sceneWith(itens: SceneItem[], desk: DeskModelId = "desk_120", extra: Partial<Scene> = {}): Scene {
  const empty = createEmptyScene();
  return { ...empty, ...extra, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function assemble(scene: Scene) {
  return assembleScene(scene, lookup, MANIFEST);
}

const outcomeOf = (scene: Scene, id: string) => assemble(scene).extras.find((entry) => entry.produtoId === id);
const itemsOf = (scene: Scene, key: string) => assemble(scene).items.filter((item) => item.key.startsWith(key));

function crosses(a: SubjectBox, b: SubjectBox): boolean {
  return [0, 1, 2].every((axis) => a.min[axis]! < b.max[axis]! - 1e-6 && a.max[axis]! > b.min[axis]! + 1e-6);
}

function monitorSpan(items: readonly AssembledItem[]) {
  const boxes = items.filter((item) => item.slot === "monitor").map(itemBox);
  return { left: Math.min(...boxes.map((box) => box.min[0])), right: Math.max(...boxes.map((box) => box.max[0])) };
}

describe("acessórios: modelos e catálogo", () => {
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

  it("cada acessório tem item genérico no catálogo manual, com nome legível e o modelo dele", () => {
    const byModel = new Map<string, PublicProduct[]>();
    for (const entry of MANUAL) {
      if (entry.modelo_3d_id) byModel.set(entry.modelo_3d_id, [...(byModel.get(entry.modelo_3d_id) ?? []), entry]);
    }
    for (const id of ACCESSORY_MODEL_IDS) {
      const items = byModel.get(id) ?? [];
      expect(items.length, id).toBeGreaterThanOrEqual(1);
      expect(items.length, id).toBeLessThanOrEqual(3);
      for (const entry of items) {
        expect(entry.marca).toBe("Genérica");
        expect(entry.params_3d.cor).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
    // 44 até a T87; a T89 trouxe o tapete, o banquinho, o painel ripado, 3 apanhadores, 2 projetores e 4 quadros;
    // a T90, o apoio de pulso; a T81, a barra de luz.
    expect(MANUAL).toHaveLength(58);
    expect(byModel.get("speaker")?.every((entry) => entry.nome.endsWith("(par)"))).toBe(true);
  });
});

describe("acessórios: caixas de som (par)", () => {
  it.each(DESK_MODEL_IDS)("%s: uma de cada lado dos monitores, a 2 cm, dentro do tampo", (desk) => {
    for (const monitors of [[monitor("m27")], [monitor("m27"), monitor("m27")], [monitor("m27", "retrato")]]) {
      const scene = sceneWith([...monitors, extra(SPEAKERS)], desk);
      const outcome = outcomeOf(scene, SPEAKERS);
      if (monitors.length === 2 && outcome?.blocker === "lados") continue; // dois monitores tomam o tampo
      expect(outcome, `${desk} ${monitors.length}`).toMatchObject({ encaixe: "mesa_par", blocker: null });
      const assembled = assemble(scene);
      const [left, right] = itemsOf(scene, `extra-${SPEAKERS}`);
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

  it("no braço, ficam a 2 cm do conjunto de monitores e braço", () => {
    const scene = sceneWith([monitor("m27", "paisagem", "braco"), extra(SPEAKERS)]);
    const assembled = assemble(scene);
    expect(outcomeOf(scene, SPEAKERS)?.blocker).toBeNull();
    const [left, right] = itemsOf(scene, `extra-${SPEAKERS}`);
    const span = monitorSpan(assembled.items);
    expect(itemBox(left!).max[0]).toBeCloseTo(span.left - SPEAKER_GAP, 6);
    expect(itemBox(right!).min[0]).toBeCloseTo(span.right + SPEAKER_GAP, 6);
  });

  it("com o gabinete na mesa do lado dos monitores, o par é recusado com o motivo; no chão, cabe", () => {
    const blocked = sceneWith([monitor("m27"), pcOnDesk, extra(SPEAKERS)]);
    expect(outcomeOf(blocked, SPEAKERS)).toMatchObject({ encaixe: null, blocker: "lados" });
    expect(itemsOf(blocked, `extra-${SPEAKERS}`)).toHaveLength(0);
    expect(extraBlockedReason("mesa", "lados")).toBe("Sem espaço dos dois lados dos monitores.");
    expect(() => addExtraWhereItFits(sceneWith([monitor("m27"), pcOnDesk]), lookup(SPEAKERS)!, lookup, MANIFEST)).toThrow(
      "Sem espaço dos dois lados dos monitores.",
    );
    expect(outcomeOf(sceneWith([monitor("m27"), pcOnFloor, extra(SPEAKERS)]), SPEAKERS)?.blocker).toBeNull();
  });

  it.each(DESK_MODEL_IDS)("%s: gabinete na mesa (esquerda ou direita), 1º extra e par: uma decisão só", (desk) => {
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    for (const posicao of ["mesa_esquerda", "mesa_direita"] as const) {
      for (const caseId of ["gabinete", "gabinete-mini"]) {
        for (const monitors of [[monitor("m27")], [monitor("m34")], [monitor("m27", "paisagem", "braco")]]) {
          for (const leadId of ["luminaria-articulada-preta", "relogio-retro-coral"]) {
            const label = `${desk} ${posicao} ${caseId} ${monitors.length} ${leadId}`;
            const base = [...monitors, { slot: "pc", produto_id: caseId, config: {}, posicao } as SceneItem, extra(leadId)];
            const withPair = sceneWith([...base, extra(SPEAKERS)], desk);
            const assembled = assemble(withPair);
            const leadOf = (items: readonly AssembledItem[]) => items.find((item) => item.key === `extra-${leadId}`);
            const pairShown = outcomeOf(withPair, SPEAKERS)?.blocker === null;
            // O 1º extra só sai do lugar de sempre quando o par aparece.
            if (!pairShown) {
              expect(leadOf(assembled.items)?.position, label).toEqual(leadOf(assemble(sceneWith(base, desk)).items)?.position);
            }
            // O gabinete fica onde o painel diz que cabe (a mesma conta), sem cruzar o par nem o 1º extra.
            const pc = assembled.items.find((item) => item.key === "pc");
            if (pcDeskFit(withPair, lookup, MANIFEST)?.[posicao] === null) {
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
      monitor("m27"),
      pcOnFloor,
      extra("relogio-retro-coral"),
      extra(SPEAKERS),
      extra("caixas-de-som-pretas-par"),
      extra("figura-robo-branca"),
      extra("controle-preto"),
    ]);
    expect(outcomeOf(scene, "caixas-de-som-pretas-par")?.blocker).toBe("repetido");
    const assembled = assemble(scene);
    const extras = assembled.items.filter((item) => item.slot === "extra");
    const boxes = extras.map((item) => ({ key: item.key, box: itemBox(item) }));
    for (const [index, a] of boxes.entries()) {
      for (const b of boxes.slice(index + 1)) {
        expect(crosses(a.box, b.box), `${a.key} x ${b.key}`).toBe(false);
      }
    }
    expect(assembled.extras.every((entry) => entry.produtoId === "caixas-de-som-pretas-par" || entry.blocker === null)).toBe(true);
  });
});

describe("acessórios: microfone com braço", () => {
  it.each(DESK_MODEL_IDS)("%s: grampo na borda de trás, ao lado dos monitores, girado para o centro", (desk) => {
    for (const monitors of [[monitor("m27")], [monitor("m27"), monitor("m27")], [monitor("m27", "paisagem", "braco")]]) {
      const scene = sceneWith([...monitors, pcOnFloor, extra(MIC)], desk);
      const outcome = outcomeOf(scene, MIC);
      if (monitors.length === 2 && outcome?.blocker === "borda") continue; // dois monitores tomam a borda
      expect(outcome?.blocker, `${desk} ${monitors.length}`).toBeNull();
      const assembled = assemble(scene);
      const [mic] = itemsOf(scene, `extra-${MIC}`);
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
    const left = itemsOf(sceneWith([monitor("m27"), pcOnFloor, extra(MIC)]), `extra-${MIC}`)[0];
    expect(left?.rotationY).toBeGreaterThan(0);
    const scene = sceneWith([monitor("m27"), pcOnFloor, extra("luminaria-articulada-preta"), extra(MIC)]);
    const right = itemsOf(scene, `extra-${MIC}`)[0];
    expect(outcomeOf(scene, MIC)).toMatchObject({ encaixe: "borda_direita", blocker: null });
    expect(right?.rotationY).toBeLessThan(0);
  });

  it("sem lugar dos dois lados, recusa; máximo um", () => {
    const full = sceneWith([monitor("m34"), pcOnDesk, extra("luminaria-articulada-preta"), extra(MIC), extra("microfone-com-braco-branco")]);
    expect(outcomeOf(full, MIC)?.blocker).toBe("borda");
    const two = sceneWith([monitor("m27"), pcOnFloor, extra(MIC), extra("microfone-com-braco-branco")]);
    expect(outcomeOf(two, "microfone-com-braco-branco")?.blocker).toBe("repetido");
  });

  it("o aviso do que só vai na mesa (microfone, par de caixas) não manda escolher outro lugar", () => {
    const notice = (id: string, blocker: "borda" | "repetido" | "lados") =>
      extraHiddenNotice(id, "mesa", blocker, hasPlaceChoice(lookup(id)!));
    expect(notice(MIC, "borda")).toBe(
      `"${MIC}" continua no setup, mas não aparece na cena: sem espaço na borda de trás da mesa, ao lado dos monitores.`,
    );
    expect(notice("microfone-com-braco-branco", "repetido")).not.toContain("Onde fica");
    expect(notice("caixas-de-som-pretas-par", "repetido")).not.toContain("Onde fica");
    expect(notice(SPEAKERS, "lados")).not.toContain("Onde fica");
    // Quem tem outra superfície (o cacto: mesa ou prateleira) continua com a dica.
    expect(extraHiddenNotice(CACTUS, "mesa", "sem_espaco", hasPlaceChoice(lookup(CACTUS)!))).toContain(
      'Escolha outro lugar em "Onde fica" ou tire outro extra.',
    );
  });
});

describe("acessórios: webcam no monitor 1", () => {
  it("no ponto de apoio do topo do monitor, em paisagem, retrato e no braço", () => {
    for (const [monitorItem, y] of [
      [monitor("m27"), 0.75 + 0.4657],
      [monitor("m34"), 0.75 + 0.463],
    ] as const) {
      const [cam] = itemsOf(sceneWith([monitorItem, extra(WEBCAM)]), `extra-${WEBCAM}`);
      expect(cam?.position[1]).toBeCloseTo(y, 4);
      expect(cam?.position[0]).toBeCloseTo(0, 6);
    }
    const portrait = assemble(sceneWith([monitor("m27", "retrato"), extra(WEBCAM)]));
    const screen = portrait.items.find((item) => item.key === "monitor-0");
    const cam = portrait.items.find((item) => item.key === `extra-${WEBCAM}`);
    expect(cam?.position[1]).toBeCloseTo((screen?.position[1] ?? 0) + itemBox(screen!).max[1] - (screen?.position[1] ?? 0), 4);
    const armed = assemble(sceneWith([monitor("m27", "paisagem", "braco"), extra(WEBCAM)]));
    const armedScreen = armed.items.find((item) => item.key === "monitor-0");
    const armedCam = armed.items.find((item) => item.key === `extra-${WEBCAM}`);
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
    const scene = sceneWith([monitor("m27"), { slot: "tapete", produto_id: "desk-mat-90x40-preto" }, extra(WEBCAM)]);
    const assembled = assemble(scene);
    const screen = assembled.items.find((item) => item.key === "monitor-0");
    const cam = assembled.items.find((item) => item.key === `extra-${WEBCAM}`);
    expect((cam?.position[1] ?? 0) - (screen?.position[1] ?? 0)).toBeCloseTo(0.4657, 6);
  });

  it("sem monitor, recusa e, salva, fica guardada com aviso; máximo uma", () => {
    expect(() => addExtraWhereItFits(sceneWith([]), lookup(WEBCAM)!, lookup, MANIFEST)).toThrow("Escolha um monitor primeiro.");
    const saved = sceneWith([extra(WEBCAM)]);
    expect(outcomeOf(saved, WEBCAM)).toMatchObject({ blocker: "sem_monitor", encaixe: null });
    expect(extraHiddenNotice("Webcam preta", "mesa", "sem_monitor", false)).toBe(
      '"Webcam preta" continua no setup, mas não aparece na cena: escolha um monitor primeiro.',
    );
    const two = sceneWith([monitor("m27"), extra(WEBCAM), extra("webcam-branca")]);
    expect(outcomeOf(two, "webcam-branca")?.blocker).toBe("repetido");
  });
});

describe("acessórios: suporte de headset", () => {
  it("o 1º headset da mesma superfície vai para o socket_headset do suporte, sem giro", () => {
    const scene = sceneWith([monitor("m27"), extra("headset"), extra(STAND), extra("headset-2")]);
    const assembled = assemble(scene);
    const stand = assembled.items.find((item) => item.key === `extra-${STAND}`);
    expect(stand?.body.kind).toBe("model");
    if (stand?.body.kind !== "model") return;
    expect(stand.body.attachments).toEqual([
      expect.objectContaining({ key: "extra-headset", socket: "socket_headset", rotationY: 0 }),
    ]);
    expect(assembled.items.some((item) => item.key === "extra-headset")).toBe(false);
    expect(outcomeOf(scene, "headset")).toMatchObject({ encaixe: "socket_headset", blocker: null });
    expect(assembled.items.some((item) => item.key === "extra-headset-2")).toBe(true);
  });

  it("cena sem suporte fica igual", () => {
    const scene = sceneWith([monitor("m27"), extra("headset")]);
    expect(assemble(scene).items.some((item) => item.key === "extra-headset")).toBe(true);
  });
});

describe("acessórios: planta pendente e cacto", () => {
  const shelf = { prateleira: {} };

  it("a pendente só fica na prateleira; na metade esquerda, espelhada, sem cruzar o monitor", () => {
    const scene = sceneWith([monitor("m27"), extra(HANGING, "prateleira")], "desk_120", shelf);
    const outcome = outcomeOf(scene, HANGING);
    expect(outcome?.blocker).toBeNull();
    const assembled = assemble(scene);
    const plant = assembled.items.find((item) => item.key === `extra-${HANGING}`);
    const shelfX = assembled.wallShelf.layout.shelf?.position[0] ?? 0;
    expect(plant?.mirrorX).toBe((plant?.position[0] ?? 0) < shelfX);
    expect(() => addExtraWhereItFits(sceneWith([monitor("m27")]), lookup(HANGING)!, lookup, MANIFEST)).toThrow();
  });

  it("com a prateleira, ela sobe para os ramos pararem no topo do monitor; sem lugar para eles, recusa", () => {
    const assembled = assemble(sceneWith([monitor("m27"), extra(HANGING, "prateleira")], "desk_120", shelf));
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
    const onShelf = ["cacto-pequeno", "relogio-retro-coral", "figura-robo-branca", "controle-preto"].map((id) =>
      extra(id, "prateleira"),
    );
    const full = sceneWith([monitor("m27"), ...onShelf], "desk_120", shelf);
    const fullWithPlant = { ...full, itens: [...full.itens, extra(HANGING, "prateleira")] };
    expect(outcomeOf(fullWithPlant, HANGING)?.blocker).toBe("cheia");
    expect(shelfY(fullWithPlant)).toBe(shelfY(full));
    const paneled = sceneWith(
      [monitor("m27"), extra("poster-moldura-preta"), ...onShelf.slice(0, 2)],
      "desk_120",
      { prateleira: { painel: true } },
    );
    const paneledWithPlant = { ...paneled, itens: [...paneled.itens, extra(HANGING, "prateleira")] };
    expect(outcomeOf(paneledWithPlant, HANGING)?.blocker).toBe("folhagem");
    expect(shelfY(paneledWithPlant)).toBe(shelfY(paneled));
    // A que aparece sobe a prateleira.
    const alone = sceneWith([monitor("m27")], "desk_120", shelf);
    const aloneWithPlant = { ...alone, itens: [...alone.itens, extra(HANGING, "prateleira")] };
    expect(outcomeOf(aloneWithPlant, HANGING)?.blocker).toBeNull();
    expect(shelfY(aloneWithPlant)).toBeGreaterThan(shelfY(alone) ?? Number.POSITIVE_INFINITY);
  });

  it.each(DESK_MODEL_IDS)("%s: com painel ligado e pôsteres, a pendente nunca tira o lugar do painel", (desk) => {
    const posters = [extra("poster-moldura-preta"), extra("poster-moldura-branca")];
    const monitorSets = [[monitor("m27")], [monitor("m34")], [monitor("m27"), monitor("m27")], [monitor("m27", "paisagem", "braco")]];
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
        expect(wallShelfFit(withPlant, lookup, MANIFEST).panelBlocker, label).toBe(after.wallShelf.layout.panelBlocker);
      }
    }
  });

  it("o cacto vai para a mesa sem escolha e aceita a prateleira", () => {
    const added = addExtraWhereItFits(sceneWith([monitor("m27")], "desk_120", shelf), lookup(CACTUS)!, lookup, MANIFEST);
    expect(added.itens.at(-1)).toEqual({ slot: "extra", produto_id: CACTUS, superficie: "mesa" });
    const onShelf = sceneWith([monitor("m27"), extra(CACTUS, "prateleira")], "desk_120", shelf);
    expect(outcomeOf(onShelf, CACTUS)?.encaixe).toMatch(/^socket_item_/);
  });
});

describe("acessórios: cena completa, lista e card", () => {
  const ALL = [
    SPEAKERS,
    WEBCAM,
    MIC,
    STAND,
    "headset",
    "luminaria-cogumelo-rosa",
    "controle-preto",
  ];
  const ON_SHELF = ["relogio-retro-coral", "figura-robo-lilas", CACTUS, HANGING];
  const scene = sceneWith(
    [monitor("m27"), pcOnFloor, ...ALL.map((id) => extra(id)), ...ON_SHELF.map((id) => extra(id, "prateleira"))],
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

  it("a lista de peças e o card mostram cada um com o nome legível; o par conta como um item", () => {
    const lines = buildPartsList(scene, lookup).find((group) => group.id === "extras")?.lines ?? [];
    const ready = lines.flatMap((line) => (line.status === "ready" ? [line] : []));
    const names = ready.map((line) => line.fullName);
    for (const id of [...ALL, ...ON_SHELF]) {
      expect(names, id).toContain(lookup(id)?.nome);
    }
    expect(ready.find((line) => line.fullName === "Caixas de som de madeira (par)")?.quantity).toBe(1);
    const card = cardParts(scene, lookup, 100);
    expect(card.some((line) => line.name === "Caixas de som de madeira (par)" && line.label === "Caixas de som")).toBe(true);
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
