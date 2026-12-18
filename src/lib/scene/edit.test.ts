import { describe, expect, it } from "vitest";
import { EXTRA_CATEGORY_IDS } from "../pieces/categories";
import { EXTRA_TYPE_INFO, EXTRA_TYPES, MONITOR_FORMATS, MONITOR_SIZES } from "../pieces/options";
import {
  addExtra,
  addSecondMonitor,
  addSlotItem,
  defaultItem,
  EXTRA_PLACEMENTS,
  extraRule,
  extraSurface,
  extraSurfaceOf,
  followRoomLightWithHexPanel,
  followRoomLightWithStrips,
  nextExtraId,
  removeExtra,
  removeMonitor,
  removeRoomLight,
  removeSlotItem,
  resetWallShelfColor,
  SceneEditError,
  setCaseFans,
  setCaseSide,
  setCaseSize,
  setCaseStyle,
  setChairType,
  setDeskColor,
  setDeskmatSize,
  setDeskModel,
  setDrawerSide,
  setExtraColor,
  setExtraSurface,
  setExtraVariant,
  setGpu,
  setGpuColor,
  setGpuFans,
  setHexPanel,
  setHexPanelColor,
  setKeyboardFormat,
  setLedStrip,
  setLedStripColor,
  setMonitorColor,
  setMonitorFormat,
  setMonitorOrientation,
  setMonitorSize,
  setMonitorStand,
  setMonitorWallpaper,
  setPcPosition,
  setPcRgb,
  setRoomLightColor,
  setRoomLightIntensity,
  setSlotColor,
  setWallColor,
  setWallShelf,
  setWallShelfColor,
  setSceneLight,
  setSecondMonitorSide,
} from "./edit";
import type { DeskModelId } from "./desks";
import { createEmptyScene, DEFAULT_ROOM_LIGHT_INTENSITY, parseScene, type Scene, type SceneItem } from "./schema";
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

/** Os extras da cena como "tipo" ou "tipo:variante", na ordem. */
const extraTypes = (scene: Scene) =>
  scene.itens.flatMap((item) => (item.slot === "extra" ? [item.variante ? `${item.tipo}:${item.variante}` : item.tipo] : []));

/** Um monitor plano nas polegadas e na orientação. */
const plano = (tamanho: 24 | 27 | 32, orientacao: "paisagem" | "retrato" = "paisagem") =>
  ({ slot: "monitor", formato: "plano", tamanho, orientacao }) as const;

describe("regras de lugar dos extras", () => {
  it("cada categoria de extra tem a regra dela, e só elas", () => {
    expect(Object.keys(EXTRA_PLACEMENTS).sort()).toEqual([...EXTRA_CATEGORY_IDS].sort());
  });

  it("cada tipo de extra, em cada variante, tem a padrão entre as permitidas", () => {
    for (const tipo of EXTRA_TYPES) {
      for (const { id } of EXTRA_TYPE_INFO[tipo].variants) {
        const rule = extraRule({ tipo, variante: id });
        expect(rule.permitidas, `${tipo} ${id}`).toContain(rule.padrao);
      }
    }
  });

  it("diz onde cada extra entra sem escolha", () => {
    expect(extraRule({ tipo: "luminaria" }).padrao).toBe("mesa");
    expect(extraRule({ tipo: "headset" }).padrao).toBe("mesa");
    expect(extraRule({ tipo: "planta" }).padrao).toBe("chao");
    expect(extraRule({ tipo: "poster" }).padrao).toBe("parede");
    expect(extraRule({ tipo: "planta", variante: "cacto" })).toMatchObject({ padrao: "mesa", permitidas: ["mesa", "prateleira"] });
    expect(extraRule({ tipo: "planta", variante: "pendente" })).toMatchObject({ padrao: "prateleira", permitidas: ["prateleira"] });
  });

  it("sem o campo (ou com um que a regra não aceita), vale a padrão", () => {
    expect(extraSurfaceOf("plant", undefined)).toBe("chao");
    expect(extraSurfaceOf("plant", "mesa")).toBe("mesa");
    expect(extraSurfaceOf("poster", "mesa")).toBe("parede");
    expect(extraSurface({ tipo: "planta", variante: "pendente", superficie: "chao" })).toBe("prateleira");
  });
});

describe("item de um slot", () => {
  it("\"Adicionar\" põe a peça padrão de cada slot, e a cena segue válida", () => {
    let scene = frozen(createEmptyScene());
    for (const slot of ["pc", "monitor", "teclado", "mouse", "tapete", "cadeira"] as const) {
      scene = addSlotItem(scene, slot);
    }
    expect(expectValid(scene).itens).toEqual([
      { slot: "pc", tamanho: "medio", rgb: "ambiente", placa_de_video: { ventoinhas: 2 } },
      plano(27),
      { slot: "teclado", formato: "full" },
      { slot: "mouse" },
      { slot: "tapete", tamanho: "90x40" },
      { slot: "cadeira", tipo: "gamer" },
    ]);
  });

  it("com o slot ocupado, \"Adicionar\" não muda nada (nem a cor)", () => {
    const scene = sceneWith([{ slot: "teclado", formato: "60", cor: "#00ff00" }]);
    expect(addSlotItem(scene, "teclado")).toBe(scene);
  });

  it("remove o item do slot; remover o que não existe não muda nada", () => {
    const scene = sceneWith([{ slot: "teclado", formato: "tkl" }, { slot: "mouse" }]);
    expect(expectValid(removeSlotItem(scene, "teclado")).itens).toEqual([{ slot: "mouse" }]);
    expect(removeSlotItem(scene, "cadeira")).toBe(scene);
  });

  it("os dois monitores saem juntos pelo slot", () => {
    const scene = sceneWith([plano(27), plano(24, "retrato"), { slot: "mouse" }]);
    expect(expectValid(removeSlotItem(scene, "monitor")).itens).toEqual([{ slot: "mouse" }]);
  });

  it("o item padrão de cada slot passa no schema", () => {
    for (const slot of ["pc", "monitor", "teclado", "mouse", "tapete", "cadeira"] as const) {
      expectValid(sceneWith([defaultItem(slot)]));
    }
  });
});

describe("gabinete", () => {
  const pc = (fields: Partial<Extract<SceneItem, { slot: "pc" }>> = {}): Scene =>
    sceneWith([{ slot: "pc", tamanho: "medio", ...fields }]);
  const pcOf = (scene: Scene) => scene.itens.find((item) => item.slot === "pc");

  it("o estilo da torre média; o clássico tira o campo", () => {
    const glass = expectValid(setCaseStyle(pc(), "vidro"));
    expect(pcOf(glass)).toEqual({ slot: "pc", tamanho: "medio", estilo: "vidro" });
    expect(pcOf(expectValid(setCaseStyle(glass, "classico")))).toEqual({ slot: "pc", tamanho: "medio" });
    expect(setCaseStyle(glass, "vidro")).toBe(glass);
    const plain = pc();
    expect(setCaseStyle(plain, "classico")).toBe(plain);
  });

  it("fora da torre média, o estilo não existe e sai ao trocar o tamanho", () => {
    expect(() => setCaseStyle(pc({ tamanho: "mini" }), "vidro")).toThrow("o estilo só existe na torre média");
    const scene = pc({ estilo: "madeira", cor: "#8b5a2b", rgb: "#ff3d3d" });
    expect(pcOf(expectValid(setCaseSize(scene, "compacto")))).toEqual({
      slot: "pc",
      tamanho: "compacto",
      cor: "#8b5a2b",
      rgb: "#ff3d3d",
    });
    expect(setCaseSize(scene, "medio")).toBe(scene);
  });

  it("a lateral: fechada grava o campo, vidro o tira; o panorâmico só tem vidro", () => {
    const closed = expectValid(setCaseSide(pc(), "fechada"));
    expect(pcOf(closed)).toEqual({ slot: "pc", tamanho: "medio", lateral: "fechada" });
    expect(pcOf(setCaseSide(closed, "vidro"))).toEqual({ slot: "pc", tamanho: "medio" });
    expect(setCaseSide(closed, "fechada")).toBe(closed);
    const panoramic = pc({ estilo: "panoramico" });
    expect(setCaseSide(panoramic, "vidro")).toBe(panoramic);
    expect(() => setCaseSide(panoramic, "fechada")).toThrow("o panorâmico só tem a lateral de vidro");
    // Ir para o panorâmico com a lateral fechada: a lateral sai.
    expect(pcOf(expectValid(setCaseStyle(closed, "panoramico")))).toEqual({ slot: "pc", tamanho: "medio", estilo: "panoramico" });
  });

  it("as ventoinhas da frente: 0 a 3, a padrão (3) tira o campo; só nos gabinetes que as mostram", () => {
    const glass = pc({ estilo: "vidro" });
    const one = expectValid(setCaseFans(glass, 1));
    expect(pcOf(one)).toEqual({ slot: "pc", tamanho: "medio", estilo: "vidro", ventoinhas: 1 });
    expect(pcOf(setCaseFans(one, 3))).toEqual({ slot: "pc", tamanho: "medio", estilo: "vidro" });
    expect(setCaseFans(glass, 3)).toBe(glass);
    expect(pcOf(expectValid(setCaseFans(pc({ tamanho: "grande" }), 0)))).toEqual({ slot: "pc", tamanho: "grande", ventoinhas: 0 });
    expect(() => setCaseFans(pc(), 2)).toThrow("este gabinete não tem ventoinhas à mostra");
    expect(() => setCaseFans(glass, 4 as never)).toThrow(SceneEditError);
    // Para um gabinete sem ventoinhas à mostra, a escolha sai.
    expect(pcOf(expectValid(setCaseStyle(one, "malha")))).toEqual({ slot: "pc", tamanho: "medio", estilo: "malha" });
  });

  it("sem gabinete, as opções dele pedem o gabinete; valores fora da lista são recusados", () => {
    const empty = sceneWith([]);
    for (const run of [
      () => setCaseSize(empty, "mini"),
      () => setCaseStyle(empty, "vidro"),
      () => setCaseSide(empty, "fechada"),
      () => setCaseFans(empty, 2),
      () => setGpu(empty, true),
    ]) {
      expect(run).toThrow("ponha o gabinete antes de configurar o PC");
    }
    expect(() => setCaseSize(pc(), "enorme" as never)).toThrow(SceneEditError);
    expect(() => setCaseStyle(pc(), "neon" as never)).toThrow(SceneEditError);
    expect(() => setCaseSide(pc(), "aberta" as never)).toThrow(SceneEditError);
  });
});

describe("placa de vídeo", () => {
  const pc = sceneWith([{ slot: "pc", tamanho: "medio", cor: "#ffffff" }]);
  const gpuOf = (scene: Scene) => {
    const item = scene.itens.find((candidate) => candidate.slot === "pc");
    return item?.slot === "pc" ? item.placa_de_video : undefined;
  };

  it("põe a placa com 2 ventoinhas, troca para 1 e 3, pinta e tira (a cor vai junto)", () => {
    const on = expectValid(setGpu(pc, true));
    expect(gpuOf(on)).toEqual({ ventoinhas: 2 });
    expect(gpuOf(expectValid(setGpuFans(on, 1)))).toEqual({ ventoinhas: 1 });
    const three = expectValid(setGpuFans(on, 3));
    expect(gpuOf(three)).toEqual({ ventoinhas: 3 });
    const white = expectValid(setGpuColor(three, "#FFFFFF"));
    expect(gpuOf(white)).toEqual({ ventoinhas: 3, cor: "#ffffff" });
    expect(gpuOf(setGpuColor(white, null))).toEqual({ ventoinhas: 3 });
    expect(expectValid(setGpu(white, false))).toEqual(pc);
  });

  it("as ventoinhas tiram a turbina", () => {
    const blower = sceneWith([{ slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 1, turbina: true } }]);
    expect(gpuOf(expectValid(setGpuFans(blower, 1)))).toEqual({ ventoinhas: 1 });
    expect(gpuOf(expectValid(setGpuFans(blower, 3)))).toEqual({ ventoinhas: 3 });
  });

  it("repetir o estado devolve a mesma cena", () => {
    expect(setGpu(pc, false)).toBe(pc);
    const on = frozen(setGpu(pc, true));
    expect(setGpu(on, true)).toBe(on);
    expect(setGpuFans(on, 2)).toBe(on);
    expect(setGpuColor(on, null)).toBe(on);
  });

  it("sem placa, as opções dela pedem a placa; valores fora da lista são recusados", () => {
    expect(() => setGpuFans(pc, 2)).toThrow("o PC está sem placa de vídeo: ponha a placa antes");
    expect(() => setGpuColor(pc, "#ffffff")).toThrow(SceneEditError);
    const on = setGpu(pc, true);
    expect(() => setGpuFans(on, 4 as never)).toThrow(SceneEditError);
    expect(() => setGpuColor(on, "branco")).toThrow(SceneEditError);
    expect(() => setGpu(pc, "sim" as never)).toThrow(SceneEditError);
  });

  it("trocar o tamanho ou o estilo do gabinete mantém a placa", () => {
    const on = setGpu(pc, true);
    expect(gpuOf(setCaseSize(on, "compacto"))).toEqual({ ventoinhas: 2 });
    expect(gpuOf(setCaseStyle(on, "panoramico"))).toEqual({ ventoinhas: 2 });
  });
});

describe("monitores", () => {
  const one = sceneWith([plano(27, "retrato")]);

  it("o segundo entra logo depois do principal, como cópia em paisagem (formato, polegadas e cor)", () => {
    const scene = sceneWith([{ ...plano(32, "retrato"), cor: "#ffffff" }, { slot: "mouse" }]);
    const two = expectValid(addSecondMonitor(scene));
    expect(two.itens).toEqual([
      { ...plano(32, "retrato"), cor: "#ffffff" },
      { ...plano(32), cor: "#ffffff" },
      { slot: "mouse" },
    ]);
    expect(addSecondMonitor(two)).toBe(two);
    expect(() => addSecondMonitor(frozen(createEmptyScene()))).toThrow(SceneEditError);
  });

  it("o formato: as polegadas ficam se o formato novo as tem; senão, as padrão dele", () => {
    const curved = expectValid(setMonitorFormat(sceneWith([plano(32)]), 0, "curvo"));
    expect(curved.itens).toEqual([{ slot: "monitor", formato: "curvo", tamanho: 32, orientacao: "paisagem" }]);
    const wide = expectValid(setMonitorFormat(curved, 0, "ultrawide_curvo"));
    expect(wide.itens).toEqual([{ slot: "monitor", formato: "ultrawide_curvo", tamanho: 34, orientacao: "paisagem" }]);
    expect(setMonitorFormat(wide, 0, "ultrawide_curvo")).toBe(wide);
  });

  it("fora do plano, o retrato volta para paisagem; o plano guarda o retrato", () => {
    for (const formato of MONITOR_FORMATS.filter((candidate) => candidate !== "plano")) {
      const next = expectValid(setMonitorFormat(one, 0, formato));
      expect(next.itens[0]).toMatchObject({ formato, orientacao: "paisagem" });
      expect(() => setMonitorOrientation(next, 0, "retrato")).toThrow("só o monitor plano fica em retrato");
    }
    expect(expectValid(setMonitorSize(one, 0, 24)).itens).toEqual([plano(24, "retrato")]);
  });

  it("sem monitor, o formato põe o principal nas polegadas padrão; o segundo precisa existir", () => {
    const empty = frozen(createEmptyScene());
    expect(expectValid(setMonitorFormat(empty, 0, "superwide_curvo")).itens).toEqual([
      { slot: "monitor", formato: "superwide_curvo", tamanho: 49, orientacao: "paisagem" },
    ]);
    expect(() => setMonitorFormat(empty, 1, "plano")).toThrow("adicione o segundo monitor antes de escolher o formato dele");
    expect(() => setMonitorFormat(one, 0, "oval" as never)).toThrow(SceneEditError);
  });

  it("as polegadas: só as do formato; as mesmas devolvem a mesma cena", () => {
    for (const formato of MONITOR_FORMATS) {
      const scene = frozen(setMonitorFormat(sceneWith([]), 0, formato));
      for (const tamanho of MONITOR_SIZES[formato]) {
        expectValid(setMonitorSize(scene, 0, tamanho));
      }
    }
    expect(setMonitorSize(one, 0, 27)).toBe(one);
    expect(() => setMonitorSize(one, 0, 34)).toThrow("tamanho inválido para o monitor plano: use 24, 27, 32 polegadas");
    expect(() => setMonitorSize(sceneWith([]), 0, 27)).toThrow("escolha o monitor antes do tamanho");
  });

  it("a cor de cada monitor; null volta à padrão", () => {
    const two = frozen(addSecondMonitor(sceneWith([plano(27)])));
    const white = expectValid(setMonitorColor(two, 1, "#FFFFFF"));
    expect(white.itens).toEqual([plano(27), { ...plano(27), cor: "#ffffff" }]);
    expect(setMonitorColor(white, 1, null).itens).toEqual(two.itens);
    expect(setMonitorColor(two, 0, null)).toBe(two);
    expect(() => setMonitorColor(one, 1, "#ffffff")).toThrow("escolha o monitor antes da cor");
    expect(() => setMonitorColor(one, 0, "branco")).toThrow(SceneEditError);
  });

  it("muda a orientação de um monitor só", () => {
    const two = expectValid(addSecondMonitor(one));
    const next = expectValid(setMonitorOrientation(two, 1, "retrato"));
    expect(next.itens).toEqual([plano(27, "retrato"), plano(27, "retrato")]);
    expect(setMonitorOrientation(next, 1, "retrato")).toBe(next);
    expect(() => setMonitorOrientation(next, 0, "deitado" as never)).toThrow(SceneEditError);
    expect(() => setMonitorOrientation(one, 1, "retrato")).toThrow(SceneEditError);
  });

  it("remove um monitor; sem o principal, o segundo passa a ser o principal", () => {
    const two = expectValid(setMonitorSize(expectValid(addSecondMonitor(one)), 1, 24));
    expect(expectValid(removeMonitor(two, 1)).itens).toEqual(one.itens);
    expect(expectValid(removeMonitor(two, 0)).itens).toEqual([plano(24)]);
    expect(removeMonitor(one, 1)).toBe(one);
  });
});

describe("teclado, tapete e cadeira", () => {
  it("o formato do teclado mantém a cor e o apoio de pulso", () => {
    const scene = sceneWith([{ slot: "teclado", formato: "full", cor: "#7b2cbf", apoio_pulso: {} }]);
    expect(expectValid(setKeyboardFormat(scene, "65")).itens).toEqual([
      { slot: "teclado", formato: "65", cor: "#7b2cbf", apoio_pulso: {} },
    ]);
    expect(setKeyboardFormat(scene, "full")).toBe(scene);
    expect(() => setKeyboardFormat(sceneWith([]), "65")).toThrow("ponha um teclado antes do formato");
    expect(() => setKeyboardFormat(scene, "50" as never)).toThrow(SceneEditError);
  });

  it("o tamanho do tapete mantém a cor e o desenho", () => {
    const scene = sceneWith([{ slot: "tapete", tamanho: "90x40", cor: "#c0392b", desenho: "lua_estrelas" }]);
    expect(expectValid(setDeskmatSize(scene, "120x60")).itens).toEqual([
      { slot: "tapete", tamanho: "120x60", cor: "#c0392b", desenho: "lua_estrelas" },
    ]);
    expect(setDeskmatSize(scene, "90x40")).toBe(scene);
    expect(() => setDeskmatSize(sceneWith([]), "25x21")).toThrow("ponha um mousepad ou desk mat antes do tamanho");
    expect(() => setDeskmatSize(scene, "200x100" as never)).toThrow(SceneEditError);
  });

  it("o tipo da cadeira mantém a cor", () => {
    const scene = sceneWith([{ slot: "cadeira", tipo: "gamer", cor: "#d62828" }]);
    expect(expectValid(setChairType(scene, "ergonomica")).itens).toEqual([
      { slot: "cadeira", tipo: "ergonomica", cor: "#d62828" },
    ]);
    expect(setChairType(scene, "gamer")).toBe(scene);
    expect(() => setChairType(sceneWith([]), "gamer")).toThrow("ponha uma cadeira antes do tipo");
    expect(() => setChairType(scene, "banco" as never)).toThrow(SceneEditError);
  });
});

describe("extras", () => {
  it("acrescenta os extras na ordem, sem trocar o da mesma superfície; o mesmo tipo pode repetir", () => {
    let scene = frozen(createEmptyScene());
    scene = addExtra(scene, { tipo: "luminaria" });
    scene = addExtra(scene, { tipo: "headset" });
    scene = addExtra(scene, { tipo: "planta" });
    scene = addExtra(scene, { tipo: "poster" });
    scene = addExtra(scene, { tipo: "luminaria", variante: "cogumelo" });
    expect(extraTypes(expectValid(scene))).toEqual(["luminaria", "headset", "planta", "poster", "luminaria:cogumelo"]);
  });

  it("grava a superfície e a variante só quando não são as padrão", () => {
    let scene = frozen(createEmptyScene());
    scene = addExtra(scene, { tipo: "luminaria", variante: "articulada" }, "mesa");
    scene = addExtra(scene, { tipo: "planta" }, "prateleira");
    scene = addExtra(scene, { tipo: "poster", variante: "a2" });
    expect(expectValid(scene).itens).toEqual([
      { slot: "extra", id: "e1", tipo: "luminaria" },
      { slot: "extra", id: "e2", tipo: "planta", superficie: "prateleira" },
      { slot: "extra", id: "e3", tipo: "poster", variante: "a2" },
    ]);
  });

  it("o extra novo ganha o id seguinte ao maior da cena; trocar a variante ou a superfície mantém o id", () => {
    const scene = sceneWith([
      { slot: "extra", tipo: "planta" },
      { slot: "extra", id: "e7", tipo: "poster" },
      { slot: "extra", id: "abc", tipo: "headset" },
    ]);
    expect(nextExtraId(scene)).toBe("e8");
    expect(nextExtraId(createEmptyScene())).toBe("e1");
    const added = expectValid(addExtra(scene, { tipo: "luminaria" }));
    expect(added.itens[3]).toEqual({ slot: "extra", id: "e8", tipo: "luminaria" });
    expect(expectValid(setExtraVariant(scene, 1, "a2")).itens[1]).toEqual({ slot: "extra", id: "e7", tipo: "poster", variante: "a2" });
    expect(expectValid(setExtraSurface(added, 3, "mesa")).itens[3]).toMatchObject({ id: "e8" });
  });

  it("com um id importado no limite de 16, o novo fica com o menor eN livre e a cena continua válida", () => {
    const scene = sceneWith([
      { slot: "extra", id: "e999999999999999", tipo: "planta" },
      { slot: "extra", id: "e1", tipo: "poster" },
    ]);
    expect(nextExtraId(scene)).toBe("e2");
    expect(expectValid(addExtra(scene, { tipo: "luminaria" })).itens[2]).toMatchObject({ id: "e2" });
  });

  it("recusa superfície que o extra não aceita, tipo desconhecido e variante de outro tipo", () => {
    const scene = frozen(createEmptyScene());
    expect(() => addExtra(scene, { tipo: "poster" }, "mesa")).toThrow(SceneEditError);
    expect(() => addExtra(scene, { tipo: "luminaria" }, "chao")).toThrow(SceneEditError);
    expect(() => addExtra(scene, { tipo: "vaso" as never })).toThrow("tipo de extra inválido");
    expect(() => addExtra(scene, { tipo: "luminaria", variante: "a2" })).toThrow('variante inválida para o extra "luminaria"');
    expect(() => addExtra(scene, { tipo: "headset", variante: "padrao" })).toThrow(SceneEditError);
  });

  it("até 12 extras; o 13º é recusado sem mudar a cena", () => {
    let scene = frozen(createEmptyScene());
    for (let index = 0; index < SLOTS.extra.maxItems; index += 1) {
      scene = addExtra(scene, { tipo: "headset" });
    }
    expect(extraTypes(expectValid(scene))).toHaveLength(12);
    expect(() => addExtra(scene, { tipo: "luminaria" })).toThrow(/12 decorações/);
  });

  it("troca a variante pelo índice e mantém a cor; a padrão tira o campo", () => {
    const scene = sceneWith([{ slot: "extra", tipo: "poster", cor: "#ffffff" }, { slot: "extra", tipo: "planta" }]);
    const a2 = expectValid(setExtraVariant(scene, 0, "a2"));
    expect(a2.itens[0]).toEqual({ slot: "extra", tipo: "poster", variante: "a2", cor: "#ffffff" });
    expect(setExtraVariant(a2, 0, "a2")).toBe(a2);
    expect(expectValid(setExtraVariant(a2, 0, "a3")).itens[0]).toEqual({ slot: "extra", tipo: "poster", cor: "#ffffff" });
    expect(() => setExtraVariant(scene, 0, "pequena")).toThrow(SceneEditError);
    expect(() => setExtraVariant(sceneWith([{ slot: "extra", tipo: "headset" }]), 0, "padrao")).toThrow(
      'o extra "headset" não tem variante',
    );
    expect(() => setExtraVariant(scene, 5, "a2")).toThrow(SceneEditError);
  });

  it("a variante nova leva o extra para a superfície padrão dela, se a atual não serve", () => {
    const onFloor = sceneWith([{ slot: "extra", tipo: "planta" }]);
    expect(expectValid(setExtraVariant(onFloor, 0, "pendente")).itens[0]).toEqual({ slot: "extra", tipo: "planta", variante: "pendente" });
    const onShelf = sceneWith([{ slot: "extra", tipo: "planta", superficie: "prateleira" }]);
    expect(expectValid(setExtraVariant(onShelf, 0, "cacto")).itens[0]).toEqual({
      slot: "extra",
      tipo: "planta",
      variante: "cacto",
      superficie: "prateleira",
    });
  });

  it("leva o extra para outra superfície, no mesmo lugar da lista; a padrão tira o campo", () => {
    const scene = sceneWith([{ slot: "extra", tipo: "planta" }, { slot: "extra", tipo: "luminaria" }]);
    const moved = expectValid(setExtraSurface(scene, 0, "prateleira"));
    expect(moved.itens[0]).toEqual({ slot: "extra", tipo: "planta", superficie: "prateleira" });
    expect(setExtraSurface(moved, 0, "prateleira")).toBe(moved);
    expect(expectValid(setExtraSurface(moved, 0, "chao")).itens[0]).toEqual({ slot: "extra", tipo: "planta" });
    expect(() => setExtraSurface(scene, 0, "parede")).toThrow(SceneEditError);
    expect(() => setExtraSurface(scene, 2, "mesa")).toThrow(SceneEditError);
  });

  it("remove o extra pelo índice; fora da lista, não muda nada", () => {
    const scene = sceneWith([{ slot: "extra", tipo: "luminaria" }, { slot: "extra", tipo: "planta" }]);
    expect(extraTypes(expectValid(removeExtra(scene, 0)))).toEqual(["planta"]);
    expect(removeExtra(scene, 2)).toBe(scene);
    expect(removeExtra(scene, -1)).toBe(scene);
  });
});

describe("cores", () => {
  const scene = sceneWith([
    { slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 3 } },
    { slot: "teclado", formato: "tkl" },
    { slot: "extra", tipo: "luminaria" },
  ]);

  it("pinta o item do slot e normaliza para minúsculas", () => {
    const next = expectValid(setSlotColor(scene, "teclado", "#AABBCC"));
    expect(next.itens[1]).toEqual({ slot: "teclado", formato: "tkl", cor: "#aabbcc" });
  });

  it("no PC a cor é a do gabinete, sem mexer na placa", () => {
    const next = expectValid(setSlotColor(scene, "pc", "#ffffff"));
    expect(next.itens[0]).toEqual({ slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 3 }, cor: "#ffffff" });
    expect(expectValid(setSlotColor(next, "pc", null)).itens[0]).toEqual(scene.itens[0]);
  });

  it("null volta à cor padrão da peça", () => {
    const painted = setSlotColor(scene, "teclado", "#123456");
    expect(expectValid(setSlotColor(painted, "teclado", null)).itens[1]).toEqual({ slot: "teclado", formato: "tkl" });
  });

  it("pinta um extra pelo índice", () => {
    const next = expectValid(setExtraColor(scene, 0, "#00ff00"));
    expect(next.itens[2]).toEqual({ slot: "extra", tipo: "luminaria", cor: "#00ff00" });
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
    let painted = setExtraColor(scene, 0, "#00ff00");
    painted = setSlotColor(painted, "pc", "#ffffff");
    painted = setSlotColor(painted, "teclado", "#aabbcc");
    painted = frozen(setDeskColor(setWallColor(painted, "#101010"), "#202020"));
    expect(setWallColor(painted, "#101010")).toBe(painted);
    expect(setDeskColor(painted, "#202020")).toBe(painted);
    expect(setSlotColor(painted, "teclado", "#AABBCC")).toBe(painted);
    expect(setSlotColor(painted, "pc", "#FFFFFF")).toBe(painted);
    expect(setExtraColor(painted, 0, "#00ff00")).toBe(painted);
    expect(setSlotColor(scene, "teclado", null)).toBe(scene);
    expect(setSlotColor(scene, "pc", null)).toBe(scene);
    expect(setExtraColor(scene, 0, null)).toBe(scene);
  });

  it("recusa cor fora do formato e item que não está na cena", () => {
    expect(() => setSlotColor(scene, "teclado", "red")).toThrow(SceneEditError);
    expect(() => setWallColor(scene, "#fff")).toThrow(SceneEditError);
    expect(() => setSlotColor(scene, "mouse", "#000000")).toThrow(SceneEditError);
    expect(() => setExtraColor(scene, 1, "#000000")).toThrow(SceneEditError);
  });
});

/** O máximo de itens que o editor põe: a soma dos limites do editor (19), abaixo dos 23 do schema. */
const MAX_EDITOR_ITEMS = SLOT_IDS.reduce((total, slot) => total + SLOTS[slot].maxItems, 0);

/** Os slots, dois monitores e 3 extras, um em cada superfície. */
const FULL_SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    { slot: "pc", tamanho: "medio", estilo: "vidro", cor: "#ffffff", placa_de_video: { ventoinhas: 2 } },
    plano(27),
    plano(24, "retrato"),
    { slot: "teclado", formato: "65", cor: "#111111" },
    { slot: "mouse", cor: "#222222" },
    { slot: "tapete", tamanho: "90x40", cor: "#555555" },
    { slot: "cadeira", tipo: "gamer", cor: "#333333" },
    { slot: "extra", tipo: "headset", cor: "#444444" },
    { slot: "extra", tipo: "planta" },
    { slot: "extra", tipo: "poster" },
  ],
};

/** Cópia profunda e congelada: o original fica intacto para comparar. */
function frozenCopy(scene: Scene): Scene {
  return frozen(structuredClone(scene));
}

describe("nenhuma edição muta a entrada e o resultado sempre é válido", () => {
  const edits: [string, (scene: Scene) => Scene][] = [
    ["addSlotItem de slot ocupado", (s) => addSlotItem(s, "mouse")],
    ["removeSlotItem", (s) => removeSlotItem(s, "cadeira")],
    ["removeSlotItem do PC", (s) => removeSlotItem(s, "pc")],
    ["setCaseSize", (s) => setCaseSize(s, "grande")],
    ["setCaseStyle", (s) => setCaseStyle(s, "panoramico")],
    ["setCaseSide", (s) => setCaseSide(s, "fechada")],
    ["setCaseFans", (s) => setCaseFans(s, 0)],
    ["setGpu tira", (s) => setGpu(s, false)],
    ["setGpuFans", (s) => setGpuFans(s, 3)],
    ["setGpuColor", (s) => setGpuColor(s, "#ABCDEF")],
    ["setMonitorFormat", (s) => setMonitorFormat(s, 1, "ultrawide_plano")],
    ["setMonitorSize", (s) => setMonitorSize(s, 0, 32)],
    ["setMonitorColor", (s) => setMonitorColor(s, 0, "#ABCDEF")],
    ["setMonitorOrientation", (s) => setMonitorOrientation(s, 0, "retrato")],
    ["removeMonitor", (s) => removeMonitor(s, 0)],
    ["setSecondMonitorSide esquerda", (s) => setSecondMonitorSide(s, "esquerda")],
    ["removeMonitor do principal com o segundo à esquerda", (s) => removeMonitor(setSecondMonitorSide(s, "esquerda"), 0)],
    ["setKeyboardFormat", (s) => setKeyboardFormat(s, "tkl")],
    ["setDeskmatSize", (s) => setDeskmatSize(s, "120x60")],
    ["setChairType", (s) => setChairType(s, "ergonomica")],
    ["addExtra na mesma superfície", (s) => addExtra(s, { tipo: "luminaria" })],
    ["addExtra do mesmo tipo", (s) => addExtra(s, { tipo: "planta", variante: "media" })],
    ["removeExtra", (s) => removeExtra(s, 2)],
    ["setExtraVariant", (s) => setExtraVariant(s, 2, "a4")],
    ["setExtraSurface", (s) => setExtraSurface(s, 1, "mesa")],
    ["setSlotColor no PC", (s) => setSlotColor(s, "pc", "#ABCDEF")],
    ["setSlotColor null no PC", (s) => setSlotColor(s, "pc", null)],
    ["setSlotColor na cadeira", (s) => setSlotColor(s, "cadeira", "#abcdef")],
    ["setSlotColor null no mouse", (s) => setSlotColor(s, "mouse", null)],
    ["setSlotColor no tapete", (s) => setSlotColor(s, "tapete", "#ABCDEF")],
    ["removeSlotItem do tapete", (s) => removeSlotItem(s, "tapete")],
    ["setExtraColor", (s) => setExtraColor(s, 1, "#00FF00")],
    ["setExtraColor null", (s) => setExtraColor(s, 0, null)],
    ["setWallColor", (s) => setWallColor(s, "#ABCDEF")],
    ["setDeskColor", (s) => setDeskColor(s, "#abcdef")],
    ["setRoomLightColor", (s) => setRoomLightColor(s, "#9050FF")],
    ["removeRoomLight sem luz", (s) => removeRoomLight(s)],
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
  it("os slots, 2 monitores e 12 extras somam MAX_EDITOR_ITEMS; a cena com 3 extras é válida", () => {
    expect(MAX_EDITOR_ITEMS).toBe(19);
    expect(expectValid(frozenCopy(FULL_SCENE)).itens).toHaveLength(10);
  });

  it("na cena com 3 extras, um extra a mais se soma aos outros", () => {
    const scene = addExtra(frozenCopy(FULL_SCENE), { tipo: "luminaria" });
    expect(expectValid(scene).itens).toHaveLength(11);
    expect(extraTypes(scene)).toEqual(["headset", "planta", "poster", "luminaria"]);
  });
});

describe("cores inválidas", () => {
  const scene = frozenCopy(FULL_SCENE);
  const invalid = ["", "red", "#fff", "#gggggg", "#1234567", "123456", " #123456", "#123456 ", "#123456\n"];

  it.each(invalid)("recusa %j em todos os setters de cor", (cor) => {
    expect(() => setSlotColor(scene, "teclado", cor)).toThrow(SceneEditError);
    expect(() => setSlotColor(scene, "pc", cor)).toThrow(SceneEditError);
    expect(() => setGpuColor(scene, cor)).toThrow(SceneEditError);
    expect(() => setMonitorColor(scene, 0, cor)).toThrow(SceneEditError);
    expect(() => setExtraColor(scene, 1, cor)).toThrow(SceneEditError);
    expect(() => setWallColor(scene, cor)).toThrow(SceneEditError);
    expect(() => setDeskColor(scene, cor)).toThrow(SceneEditError);
  });

  it("normaliza maiúsculas também no extra e na cor do PC", () => {
    const next = expectValid(setExtraColor(setSlotColor(scene, "pc", "#ABCDEF"), 1, "#FEDCBA"));
    const pc = next.itens.find((item) => item.slot === "pc");
    expect(pc?.slot === "pc" && pc.cor).toBe("#abcdef");
    expect(next.itens.find((item) => item.slot === "extra" && item.tipo === "planta")).toEqual({
      slot: "extra",
      tipo: "planta",
      cor: "#fedcba",
    });
  });
});

describe("chamadas vindas de JS sem tipos", () => {
  const scene = sceneWith([{ slot: "pc", tamanho: "medio" }, plano(27)]);
  const loose = <T>(value: unknown) => value as T;

  it("valor que não é da lista vira SceneEditError", () => {
    expect(() => addExtra(scene, { tipo: loose(null) })).toThrow(SceneEditError);
    expect(() => addExtra(scene, loose(null))).toThrow(SceneEditError);
    expect(() => addExtra(scene, { tipo: "poster", variante: loose(2) })).toThrow(SceneEditError);
    expect(() => setWallColor(scene, loose(0xffffff))).toThrow(SceneEditError);
    expect(() => setWallColor(scene, loose({ toString: () => "#ffffff" }))).toThrow(SceneEditError);
    expect(() => setCaseSize(scene, loose(1))).toThrow(SceneEditError);
    expect(() => setMonitorSize(scene, 0, loose("27"))).toThrow(SceneEditError);
    expect(() => setMonitorFormat(scene, 0, loose(null))).toThrow(SceneEditError);
  });

  it("slot fora da lista vira SceneEditError", () => {
    expect(() => addSlotItem(scene, loose("extra"))).toThrow(SceneEditError);
    const withExtra = sceneWith([{ slot: "extra", tipo: "luminaria" }]);
    expect(() => removeSlotItem(withExtra, loose("extra"))).toThrow(SceneEditError);
    expect(() => setSlotColor(scene, loose("monitor"), "#000000")).toThrow(SceneEditError);
  });
});

describe("suporte do monitor (T82)", () => {
  const twoMonitors = () => sceneWith([plano(27), plano(24, "retrato")]);

  it("braço grava o suporte em todos os monitores; pé tira o campo e a cena volta a ser a antiga", () => {
    const before = twoMonitors();
    const armed = expectValid(setMonitorStand(before, "braco"));
    expect(armed.itens).toEqual([
      { ...plano(27), suporte: "braco" },
      { ...plano(24, "retrato"), suporte: "braco" },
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
    const scene = sceneWith([{ ...plano(27), suporte: "pe" }]);
    expect(setMonitorStand(scene, "pe").itens).toEqual([plano(27)]);
  });

  it("o segundo monitor herda o suporte do primeiro", () => {
    const armed = setMonitorStand(sceneWith([plano(27, "retrato")]), "braco");
    expect(expectValid(addSecondMonitor(armed)).itens).toEqual([
      { ...plano(27, "retrato"), suporte: "braco" },
      { ...plano(27), suporte: "braco" },
    ]);
    const onStand = addSecondMonitor(sceneWith([plano(27)]));
    expect(onStand.itens.some((item) => "suporte" in item)).toBe(false);
  });

  it("trocar o formato, as polegadas ou a cor mantém o suporte", () => {
    const armed = setMonitorStand(twoMonitors(), "braco");
    expect(expectValid(setMonitorFormat(armed, 0, "curvo")).itens[0]).toEqual({
      slot: "monitor",
      formato: "curvo",
      tamanho: 27,
      orientacao: "paisagem",
      suporte: "braco",
    });
    expect(expectValid(setMonitorSize(armed, 1, 32)).itens[1]).toEqual({ ...plano(32, "retrato"), suporte: "braco" });
    expect(expectValid(setMonitorColor(armed, 1, "#ffffff")).itens[1]).toEqual({
      ...plano(24, "retrato"),
      suporte: "braco",
      cor: "#ffffff",
    });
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
  const MONITOR = plano(27);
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
  const twoMonitors = () => sceneWith([plano(27), plano(24, "retrato")]);

  it("cada monitor guarda o seu; \"Padrão\" (null) tira o campo e a cena volta a ser a antiga", () => {
    const before = twoMonitors();
    const forest = expectValid(setMonitorWallpaper(before, 0, "floresta"));
    const both = expectValid(setMonitorWallpaper(forest, 1, "galaxia"));
    expect(both.itens).toEqual([
      { ...plano(27), papel_de_parede: "floresta" },
      { ...plano(24, "retrato"), papel_de_parede: "galaxia" },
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

  it("trocar o formato ou as polegadas mantém o papel; o segundo monitor começa com o papel do primeiro", () => {
    const single = setMonitorWallpaper(sceneWith([plano(27, "retrato")]), 0, "jogo");
    expect(setMonitorSize(single, 0, 32).itens).toEqual([{ ...plano(32, "retrato"), papel_de_parede: "jogo" }]);
    expect(setMonitorFormat(single, 0, "ultrawide_curvo").itens).toEqual([
      { slot: "monitor", formato: "ultrawide_curvo", tamanho: 34, orientacao: "paisagem", papel_de_parede: "jogo" },
    ]);
    expect(expectValid(addSecondMonitor(single)).itens).toEqual([
      { ...plano(27, "retrato"), papel_de_parede: "jogo" },
      { ...plano(27), papel_de_parede: "jogo" },
    ]);
    const plain = addSecondMonitor(sceneWith([plano(27)]));
    expect(plain.itens.some((item) => "papel_de_parede" in item)).toBe(false);
  });
});

describe("setPcPosition", () => {
  const pc: Scene["itens"][number] = { slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 3 } };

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
    expect(() => setPcPosition(sceneWith([]), "chao")).toThrow("ponha o gabinete antes de configurar o PC");
    expect(() => setPcPosition(sceneWith([pc]), "mesa" as never)).toThrow(SceneEditError);
  });

  it("trocar o tamanho ou o estilo do gabinete mantém a posição; tirar o PC leva junto", () => {
    const scene = frozen(setPcPosition(sceneWith([pc]), "mesa_esquerda"));
    expect(setCaseSize(scene, "mini").itens[0]).toEqual({
      slot: "pc",
      tamanho: "mini",
      placa_de_video: { ventoinhas: 3 },
      posicao: "mesa_esquerda",
    });
    expect(setCaseStyle(scene, "madeira").itens[0]).toEqual({ ...pc, estilo: "madeira", posicao: "mesa_esquerda" });
    expect(removeSlotItem(scene, "pc").itens).toEqual([]);
  });
});

describe("setPcRgb", () => {
  const pc: Scene["itens"][number] = { slot: "pc", tamanho: "medio", cor: "#ffffff", placa_de_video: { ventoinhas: 3 } };

  it("grava a cor em minúsculas, \"ambiente\" segue a luz do quarto e null volta ao padrão, sem o campo", () => {
    const red = expectValid(setPcRgb(frozen(sceneWith([pc])), "#FF3D3D"));
    expect(red.itens[0]).toEqual({ ...pc, rgb: "#ff3d3d" });
    const room = expectValid(setPcRgb(frozen(red), "ambiente"));
    expect(room.itens[0]).toEqual({ ...pc, rgb: "ambiente" });
    const standard = expectValid(setPcRgb(frozen(room), null));
    expect(standard.itens[0]).toEqual(pc);
    expect(Object.hasOwn(standard.itens[0]!, "rgb")).toBe(false);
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
    expect(() => setPcRgb(sceneWith([]), "#ff3d3d")).toThrow("ponha o gabinete antes de configurar o PC");
    for (const rgb of ["vermelho", "#f00", "AMBIENTE", ""]) {
      expect(() => setPcRgb(sceneWith([pc]), rgb)).toThrow(SceneEditError);
    }
  });

  it("trocar o tamanho ou o estilo do gabinete mantém a cor do RGB e a do gabinete; tirar o PC leva junto", () => {
    const scene = frozen(setPcRgb(sceneWith([pc]), "ambiente"));
    expect(setCaseSize(scene, "grande").itens[0]).toEqual({ ...pc, tamanho: "grande", rgb: "ambiente" });
    expect(setCaseStyle(scene, "vidro").itens[0]).toEqual({ ...pc, estilo: "vidro", rgb: "ambiente" });
    expect(removeSlotItem(scene, "pc").itens).toEqual([]);
  });
});

describe("setSecondMonitorSide", () => {
  const two = frozen(addSecondMonitor(sceneWith([plano(27), { slot: "mouse" }])));

  it("esquerda grava o campo no segundo e direita o tira: a cena volta a ser a de antes", () => {
    const left = expectValid(setSecondMonitorSide(two, "esquerda"));
    expect(left.itens).toEqual([plano(27), { ...plano(27), lado: "esquerda" }, { slot: "mouse" }]);
    const right = expectValid(setSecondMonitorSide(frozen(left), "direita"));
    expect(right).toEqual(two);
    expect(right.itens.some((item) => Object.hasOwn(item, "lado"))).toBe(false);
  });

  it("o mesmo lado devolve a mesma cena", () => {
    expect(setSecondMonitorSide(two, "direita")).toBe(two);
    const left = frozen(setSecondMonitorSide(two, "esquerda"));
    expect(setSecondMonitorSide(left, "esquerda")).toBe(left);
  });

  it("só com o segundo monitor; o lado é esquerda ou direita", () => {
    expect(() => setSecondMonitorSide(sceneWith([plano(27)]), "esquerda")).toThrow(
      "adicione o segundo monitor antes de escolher o lado dele",
    );
    expect(() => setSecondMonitorSide(sceneWith([]), "direita")).toThrow(SceneEditError);
    expect(() => setSecondMonitorSide(two, "meio" as never)).toThrow("lado do segundo monitor inválido");
  });

  it("as outras edições do segundo guardam o lado; o principal nunca o ganha", () => {
    const left = frozen(setSecondMonitorSide(two, "esquerda"));
    const edited = expectValid(
      setMonitorStand(
        setMonitorWallpaper(setMonitorOrientation(setMonitorSize(setMonitorFormat(left, 1, "plano"), 1, 24), 1, "retrato"), 1, "jogo"),
        "braco",
      ),
    );
    expect(edited.itens[1]).toMatchObject({ tamanho: 24, orientacao: "retrato", papel_de_parede: "jogo", suporte: "braco", lado: "esquerda" });
    expect(Object.hasOwn(edited.itens[0]!, "lado")).toBe(false);
    expect(expectValid(setMonitorFormat(left, 1, "curvo")).itens[1]).toMatchObject({ formato: "curvo", lado: "esquerda" });
    expect(expectValid(setMonitorColor(left, 1, "#ffffff")).itens[1]).toMatchObject({ cor: "#ffffff", lado: "esquerda" });
  });

  it("tirado o principal, o segundo vira o principal sem o lado; tirado o segundo, o lado sai com ele", () => {
    const left = frozen(setMonitorSize(setSecondMonitorSide(two, "esquerda"), 1, 24));
    const promoted = expectValid(removeMonitor(left, 0));
    expect(promoted.itens).toEqual([plano(24), { slot: "mouse" }]);
    expect(expectValid(removeMonitor(left, 1))).toEqual(sceneWith([plano(27), { slot: "mouse" }]));
    // De volta a dois, o novo segundo começa à direita (sem o campo).
    expect(expectValid(addSecondMonitor(promoted)).itens[1]).not.toHaveProperty("lado");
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

  it("a de dois gaveteiros não escolhe lado: recusa a direita e guarda a escolha da outra", () => {
    const twin = frozen(setDeskModel(sceneWith([]), "desk_160_drawers"));
    expect(twin.mesa.modelo).toBe("desk_160_drawers");
    expect(() => setDrawerSide(twin, "direita")).toThrow("só a mesa com gaveteiro escolhe o lado dele");
    const right = frozen(setDrawerSide(drawers(), "direita"));
    const switched = frozen(setDeskModel(right, "desk_160_drawers"));
    expect(switched.mesa).toEqual({ ...right.mesa, modelo: "desk_160_drawers" });
    expect(setDeskModel(switched, "desk_120_drawers").mesa).toEqual(right.mesa);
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

describe("setSceneLight", () => {
  it("grava a luz em que o setup abre, sem mexer no resto", () => {
    const scene = frozen(createEmptyScene());
    const night = expectValid(setSceneLight(scene, "noite"));
    expect(night).toEqual({ ...scene, luz: "noite" });
    expect(expectValid(setSceneLight(night, "dia")).luz).toBe("dia");
  });

  it("a mesma luz devolve a mesma cena", () => {
    const night = frozen({ ...createEmptyScene(), luz: "noite" as const });
    expect(setSceneLight(night, "noite")).toBe(night);
  });

  it("luz estranha lança erro sem mudar a cena", () => {
    const scene = frozen(createEmptyScene());
    expect(() => setSceneLight(scene, "night" as never)).toThrow(SceneEditError);
  });
});
