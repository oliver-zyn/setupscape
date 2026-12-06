import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "../catalog/categories";
import {
  addExtra,
  addPcStorage,
  EXTRA_SURFACES,
  followRoomLightWithHexPanel,
  followRoomLightWithStrips,
  resetWallShelfColor,
  setHexPanel,
  setHexPanelColor,
  setWallShelf,
  setWallShelfColor,
  placementOf,
  removeExtra,
  removePcStorage,
  removeRoomLight,
  removeSlotItem,
  SceneEditError,
  setDeskColor,
  setDeskModel,
  setDrawerSide,
  setExtraColor,
  setLedStrip,
  setLedStripColor,
  addSecondMonitor,
  removeMonitor,
  setMonitorOrientation,
  setMonitorProduct,
  setMonitorStand,
  setMonitorWallpaper,
  setDeskmatSize,
  setPcPart,
  setPcPosition,
  setPcRgb,
  setRoomLightColor,
  setRoomLightIntensity,
  setSlotColor,
  setSlotItem,
  setWallColor,
  type CategoryLookup,
} from "./edit";
import type { DeskModelId } from "./desks";
import { createEmptyScene, DEFAULT_ROOM_LIGHT_INTENSITY, parseScene, type Scene } from "./schema";
import { SLOT_IDS, SLOTS } from "./slots";

/** Congela a cena inteira: qualquer mutação lança erro em módulo ESM. */
function frozen(scene: Scene): Scene {
  const freeze = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  };
  freeze(scene);
  return scene;
}

/** O resultado passa no schema e não muda ao ser validado de novo. */
function expectValid(scene: Scene): Scene {
  const parsed = parseScene(JSON.parse(JSON.stringify(scene)));
  expect(parsed).toEqual({ ok: true, scene });
  return scene;
}

function sceneWith(itens: Scene["itens"]): Scene {
  return frozen({ ...createEmptyScene(), itens });
}

const CATEGORIES_BY_ID: Record<string, CategoryId> = {
  luminaria: "lamp",
  headset: "headset",
  planta: "plant",
  poster: "poster",
  luminaria_2: "lamp",
};
const lookup: CategoryLookup = (id) => CATEGORIES_BY_ID[id];
const extraIds = (scene: Scene) =>
  scene.itens.filter((item) => item.slot === "extra").map((item) => item.produto_id);

describe("mapa de categorias", () => {
  it("cada categoria de extra tem superfície, e só elas (a fita de LED, escondida, entra pelo painel da cena)", () => {
    const extras = CATEGORY_IDS.filter((id) => CATEGORIES[id].slot === "extra" && CATEGORIES[id].hidden !== true);
    expect(Object.keys(EXTRA_SURFACES).sort()).toEqual([...extras].sort());
  });

  it("diz onde cada categoria entra na cena", () => {
    expect(placementOf("pc_case")).toEqual({ kind: "slot", slot: "pc" });
    expect(placementOf("monitor")).toEqual({ kind: "slot", slot: "monitor" });
    expect(placementOf("keyboard")).toEqual({ kind: "slot", slot: "teclado" });
    expect(placementOf("mouse")).toEqual({ kind: "slot", slot: "mouse" });
    expect(placementOf("deskmat")).toEqual({ kind: "slot", slot: "tapete" });
    expect(placementOf("chair")).toEqual({ kind: "slot", slot: "cadeira" });
    expect(placementOf("gpu")).toEqual({ kind: "pc_config", key: "gpu" });
    expect(placementOf("storage")).toEqual({ kind: "pc_config", key: "armazenamento" });
    expect(placementOf("lamp")).toEqual({ kind: "extra", surface: "desk" });
    expect(placementOf("headset")).toEqual({ kind: "extra", surface: "desk" });
    expect(placementOf("plant")).toEqual({ kind: "extra", surface: "floor" });
    expect(placementOf("poster")).toEqual({ kind: "extra", surface: "wall" });
  });
});

describe("item de um slot", () => {
  it("adiciona um item novo com os padrões do schema", () => {
    let scene = frozen(createEmptyScene());
    scene = setSlotItem(scene, "pc", "gabinete-a");
    scene = setSlotItem(scene, "monitor", "monitor-a");
    scene = setSlotItem(scene, "teclado", "teclado-a");
    expect(expectValid(scene).itens).toEqual([
      { slot: "pc", produto_id: "gabinete-a", config: {} },
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
      { slot: "teclado", produto_id: "teclado-a" },
    ]);
  });

  it("substitui no lugar e apaga a cor escolhida antes", () => {
    const scene = sceneWith([
      { slot: "mouse", produto_id: "mouse-a", cor: "#ff0000" },
      { slot: "cadeira", produto_id: "cadeira-a" },
    ]);
    expect(expectValid(setSlotItem(scene, "mouse", "mouse-b")).itens).toEqual([
      { slot: "mouse", produto_id: "mouse-b" },
      { slot: "cadeira", produto_id: "cadeira-a" },
    ]);
  });

  it("no PC troca o gabinete, mantém as peças e apaga a cor", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        produto_id: "gabinete-a",
        config: { gpu: "rtx", armazenamento: ["ssd"], cor: "#ffffff" },
      },
    ]);
    expect(expectValid(setSlotItem(scene, "pc", "gabinete-b")).itens).toEqual([
      { slot: "pc", produto_id: "gabinete-b", config: { gpu: "rtx", armazenamento: ["ssd"] } },
    ]);
  });

  it("no monitor mantém a orientação", () => {
    const scene = sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }]);
    expect(setSlotItem(scene, "monitor", "monitor-b").itens).toEqual([
      { slot: "monitor", produto_id: "monitor-b", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
    ]);
  });

  it("o mesmo produto de novo mantém a cena e a cor", () => {
    const scene = sceneWith([{ slot: "teclado", produto_id: "teclado-a", cor: "#00ff00" }]);
    expect(setSlotItem(scene, "teclado", "teclado-a")).toBe(scene);
  });

  it("remove o item do slot; remover o que não existe não muda nada", () => {
    const scene = sceneWith([
      { slot: "teclado", produto_id: "teclado-a" },
      { slot: "mouse", produto_id: "mouse-a" },
    ]);
    expect(expectValid(removeSlotItem(scene, "teclado")).itens).toEqual([
      { slot: "mouse", produto_id: "mouse-a" },
    ]);
    expect(removeSlotItem(scene, "cadeira")).toBe(scene);
  });

  it("recusa id fora do formato", () => {
    const scene = frozen(createEmptyScene());
    expect(() => setSlotItem(scene, "pc", "Gabinete A")).toThrow(SceneEditError);
    expect(() => setSlotItem(scene, "pc", "")).toThrow(SceneEditError);
  });
});

describe("tapete (mousepad ou desk mat)", () => {
  const MAT = "desk-mat-90x40-preto";

  it("entra como item opcional e sai com removeSlotItem", () => {
    const scene = sceneWith([{ slot: "teclado", produto_id: "teclado-a" }]);
    const withMat = expectValid(setSlotItem(scene, "tapete", MAT));
    expect(withMat.itens).toEqual([
      { slot: "teclado", produto_id: "teclado-a" },
      { slot: "tapete", produto_id: MAT },
    ]);
    expect(expectValid(removeSlotItem(withMat, "tapete")).itens).toEqual(scene.itens);
  });

  it("aceita cor própria e volta à do produto com null", () => {
    const scene = sceneWith([{ slot: "tapete", produto_id: MAT }]);
    const colored = expectValid(setSlotColor(scene, "tapete", "#C0392B"));
    expect(colored.itens).toEqual([{ slot: "tapete", produto_id: MAT, cor: "#c0392b" }]);
    expect(setSlotColor(colored, "tapete", null).itens).toEqual(scene.itens);
  });

  it("trocar o tamanho mantém a cor escolhida; trocar pela busca a apaga", () => {
    const scene = sceneWith([{ slot: "tapete", produto_id: MAT, cor: "#c0392b" }]);
    expect(expectValid(setDeskmatSize(scene, "desk-mat-120x60-preto")).itens).toEqual([
      { slot: "tapete", produto_id: "desk-mat-120x60-preto", cor: "#c0392b" },
    ]);
    expect(setSlotItem(scene, "tapete", "desk-mat-120x60-preto").itens).toEqual([
      { slot: "tapete", produto_id: "desk-mat-120x60-preto" },
    ]);
  });

  it("o mesmo tamanho não muda nada; sem tapete ou com id inválido, recusa", () => {
    const scene = sceneWith([{ slot: "tapete", produto_id: MAT }]);
    expect(setDeskmatSize(scene, MAT)).toBe(scene);
    expect(() => setDeskmatSize(sceneWith([]), MAT)).toThrow(SceneEditError);
    expect(() => setDeskmatSize(scene, "Desk Mat")).toThrow(SceneEditError);
  });
});

describe("extras por superfície", () => {
  it("adiciona um extra por superfície, até 3", () => {
    let scene = frozen(createEmptyScene());
    scene = addExtra(scene, { id: "luminaria", categoria: "lamp" }, lookup);
    scene = addExtra(scene, { id: "planta", categoria: "plant" }, lookup);
    scene = addExtra(scene, { id: "poster", categoria: "poster" }, lookup);
    expect(extraIds(expectValid(scene))).toEqual(["luminaria", "planta", "poster"]);
  });

  it("substitui o extra da mesma superfície (headset no lugar da luminária)", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "luminaria", cor: "#123456" },
      { slot: "extra", produto_id: "planta" },
      { slot: "mouse", produto_id: "mouse-a" },
    ]);
    const next = expectValid(addExtra(scene, { id: "headset", categoria: "headset" }, lookup));
    expect(next.itens).toEqual([
      { slot: "extra", produto_id: "planta" },
      { slot: "mouse", produto_id: "mouse-a" },
      { slot: "extra", produto_id: "headset" },
    ]);
  });

  it("o mesmo extra de novo não muda nada, nem a ordem nem a cor", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "luminaria", cor: "#123456" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(addExtra(scene, { id: "luminaria", categoria: "lamp" }, lookup)).toBe(scene);
  });

  it("troca todos os extras da superfície vindos de uma cena de fora", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "luminaria_2" },
    ]);
    const next = addExtra(scene, { id: "headset", categoria: "headset" }, lookup);
    expect(extraIds(expectValid(next))).toEqual(["headset"]);
  });

  it("extra de categoria desconhecida não é trocado por superfície", () => {
    const scene = sceneWith([{ slot: "extra", produto_id: "sumiu" }]);
    const next = addExtra(scene, { id: "luminaria", categoria: "lamp" }, lookup);
    expect(extraIds(expectValid(next))).toEqual(["sumiu", "luminaria"]);
  });

  it("acima de 3, sai primeiro o desconhecido mais antigo", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "sumiu-a" },
      { slot: "extra", produto_id: "sumiu-b" },
    ]);
    const next = addExtra(scene, { id: "poster", categoria: "poster" }, lookup);
    expect(extraIds(expectValid(next))).toEqual(["planta", "sumiu-b", "poster"]);
  });

  it("acima de 3 sem desconhecidos, sai o mais antigo", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "luminaria_2" },
      { slot: "extra", produto_id: "planta" },
    ]);
    const next = addExtra(scene, { id: "poster", categoria: "poster" }, lookup);
    expect(extraIds(expectValid(next))).toEqual(["luminaria_2", "planta", "poster"]);
  });

  it("recusa categoria que não é extra", () => {
    const scene = frozen(createEmptyScene());
    expect(() => addExtra(scene, { id: "rtx", categoria: "gpu" }, lookup)).toThrow(
      SceneEditError,
    );
  });

  it("remove o extra pelo id", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(extraIds(expectValid(removeExtra(scene, "luminaria")))).toEqual(["planta"]);
    expect(removeExtra(scene, "poster")).toBe(scene);
  });
});

describe("cores", () => {
  const scene = sceneWith([
    { slot: "pc", produto_id: "gabinete-a", config: { gpu: "rtx" } },
    { slot: "teclado", produto_id: "teclado-a" },
    { slot: "extra", produto_id: "luminaria" },
  ]);

  it("pinta o item do slot e normaliza para minúsculas", () => {
    const next = expectValid(setSlotColor(scene, "teclado", "#AABBCC"));
    expect(next.itens[1]).toEqual({ slot: "teclado", produto_id: "teclado-a", cor: "#aabbcc" });
  });

  it("no PC a cor vai para o config, sem perder as peças", () => {
    const next = expectValid(setSlotColor(scene, "pc", "#ffffff"));
    expect(next.itens[0]).toEqual({
      slot: "pc",
      produto_id: "gabinete-a",
      config: { gpu: "rtx", cor: "#ffffff" },
    });
    expect(expectValid(setSlotColor(next, "pc", null)).itens[0]).toEqual(scene.itens[0]);
  });

  it("null volta à cor do produto", () => {
    const pintada = setSlotColor(scene, "teclado", "#123456");
    expect(expectValid(setSlotColor(pintada, "teclado", null)).itens[1]).toEqual({
      slot: "teclado",
      produto_id: "teclado-a",
    });
  });

  it("pinta um extra pelo id", () => {
    const next = expectValid(setExtraColor(scene, "luminaria", "#00ff00"));
    expect(next.itens[2]).toEqual({ slot: "extra", produto_id: "luminaria", cor: "#00ff00" });
  });

  it("parede e mesa", () => {
    const next = expectValid(setDeskColor(setWallColor(scene, "#FF0000"), "#00FF00"));
    expect(next.quarto.cor_parede).toBe("#ff0000");
    expect(next.mesa.cor).toBe("#00ff00");
  });

  it("troca a mesa e mantém a cor; repetir a mesa devolve a mesma cena", () => {
    const next = expectValid(setDeskModel(setDeskColor(scene, "#00FF00"), "desk_160"));
    expect(next.mesa).toEqual({ modelo: "desk_160", cor: "#00ff00" });
    expect(next.itens).toBe(scene.itens);
    expect(setDeskModel(next, "desk_160")).toBe(next);
  });

  it("recusa uma mesa que o site não conhece", () => {
    const unknown = "desk_l_160" as DeskModelId;
    expect(() => setDeskModel(scene, unknown)).toThrow(SceneEditError);
    expect(() => setDeskModel(scene, unknown)).toThrow(/mesa inválida/);
  });

  it("repetir a cor atual devolve a mesma cena", () => {
    let pintada = setExtraColor(scene, "luminaria", "#00ff00");
    pintada = setSlotColor(pintada, "pc", "#ffffff");
    pintada = setSlotColor(pintada, "teclado", "#aabbcc");
    pintada = frozen(setDeskColor(setWallColor(pintada, "#101010"), "#202020"));
    expect(setWallColor(pintada, "#101010")).toBe(pintada);
    expect(setDeskColor(pintada, "#202020")).toBe(pintada);
    expect(setSlotColor(pintada, "teclado", "#AABBCC")).toBe(pintada);
    expect(setSlotColor(pintada, "pc", "#FFFFFF")).toBe(pintada);
    expect(setExtraColor(pintada, "luminaria", "#00ff00")).toBe(pintada);
    expect(setSlotColor(scene, "teclado", null)).toBe(scene);
    expect(setSlotColor(scene, "pc", null)).toBe(scene);
    expect(setExtraColor(scene, "luminaria", null)).toBe(scene);
  });

  it("recusa cor fora do formato e item que não está na cena", () => {
    expect(() => setSlotColor(scene, "teclado", "red")).toThrow(SceneEditError);
    expect(() => setWallColor(scene, "#fff")).toThrow(SceneEditError);
    expect(() => setSlotColor(scene, "mouse", "#000000")).toThrow(SceneEditError);
    expect(() => setExtraColor(scene, "planta", "#000000")).toThrow(SceneEditError);
  });
});

describe("monitores", () => {
  const one = sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" }]);
  const paisagem = (produto_id: string) => ({ slot: "monitor", produto_id, orientacao: "paisagem" }) as const;

  it("adiciona o segundo logo depois do principal, como cópia em paisagem", () => {
    const scene = sceneWith([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" },
      { slot: "mouse", produto_id: "mouse-a" },
    ]);
    const two = expectValid(addSecondMonitor(scene));
    expect(two.itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" },
      paisagem("monitor-a"),
      { slot: "mouse", produto_id: "mouse-a" },
    ]);
    expect(addSecondMonitor(two)).toBe(two);
    expect(() => addSecondMonitor(frozen(createEmptyScene()))).toThrow(SceneEditError);
  });

  it("troca a peça de cada monitor e mantém a orientação, salvo se pedir outra", () => {
    const two = expectValid(addSecondMonitor(one));
    const second = expectValid(setMonitorProduct(two, 1, "monitor-b"));
    expect(second.itens).toEqual([one.itens[0], paisagem("monitor-b")]);
    const first = expectValid(setMonitorProduct(second, 0, "monitor-c", "paisagem"));
    expect(first.itens).toEqual([paisagem("monitor-c"), paisagem("monitor-b")]);
    expect(setMonitorProduct(second, 1, "monitor-b")).toBe(second);
  });

  it("o principal entra numa cena sem monitor; o segundo precisa existir", () => {
    const empty = frozen(createEmptyScene());
    expect(expectValid(setMonitorProduct(empty, 0, "monitor-a")).itens).toEqual([paisagem("monitor-a")]);
    expect(() => setMonitorProduct(empty, 1, "monitor-a")).toThrow(SceneEditError);
    expect(() => setMonitorProduct(one, 0, "Monitor A")).toThrow(SceneEditError);
    expect(() => setMonitorProduct(one, 2 as never, "monitor-a")).toThrow(SceneEditError);
  });

  it("muda a orientação de um monitor só", () => {
    const two = expectValid(addSecondMonitor(one));
    const next = expectValid(setMonitorOrientation(two, 1, "retrato"));
    expect(next.itens).toEqual([one.itens[0], { ...paisagem("monitor-a"), orientacao: "retrato" }]);
    expect(setMonitorOrientation(next, 1, "retrato")).toBe(next);
    expect(() => setMonitorOrientation(next, 0, "deitado" as never)).toThrow(SceneEditError);
    expect(() => setMonitorOrientation(one, 1, "retrato")).toThrow(SceneEditError);
  });

  it("remove um monitor; sem o principal, o segundo passa a ser o principal", () => {
    const two = expectValid(setMonitorProduct(expectValid(addSecondMonitor(one)), 1, "monitor-b"));
    expect(expectValid(removeMonitor(two, 1)).itens).toEqual(one.itens);
    expect(expectValid(removeMonitor(two, 0)).itens).toEqual([paisagem("monitor-b")]);
    expect(removeMonitor(one, 1)).toBe(one);
    expect(removeSlotItem(two, "monitor").itens).toEqual([]);
  });

  it("setSlotItem troca só o principal e mantém a orientação dele", () => {
    const two = expectValid(addSecondMonitor(one));
    expect(expectValid(setSlotItem(two, "monitor", "monitor-b")).itens).toEqual([
      { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato" },
      paisagem("monitor-a"),
    ]);
  });
});

describe("config do PC", () => {
  const scene = sceneWith([{ slot: "pc", produto_id: "gabinete-a", config: {} }]);
  const pcConfig = (next: Scene) => {
    const pc = next.itens.find((item) => item.slot === "pc");
    return pc?.slot === "pc" ? pc.config : undefined;
  };

  it("define e remove processador, placa, memória e fonte", () => {
    let next = setPcPart(scene, "cpu", "ryzen");
    next = setPcPart(next, "gpu", "rtx");
    next = setPcPart(next, "ram", "ddr5");
    next = setPcPart(next, "fonte", "fonte-750");
    expect(pcConfig(expectValid(next))).toEqual({
      cpu: "ryzen",
      gpu: "rtx",
      ram: "ddr5",
      fonte: "fonte-750",
    });
    expect(pcConfig(expectValid(setPcPart(next, "gpu", null)))).toEqual({
      cpu: "ryzen",
      ram: "ddr5",
      fonte: "fonte-750",
    });
  });

  it("armazenamento: até 4, repetidos valem, remove por posição", () => {
    let next = scene;
    for (const id of ["ssd", "ssd", "hd", "nvme"]) next = addPcStorage(next, id);
    expect(pcConfig(expectValid(next))?.armazenamento).toEqual(["ssd", "ssd", "hd", "nvme"]);
    expect(() => addPcStorage(next, "outro")).toThrow(SceneEditError);

    next = removePcStorage(next, 1);
    expect(pcConfig(expectValid(next))?.armazenamento).toEqual(["ssd", "hd", "nvme"]);
    expect(removePcStorage(next, 9)).toBe(next);
  });

  it("sem armazenamento, a chave some", () => {
    const next = removePcStorage(addPcStorage(scene, "ssd"), 0);
    expect(pcConfig(expectValid(next))).toEqual({});
  });

  it("a mesma peça, ou remover peça ausente, devolve a mesma cena", () => {
    const comCpu = frozen(setPcPart(scene, "cpu", "ryzen"));
    expect(setPcPart(comCpu, "cpu", "ryzen")).toBe(comCpu);
    expect(setPcPart(comCpu, "gpu", null)).toBe(comCpu);
  });

  it("sem gabinete não há config", () => {
    const empty = frozen(createEmptyScene());
    expect(() => setPcPart(empty, "cpu", "ryzen")).toThrow(SceneEditError);
    expect(() => addPcStorage(empty, "ssd")).toThrow(SceneEditError);
    expect(removePcStorage(empty, 0)).toBe(empty);
  });

  it("recusa id fora do formato", () => {
    expect(() => setPcPart(scene, "cpu", "Ryzen 7")).toThrow(SceneEditError);
    expect(() => addPcStorage(scene, "a".repeat(65))).toThrow(SceneEditError);
  });
});

/** O máximo de itens que o editor põe: a soma dos limites do editor (10), abaixo dos 23 do schema. */
const MAX_EDITOR_ITEMS = SLOT_IDS.reduce((total, slot) => total + SLOTS[slot].maxItems, 0);

/** Cena cheia: os slots, dois monitores e 3 extras, uma em cada superfície (= MAX_EDITOR_ITEMS). */
const FULL_SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    {
      slot: "pc",
      produto_id: "gabinete-a",
      config: {
        cpu: "ryzen",
        gpu: "rtx",
        ram: "ddr5",
        fonte: "fonte-750",
        armazenamento: ["ssd", "ssd"],
        cor: "#ffffff",
      },
    },
    { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
    { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato" },
    { slot: "teclado", produto_id: "teclado-a", cor: "#111111" },
    { slot: "mouse", produto_id: "mouse-a", cor: "#222222" },
    { slot: "tapete", produto_id: "desk-mat-90x40-preto", cor: "#555555" },
    { slot: "cadeira", produto_id: "cadeira-a", cor: "#333333" },
    { slot: "extra", produto_id: "headset", cor: "#444444" },
    { slot: "extra", produto_id: "planta" },
    { slot: "extra", produto_id: "poster" },
  ],
};

/** Cópia profunda e congelada: o original fica intacto para comparar. */
function frozenCopy(scene: Scene): Scene {
  return frozen(structuredClone(scene));
}

describe("nenhuma edição muta a entrada e o resultado sempre é válido", () => {
  const edits: [string, (scene: Scene) => Scene][] = [
    ["setSlotItem troca o gabinete", (s) => setSlotItem(s, "pc", "gabinete-b")],
    ["setSlotItem troca o monitor", (s) => setSlotItem(s, "monitor", "monitor-b")],
    ["setSlotItem troca o teclado", (s) => setSlotItem(s, "teclado", "teclado-b")],
    ["setSlotItem com o mesmo produto", (s) => setSlotItem(s, "mouse", "mouse-a")],
    ["removeSlotItem", (s) => removeSlotItem(s, "cadeira")],
    ["removeSlotItem do PC", (s) => removeSlotItem(s, "pc")],
    ["addExtra na mesma superfície", (s) => addExtra(s, { id: "luminaria", categoria: "lamp" }, lookup)],
    ["addExtra do mesmo extra", (s) => addExtra(s, { id: "planta", categoria: "plant" }, lookup)],
    ["removeExtra", (s) => removeExtra(s, "poster")],
    ["setSlotColor no PC", (s) => setSlotColor(s, "pc", "#ABCDEF")],
    ["setSlotColor null no PC", (s) => setSlotColor(s, "pc", null)],
    ["setSlotColor na cadeira", (s) => setSlotColor(s, "cadeira", "#abcdef")],
    ["setSlotColor null no mouse", (s) => setSlotColor(s, "mouse", null)],
    ["setSlotItem troca o tapete", (s) => setSlotItem(s, "tapete", "mousepad-25x21-preto")],
    ["setSlotColor no tapete", (s) => setSlotColor(s, "tapete", "#ABCDEF")],
    ["setDeskmatSize", (s) => setDeskmatSize(s, "desk-mat-120x60-preto")],
    ["removeSlotItem do tapete", (s) => removeSlotItem(s, "tapete")],
    ["setExtraColor", (s) => setExtraColor(s, "planta", "#00FF00")],
    ["setExtraColor null", (s) => setExtraColor(s, "headset", null)],
    ["setWallColor", (s) => setWallColor(s, "#ABCDEF")],
    ["setDeskColor", (s) => setDeskColor(s, "#abcdef")],
    ["setRoomLightColor", (s) => setRoomLightColor(s, "#9050FF")],
    ["removeRoomLight sem luz", (s) => removeRoomLight(s)],
    ["setMonitorOrientation", (s) => setMonitorOrientation(s, 0, "retrato")],
    ["setPcPart troca", (s) => setPcPart(s, "cpu", "intel-i5")],
    ["setPcPart remove", (s) => setPcPart(s, "gpu", null)],
    ["addPcStorage", (s) => addPcStorage(s, "ssd")],
    ["removePcStorage", (s) => removePcStorage(s, 0)],
  ];

  it.each(edits)("%s", (_name, apply) => {
    const input = frozenCopy(FULL_SCENE);
    const result = apply(input);
    expect(input).toEqual(FULL_SCENE);
    expectValid(result);
    expect(result.itens.length).toBeLessThanOrEqual(MAX_EDITOR_ITEMS);
  });
});

describe("limite de itens da cena", () => {
  it("os slots, 2 monitores e 3 extras somam MAX_EDITOR_ITEMS e a cena cheia é válida", () => {
    expect(MAX_EDITOR_ITEMS).toBe(10);
    expect(expectValid(frozenCopy(FULL_SCENE)).itens).toHaveLength(MAX_EDITOR_ITEMS);
  });

  it("na cena cheia, trocar item ou extra mantém 10 itens", () => {
    let scene = frozenCopy(FULL_SCENE);
    scene = setSlotItem(scene, "cadeira", "cadeira-b");
    scene = addExtra(scene, { id: "luminaria", categoria: "lamp" }, lookup);
    expect(expectValid(scene).itens).toHaveLength(MAX_EDITOR_ITEMS);
    expect(extraIds(scene)).toEqual(["planta", "poster", "luminaria"]);
  });

  it("na cena cheia com 3 extras desconhecidos, o novo extra tira o mais antigo", () => {
    const scene = frozenCopy({
      ...FULL_SCENE,
      itens: [
        ...FULL_SCENE.itens.filter((item) => item.slot !== "extra"),
        { slot: "extra", produto_id: "sumiu-a" },
        { slot: "extra", produto_id: "sumiu-b" },
        { slot: "extra", produto_id: "sumiu-c" },
      ],
    });
    const next = expectValid(addExtra(scene, { id: "poster", categoria: "poster" }, lookup));
    expect(next.itens).toHaveLength(MAX_EDITOR_ITEMS);
    expect(extraIds(next)).toEqual(["sumiu-b", "sumiu-c", "poster"]);
  });
});

describe("item de um slot, casos de borda", () => {
  it.each(["teclado", "mouse", "cadeira"] as const)(
    "trocar o produto do slot %s apaga a cor; o mesmo produto mantém",
    (slot) => {
      const scene = frozenCopy(FULL_SCENE);
      const changed = expectValid(setSlotItem(scene, slot, "outro-produto"));
      expect(changed.itens.find((item) => item.slot === slot)).toEqual({
        slot,
        produto_id: "outro-produto",
      });
      expect(setSlotItem(scene, slot, `${slot}-a`)).toBe(scene);
    },
  );

  it("o mesmo gabinete de novo não apaga a cor nem as peças", () => {
    const scene = frozenCopy(FULL_SCENE);
    expect(setSlotItem(scene, "pc", "gabinete-a")).toBe(scene);
  });

  it("monitor novo começa com 1 unidade", () => {
    const next = setSlotItem(frozen(createEmptyScene()), "monitor", "monitor-a");
    expect(expectValid(next).itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
    ]);
  });

  it("remover o PC leva as peças junto: o próximo gabinete começa vazio", () => {
    const withoutPc = removeSlotItem(frozenCopy(FULL_SCENE), "pc");
    expect(withoutPc.itens.some((item) => item.slot === "pc")).toBe(false);
    const next = expectValid(setSlotItem(withoutPc, "pc", "gabinete-b"));
    expect(next.itens.at(-1)).toEqual({ slot: "pc", produto_id: "gabinete-b", config: {} });
  });
});

describe("extras por superfície, casos de borda", () => {
  it("luminária substitui o headset na mesa e mantém o resto", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "headset" },
      { slot: "extra", produto_id: "planta" },
    ]);
    const next = expectValid(addExtra(scene, { id: "luminaria", categoria: "lamp" }, lookup));
    expect(extraIds(next)).toEqual(["planta", "luminaria"]);
  });

  it("planta e pôster convivem com um extra de mesa", () => {
    let scene = frozen(createEmptyScene());
    scene = addExtra(scene, { id: "planta", categoria: "plant" }, lookup);
    scene = addExtra(scene, { id: "poster", categoria: "poster" }, lookup);
    scene = addExtra(scene, { id: "headset", categoria: "headset" }, lookup);
    expect(extraIds(expectValid(scene))).toEqual(["planta", "poster", "headset"]);
  });

  it("quarto extra com um desconhecido: sai o desconhecido, as 3 superfícies ficam", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "sumiu" },
      { slot: "extra", produto_id: "poster" },
    ]);
    const next = addExtra(scene, { id: "luminaria", categoria: "lamp" }, lookup);
    expect(extraIds(expectValid(next))).toEqual(["planta", "poster", "luminaria"]);
  });

  it("extra cuja categoria conhecida não é de extra conta como desconhecido", () => {
    const scene = sceneWith([{ slot: "extra", produto_id: "estranho" }]);
    const gpuLookup: CategoryLookup = (id) => (id === "estranho" ? "gpu" : lookup(id));
    const next = addExtra(scene, { id: "luminaria", categoria: "lamp" }, gpuLookup);
    expect(extraIds(expectValid(next))).toEqual(["estranho", "luminaria"]);
  });

  it("nunca passa de 3 extras, mesmo com o lookup sem saber de nada", () => {
    let scene = frozen(createEmptyScene());
    const nothing: CategoryLookup = () => undefined;
    for (const id of ["a", "b", "c", "d", "e"]) {
      scene = addExtra(scene, { id, categoria: "poster" }, nothing);
    }
    expect(extraIds(expectValid(scene))).toEqual(["c", "d", "e"]);
  });

  it("recusa id fora do formato sem olhar a cena", () => {
    const scene = frozen(createEmptyScene());
    for (const id of ["", "Luminaria", "a,b", "a".repeat(65)]) {
      expect(() => addExtra(scene, { id, categoria: "lamp" }, lookup)).toThrow(SceneEditError);
    }
  });
});

describe("PC sem gabinete", () => {
  it("cor do PC também exige o gabinete", () => {
    const empty = frozen(createEmptyScene());
    expect(() => setSlotColor(empty, "pc", "#ffffff")).toThrow(SceneEditError);
    expect(() => setPcPart(empty, "gpu", null)).toThrow(SceneEditError);
  });
});

describe("armazenamento, casos de borda", () => {
  const pcScene = sceneWith([{ slot: "pc", produto_id: "gabinete-a", config: {} }]);
  const storage = (scene: Scene) => {
    const pc = scene.itens.find((item) => item.slot === "pc");
    return pc?.slot === "pc" ? pc.config.armazenamento : undefined;
  };

  it("aceita o mesmo id 4 vezes e recusa a quinta sem mudar a cena", () => {
    let scene = pcScene;
    for (let i = 0; i < 4; i += 1) scene = addPcStorage(scene, "ssd");
    expect(storage(expectValid(scene))).toEqual(["ssd", "ssd", "ssd", "ssd"]);
    const frozenFull = frozenCopy(scene);
    expect(() => addPcStorage(frozenFull, "ssd")).toThrow(SceneEditError);
    expect(storage(frozenFull)).toHaveLength(4);
  });

  it("remove só a posição pedida entre ids repetidos", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete-a", config: { armazenamento: ["ssd", "hd", "ssd"] } },
    ]);
    expect(storage(expectValid(removePcStorage(scene, 2)))).toEqual(["ssd", "hd"]);
    expect(storage(expectValid(removePcStorage(scene, 0)))).toEqual(["hd", "ssd"]);
  });

  it.each([-1, 3, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "índice %s fora da faixa não muda nada",
    (index) => {
      const scene = sceneWith([
        { slot: "pc", produto_id: "gabinete-a", config: { armazenamento: ["ssd", "hd", "ssd"] } },
      ]);
      expect(removePcStorage(scene, index)).toBe(scene);
    },
  );

  it("PC sem armazenamento: remover não muda nada", () => {
    expect(removePcStorage(pcScene, 0)).toBe(pcScene);
  });
});

describe("cores inválidas", () => {
  const scene = frozenCopy(FULL_SCENE);
  const invalid = ["", "red", "#fff", "#gggggg", "#1234567", "123456", " #123456", "#123456 ", "#123456\n"];

  it.each(invalid)("recusa %j em todos os setters de cor", (cor) => {
    expect(() => setSlotColor(scene, "teclado", cor)).toThrow(SceneEditError);
    expect(() => setSlotColor(scene, "pc", cor)).toThrow(SceneEditError);
    expect(() => setExtraColor(scene, "planta", cor)).toThrow(SceneEditError);
    expect(() => setWallColor(scene, cor)).toThrow(SceneEditError);
    expect(() => setDeskColor(scene, cor)).toThrow(SceneEditError);
  });

  it("normaliza maiúsculas também no extra e na cor do PC", () => {
    const next = expectValid(setExtraColor(setSlotColor(scene, "pc", "#ABCDEF"), "planta", "#FEDCBA"));
    const pc = next.itens.find((item) => item.slot === "pc");
    expect(pc?.slot === "pc" && pc.config.cor).toBe("#abcdef");
    expect(next.itens.find((item) => item.produto_id === "planta")).toEqual({
      slot: "extra",
      produto_id: "planta",
      cor: "#fedcba",
    });
  });
});

describe("ids inválidos", () => {
  const invalid = ["", "Gabinete", "a b", "-abc", "_abc", "a,b", "../x", "ação", "a".repeat(65)];
  const scene = frozenCopy(FULL_SCENE);

  it.each(invalid)("recusa %j em todas as edições que recebem id", (id) => {
    expect(() => setSlotItem(scene, "pc", id)).toThrow(SceneEditError);
    expect(() => setSlotItem(scene, "mouse", id)).toThrow(SceneEditError);
    expect(() => addExtra(scene, { id, categoria: "plant" }, lookup)).toThrow(SceneEditError);
    expect(() => setPcPart(scene, "cpu", id)).toThrow(SceneEditError);
    expect(() => addPcStorage(removePcStorage(scene, 0), id)).toThrow(SceneEditError);
  });

  it("aceita o id no limite de 64 caracteres", () => {
    const id = "a".repeat(64);
    expect(expectValid(setSlotItem(scene, "mouse", id)).itens.find((item) => item.slot === "mouse")).toEqual({
      slot: "mouse",
      produto_id: id,
    });
  });
});

describe("chamadas vindas de JS sem tipos", () => {
  const scene = sceneWith([
    { slot: "pc", produto_id: "gabinete-a", config: {} },
    { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
  ]);
  const loose = <T>(value: unknown) => value as T;

  it("valor que não é texto vira SceneEditError", () => {
    expect(() => setSlotItem(scene, "mouse", loose(42))).toThrow(SceneEditError);
    expect(() => setPcPart(scene, "cpu", loose({}))).toThrow(SceneEditError);
    expect(() => addExtra(scene, { id: loose(null), categoria: "lamp" }, lookup)).toThrow(
      SceneEditError,
    );
    expect(() => addExtra(scene, loose(null), lookup)).toThrow(SceneEditError);
    expect(() => setWallColor(scene, loose(0xffffff))).toThrow(SceneEditError);
    expect(() => setWallColor(scene, loose({ toString: () => "#ffffff" }))).toThrow(SceneEditError);
  });

  it("slot ou peça fora da lista vira SceneEditError", () => {
    expect(() => setSlotItem(scene, loose("extra"), "luminaria")).toThrow(SceneEditError);
    const comExtra = sceneWith([{ slot: "extra", produto_id: "luminaria" }]);
    expect(() => removeSlotItem(comExtra, loose("extra"))).toThrow(SceneEditError);
    expect(() => setSlotColor(scene, loose("monitor"), "#000000")).toThrow(SceneEditError);
    expect(() => setPcPart(scene, loose("armazenamento"), "ssd")).toThrow(SceneEditError);
  });
});

describe("suporte do monitor (T82)", () => {
  const twoMonitors = () =>
    sceneWith([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato" },
    ]);

  it("braço grava o suporte em todos os monitores; pé tira o campo e a cena volta a ser a antiga", () => {
    const before = twoMonitors();
    const armed = expectValid(setMonitorStand(before, "braco"));
    expect(armed.itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", suporte: "braco" },
      { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato", suporte: "braco" },
    ]);
    const back = expectValid(setMonitorStand(armed, "pe"));
    expect(back).toEqual(before);
    expect(back.itens.some((item) => "suporte" in item)).toBe(false);
  });

  it("repetir o suporte não muda nada; sem monitor ou com valor inválido, avisa", () => {
    const before = twoMonitors();
    expect(setMonitorStand(before, "pe")).toBe(before);
    const armed = setMonitorStand(before, "braco");
    expect(setMonitorStand(armed, "braco")).toBe(armed);
    expect(() => setMonitorStand(sceneWith([]), "braco")).toThrow(SceneEditError);
    expect(() => setMonitorStand(before, "parede" as never)).toThrow(SceneEditError);
  });

  it("um \"pe\" explícito (link feito à mão) também sai com o pé", () => {
    const scene = sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", suporte: "pe" }]);
    expect(setMonitorStand(scene, "pe").itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
    ]);
  });

  it("o segundo monitor herda o suporte do primeiro", () => {
    const armed = setMonitorStand(sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" }]), "braco");
    expect(expectValid(addSecondMonitor(armed)).itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "retrato", suporte: "braco" },
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", suporte: "braco" },
    ]);
    const onStand = addSecondMonitor(sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }]));
    expect(onStand.itens.some((item) => "suporte" in item)).toBe(false);
  });

  it("trocar o produto mantém o suporte e a orientação, pelo slot e pelo índice", () => {
    const armed = setMonitorStand(twoMonitors(), "braco");
    expect(expectValid(setSlotItem(armed, "monitor", "monitor-c")).itens[0]).toEqual({
      slot: "monitor",
      produto_id: "monitor-c",
      orientacao: "paisagem",
      suporte: "braco",
    });
    expect(expectValid(setMonitorProduct(armed, 1, "monitor-c")).itens[1]).toEqual({
      slot: "monitor",
      produto_id: "monitor-c",
      orientacao: "retrato",
      suporte: "braco",
    });
  });

  it("o braço não se escolhe no painel: a categoria não tem lugar na cena", () => {
    expect(() => placementOf("monitor_arm")).toThrow(SceneEditError);
  });
});

describe("luz colorida do quarto", () => {
  const ROXO = "#9050ff";
  const lit = (intensidade = 0.4) => frozen({ ...createEmptyScene(), ambiente: { cor: ROXO, intensidade } });

  it("a primeira cor liga a luz com a intensidade padrão; trocar a cor mantém a intensidade", () => {
    const scene = expectValid(setRoomLightColor(frozen(createEmptyScene()), "#9050FF"));
    expect(scene.ambiente).toEqual({ cor: ROXO, intensidade: DEFAULT_ROOM_LIGHT_INTENSITY });
    expect(expectValid(setRoomLightColor(lit(0.4), "#3d6bff")).ambiente).toEqual({
      cor: "#3d6bff",
      intensidade: 0.4,
    });
  });

  it("muda a intensidade, de 0 a 1, sem mexer na cor", () => {
    expect(expectValid(setRoomLightIntensity(lit(), 0)).ambiente).toEqual({ cor: ROXO, intensidade: 0 });
    expect(expectValid(setRoomLightIntensity(lit(), 1)).ambiente).toEqual({ cor: ROXO, intensidade: 1 });
  });

  it("sem luz colorida tira o campo inteiro: a cena volta a ser como antes", () => {
    const scene = expectValid(removeRoomLight(lit()));
    expect(Object.hasOwn(scene, "ambiente")).toBe(false);
    expect(scene).toEqual(createEmptyScene());
  });

  it("repetir o valor atual devolve a mesma cena", () => {
    const scene = lit(0.4);
    expect(setRoomLightColor(scene, "#9050FF")).toBe(scene);
    expect(setRoomLightIntensity(scene, 0.4)).toBe(scene);
    const dark = frozen(createEmptyScene());
    expect(removeRoomLight(dark)).toBe(dark);
  });

  it.each([-0.01, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("recusa a intensidade %j", (intensidade) => {
    expect(() => setRoomLightIntensity(lit(), intensidade)).toThrow(
      "intensidade da luz do quarto inválida: use um número de 0 a 1",
    );
  });

  it("recusa intensidade sem cor escolhida e cor fora do formato", () => {
    expect(() => setRoomLightIntensity(frozen(createEmptyScene()), 0.5)).toThrow(SceneEditError);
    expect(() => setRoomLightColor(lit(), "roxo")).toThrow(SceneEditError);
    expect(() => setRoomLightIntensity(lit(), "0.5" as unknown as number)).toThrow(SceneEditError);
  });
});

describe("fitas de LED", () => {
  const MONITOR = { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" } as const;
  const withMonitor = (fitas?: Scene["fitas"]) =>
    frozen({ ...createEmptyScene(), ...(fitas ? { fitas } : {}), itens: [MONITOR] });

  it("liga cada lugar e junta os dois no mesmo campo", () => {
    const desk = expectValid(setLedStrip(withMonitor(), "mesa", true));
    expect(desk.fitas).toEqual({ mesa: true });
    expect(expectValid(setLedStrip(desk, "monitor", true)).fitas).toEqual({ mesa: true, monitor: true });
  });

  it("apagar a última tira o campo, com a cor junto: a cena volta a ser como antes", () => {
    const scene = expectValid(setLedStrip(withMonitor({ mesa: true, cor: "#ff4fa8" }), "mesa", false));
    expect(Object.hasOwn(scene, "fitas")).toBe(false);
    expect(scene).toEqual(withMonitor());
    expect(expectValid(setLedStrip(withMonitor({ mesa: true, monitor: true }), "mesa", false)).fitas).toEqual({
      monitor: true,
    });
  });

  it("a fita atrás do monitor só liga com monitor; acesa sem ele, ainda apaga", () => {
    expect(() => setLedStrip(frozen(createEmptyScene()), "monitor", true)).toThrow(
      "a cena está sem monitor: escolha um monitor antes da fita atrás dele",
    );
    const orphan = frozen({ ...createEmptyScene(), fitas: { monitor: true } });
    expect(Object.hasOwn(expectValid(setLedStrip(orphan, "monitor", false)), "fitas")).toBe(false);
  });

  it("cor própria normalizada; seguir a luz do quarto tira só a cor", () => {
    const colored = expectValid(setLedStripColor(withMonitor({ monitor: true }), "#2CC8E8"));
    expect(colored.fitas).toEqual({ monitor: true, cor: "#2cc8e8" });
    expect(expectValid(followRoomLightWithStrips(colored)).fitas).toEqual({ monitor: true });
  });

  it("repetir o estado atual devolve a mesma cena", () => {
    const scene = withMonitor({ mesa: true, cor: "#2cc8e8" });
    expect(setLedStrip(scene, "mesa", true)).toBe(scene);
    expect(setLedStrip(scene, "monitor", false)).toBe(scene);
    expect(setLedStripColor(scene, "#2CC8E8")).toBe(scene);
    const plain = withMonitor({ mesa: true });
    expect(followRoomLightWithStrips(plain)).toBe(plain);
    const dark = withMonitor();
    expect(followRoomLightWithStrips(dark)).toBe(dark);
    expect(setLedStrip(dark, "mesa", false)).toBe(dark);
  });

  it("recusa lugar desconhecido, estado que não é sim ou não, cor fora do formato e cor sem fita acesa", () => {
    expect(() => setLedStrip(withMonitor(), "prateleira" as never, true)).toThrow(SceneEditError);
    expect(() => setLedStrip(withMonitor(), "mesa", "sim" as never)).toThrow(SceneEditError);
    expect(() => setLedStripColor(withMonitor({ mesa: true }), "rosa")).toThrow(SceneEditError);
    expect(() => setLedStripColor(withMonitor(), "#ff4fa8")).toThrow(
      "a cena está sem fitas de LED: ligue uma fita antes de escolher a cor",
    );
    expect(() => setLedStripColor(frozen({ ...createEmptyScene(), fitas: { mesa: false } }), "#ff4fa8")).toThrow(
      SceneEditError,
    );
  });
});

describe("papel de parede do monitor (T88)", () => {
  const twoMonitors = () =>
    sceneWith([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato" },
    ]);

  it("cada monitor guarda o seu; \"Padrão\" (null) tira o campo e a cena volta a ser a antiga", () => {
    const before = twoMonitors();
    const forest = expectValid(setMonitorWallpaper(before, 0, "floresta"));
    const both = expectValid(setMonitorWallpaper(forest, 1, "galaxia"));
    expect(both.itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", papel_de_parede: "floresta" },
      { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato", papel_de_parede: "galaxia" },
    ]);
    const back = expectValid(setMonitorWallpaper(setMonitorWallpaper(both, 0, null), 1, null));
    expect(back).toEqual(before);
    expect(back.itens.some((item) => "papel_de_parede" in item)).toBe(false);
  });

  it("repetir o papel não muda nada; sem o monitor ou com tema inválido, avisa", () => {
    const before = twoMonitors();
    expect(setMonitorWallpaper(before, 0, null)).toBe(before);
    const dark = setMonitorWallpaper(before, 0, "escuro");
    expect(setMonitorWallpaper(dark, 0, "escuro")).toBe(dark);
    expect(() => setMonitorWallpaper(sceneWith([]), 0, "jogo")).toThrow(SceneEditError);
    expect(() => setMonitorWallpaper(dark, 0, "neve" as never)).toThrow(SceneEditError);
  });

  it("trocar a peça mantém o papel; o segundo monitor começa com o papel do primeiro", () => {
    const single = setMonitorWallpaper(
      sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" }]),
      0,
      "jogo",
    );
    expect(setMonitorProduct(single, 0, "monitor-c").itens).toEqual([
      { slot: "monitor", produto_id: "monitor-c", orientacao: "retrato", papel_de_parede: "jogo" },
    ]);
    expect(setSlotItem(single, "monitor", "monitor-d").itens).toEqual([
      { slot: "monitor", produto_id: "monitor-d", orientacao: "retrato", papel_de_parede: "jogo" },
    ]);
    expect(expectValid(addSecondMonitor(single)).itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "retrato", papel_de_parede: "jogo" },
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", papel_de_parede: "jogo" },
    ]);
    const plain = addSecondMonitor(sceneWith([{ slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }]));
    expect(plain.itens.some((item) => "papel_de_parede" in item)).toBe(false);
  });
});

describe("setPcPosition", () => {
  const pc: Scene["itens"][number] = { slot: "pc", produto_id: "gabinete", config: { gpu: "rtx" } };

  it("grava a posição e null volta ao automático, sem o campo", () => {
    const scene = sceneWith([pc]);
    const left = setPcPosition(scene, "mesa_esquerda");
    expect(left.itens[0]).toEqual({ ...pc, posicao: "mesa_esquerda" });
    const floor = setPcPosition(frozen(left), "chao");
    expect(floor.itens[0]).toEqual({ ...pc, posicao: "chao" });
    const auto = setPcPosition(frozen(floor), null);
    expect(auto.itens[0]).toEqual(pc);
    expect(Object.hasOwn(auto.itens[0]!, "posicao")).toBe(false);
  });

  it("a mesma posição devolve a mesma cena", () => {
    const scene = sceneWith([pc]);
    expect(setPcPosition(scene, null)).toBe(scene);
    const right = frozen(setPcPosition(scene, "mesa_direita"));
    expect(setPcPosition(right, "mesa_direita")).toBe(right);
  });

  it("pede o gabinete e recusa posição desconhecida", () => {
    expect(() => setPcPosition(sceneWith([]), "chao")).toThrow("escolha o gabinete antes de configurar o PC");
    expect(() => setPcPosition(sceneWith([pc]), "mesa" as never)).toThrow(SceneEditError);
  });

  it("trocar o gabinete mantém a posição; tirar o PC leva junto", () => {
    const scene = frozen(setPcPosition(sceneWith([pc]), "mesa_esquerda"));
    expect(setSlotItem(scene, "pc", "outro-gabinete").itens[0]).toEqual({
      slot: "pc",
      produto_id: "outro-gabinete",
      config: { gpu: "rtx" },
      posicao: "mesa_esquerda",
    });
    expect(removeSlotItem(scene, "pc").itens).toEqual([]);
  });
});

describe("setPcRgb", () => {
  const pc: Scene["itens"][number] = { slot: "pc", produto_id: "gabinete", config: { gpu: "rtx", cor: "#ffffff" } };

  it("grava a cor em minúsculas, \"ambiente\" segue a luz do quarto e null volta ao padrão, sem o campo", () => {
    const red = expectValid(setPcRgb(frozen(sceneWith([pc])), "#FF3D3D"));
    expect(red.itens[0]).toEqual({ ...pc, config: { ...pc.config, rgb: "#ff3d3d" } });
    const room = expectValid(setPcRgb(frozen(red), "ambiente"));
    expect(room.itens[0]).toEqual({ ...pc, config: { ...pc.config, rgb: "ambiente" } });
    const standard = expectValid(setPcRgb(frozen(room), null));
    expect(standard.itens[0]).toEqual(pc);
    expect(standard.itens[0]?.slot === "pc" && Object.hasOwn(standard.itens[0].config, "rgb")).toBe(false);
  });

  it("a mesma escolha devolve a mesma cena", () => {
    const scene = frozen(sceneWith([pc]));
    expect(setPcRgb(scene, null)).toBe(scene);
    const red = frozen(setPcRgb(scene, "#ff3d3d"));
    expect(setPcRgb(red, "#FF3D3D")).toBe(red);
    const room = frozen(setPcRgb(scene, "ambiente"));
    expect(setPcRgb(room, "ambiente")).toBe(room);
  });

  it("pede o gabinete e recusa cor inválida", () => {
    expect(() => setPcRgb(sceneWith([]), "#ff3d3d")).toThrow("escolha o gabinete antes de configurar o PC");
    for (const rgb of ["vermelho", "#f00", "AMBIENTE", ""]) {
      expect(() => setPcRgb(sceneWith([pc]), rgb)).toThrow(SceneEditError);
    }
  });

  it("trocar o gabinete mantém a cor do RGB (a do gabinete volta à original); tirar o PC leva junto", () => {
    const scene = frozen(setPcRgb(sceneWith([pc]), "ambiente"));
    expect(setSlotItem(scene, "pc", "outro-gabinete").itens[0]).toEqual({
      slot: "pc",
      produto_id: "outro-gabinete",
      config: { gpu: "rtx", rgb: "ambiente" },
    });
    expect(removeSlotItem(scene, "pc").itens).toEqual([]);
  });
});

describe("setDrawerSide", () => {
  const drawers = (): Scene => frozen(setDeskModel(sceneWith([]), "desk_120_drawers"));

  it("direita grava o campo e esquerda o tira", () => {
    const right = setDrawerSide(drawers(), "direita");
    expect(right.mesa).toEqual({ ...drawers().mesa, gaveteiro: "direita" });
    const left = setDrawerSide(frozen(right), "esquerda");
    expect(left.mesa).toEqual(drawers().mesa);
    expect(Object.hasOwn(left.mesa, "gaveteiro")).toBe(false);
  });

  it("o mesmo lado devolve a mesma cena", () => {
    const scene = drawers();
    expect(setDrawerSide(scene, "esquerda")).toBe(scene);
    const right = frozen(setDrawerSide(scene, "direita"));
    expect(setDrawerSide(right, "direita")).toBe(right);
  });

  it("só a mesa com gaveteiro vai para a direita; trocar de mesa guarda a escolha", () => {
    expect(() => setDrawerSide(sceneWith([]), "direita")).toThrow("só a mesa com gaveteiro escolhe o lado dele");
    expect(() => setDrawerSide(drawers(), "meio" as never)).toThrow(SceneEditError);
    const right = frozen(setDrawerSide(drawers(), "direita"));
    const other = frozen(setDeskModel(right, "desk_140"));
    expect(other.mesa.gaveteiro).toBe("direita");
    expect(setDrawerSide(other, "esquerda").mesa).toEqual({ modelo: "desk_140", cor: right.mesa.cor });
  });
});

describe("prateleira e painel hexagonal", () => {
  const empty = createEmptyScene();

  it("põe e tira a prateleira; tirar leva o painel, as cores e a fita dela, e a cena volta igual", () => {
    const shelf = expectValid(setWallShelf(empty, true));
    expect(shelf.prateleira).toEqual({});
    expect(setWallShelf(shelf, true)).toBe(shelf);
    const full = expectValid(
      setLedStrip(setHexPanelColor(setHexPanel(setWallShelfColor(shelf, "#1E1F24"), true), "#FF4FA8"), "prateleira", true),
    );
    expect(full.prateleira).toEqual({ cor: "#1e1f24", painel: true, cor_painel: "#ff4fa8" });
    expect(full.fitas).toEqual({ prateleira: true });
    expect(expectValid(setWallShelf(full, false))).toEqual(empty);
    const withDesk = setLedStrip(full, "mesa", true);
    expect(setWallShelf(withDesk, false).fitas).toEqual({ mesa: true });
    expect(setWallShelf(empty, false)).toBe(empty);
  });

  it("a fita da prateleira, a cor e o painel pedem a prateleira; a cor do painel pede o painel", () => {
    expect(() => setLedStrip(empty, "prateleira", true)).toThrow(
      "a cena está sem prateleira: ponha a prateleira antes da fita na borda dela",
    );
    expect(() => setWallShelfColor(empty, "#ffffff")).toThrow(SceneEditError);
    expect(() => setHexPanel(empty, true)).toThrow("a cena está sem prateleira: ponha a prateleira antes");
    expect(() => setHexPanelColor(setWallShelf(empty, true), "#ffffff")).toThrow(
      "a cena está sem o painel hexagonal: ligue o painel antes de escolher a cor",
    );
    expect(() => setWallShelf(empty, "sim" as unknown as boolean)).toThrow(SceneEditError);
    expect(() => setWallShelfColor(setWallShelf(empty, true), "branco")).toThrow(SceneEditError);
  });

  it("cor original, apagar o painel e seguir a luz do quarto tiram os campos", () => {
    const lit = setHexPanelColor(setHexPanel(setWallShelfColor(setWallShelf(empty, true), "#1e1f24"), true), "#ff4fa8");
    expect(resetWallShelfColor(lit).prateleira).toEqual({ painel: true, cor_painel: "#ff4fa8" });
    expect(followRoomLightWithHexPanel(lit).prateleira).toEqual({ cor: "#1e1f24", painel: true });
    expect(expectValid(setHexPanel(lit, false)).prateleira).toEqual({ cor: "#1e1f24" });
    const plain = setWallShelf(empty, true);
    expect(resetWallShelfColor(plain)).toBe(plain);
    expect(followRoomLightWithHexPanel(plain)).toBe(plain);
    expect(setHexPanel(plain, false)).toBe(plain);
  });
});
