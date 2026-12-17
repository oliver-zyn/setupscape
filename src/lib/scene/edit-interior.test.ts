import { describe, expect, it } from "vitest";
import { setCaseSize, setCaseStyle, SceneEditError } from "./edit";
import {
  setBoardColor,
  setBoardSize,
  setCables,
  setCablesColor,
  setCoolerColor,
  setCoolerRgb,
  setCoolerType,
  setFanCount,
  setFansColor,
  setFansRgb,
  setGpuKind,
  setGpuMount,
  setGpuRgb,
  setPcLights,
  setPsuColor,
  setPumpFace,
  setRadiatorPlace,
  setRadiatorSize,
  setRamColor,
  setRamCount,
  setRamRgb,
} from "./edit-interior";
import { pcLightsOn, resolveInterior } from "@/lib/pieces/interior";
import { createEmptyScene, parseScene, type ItemOf, type Scene } from "./schema";

type PcItem = ItemOf<"pc">;

function sceneWith(pc: Partial<PcItem> = {}): Scene {
  return { ...createEmptyScene(), itens: [{ slot: "pc", tamanho: "medio", ...pc }] };
}

function pcOf(scene: Scene): PcItem {
  const pc = scene.itens.find((item) => item.slot === "pc");
  if (pc?.slot !== "pc") throw new Error("sem PC");
  return pc;
}

/** O PC da cena, conferido pelo schema. */
function validPc(scene: Scene): PcItem {
  const parsed = parseScene(scene);
  if (!parsed.ok) throw new Error(parsed.error);
  return pcOf(parsed.scene);
}

const glass = { estilo: "vidro" } as const;

describe("placa-mãe", () => {
  it("grava o tamanho que cabe; a maior (o padrão) tira o campo", () => {
    const matx = setBoardSize(sceneWith(), "matx");
    expect(validPc(matx).interior).toEqual({ placa_mae: { tamanho: "matx" } });
    expect(validPc(setBoardSize(matx, "atx"))).toEqual({ slot: "pc", tamanho: "medio" });
    const plain = sceneWith();
    expect(setBoardSize(plain, "atx")).toBe(plain);
  });

  it("recusa a placa que não cabe no gabinete", () => {
    expect(() => setBoardSize(sceneWith({ tamanho: "compacto" }), "matx")).toThrow("Esta placa-mãe não cabe neste gabinete.");
    expect(() => setBoardSize(sceneWith({ tamanho: "mini" }), "atx")).toThrow(SceneEditError);
    // No mini, a maior é a mATX: ela é o padrão.
    expect(validPc(setBoardSize(sceneWith({ tamanho: "mini" }), "matx")).interior).toBeUndefined();
  });

  it("a ITX leva os 4 pentes para 2; a cor grava e volta", () => {
    const four = setRamCount(sceneWith(), 4);
    expect(validPc(setBoardSize(four, "itx")).interior).toEqual({ placa_mae: { tamanho: "itx" } });
    const white = setBoardColor(sceneWith(), "#F1F1F1");
    expect(validPc(white).interior).toEqual({ placa_mae: { cor: "#f1f1f1" } });
    expect(validPc(setBoardColor(white, null)).interior).toBeUndefined();
  });
});

describe("cooler", () => {
  it("a torre é o padrão; o baixo e a torre dupla gravam", () => {
    const low = setCoolerType(sceneWith(), "baixo");
    expect(validPc(low).interior).toEqual({ cooler: { tipo: "baixo" } });
    expect(validPc(setCoolerType(low, "torre")).interior).toBeUndefined();
    expect(validPc(setCoolerType(sceneWith(), "torre_dupla")).interior).toEqual({ cooler: { tipo: "torre_dupla" } });
  });

  it("no compacto, só o baixo (o padrão dele) cabe; sem lugar de radiador, nada de water cooler", () => {
    const compact = sceneWith({ tamanho: "compacto" });
    expect(setCoolerType(compact, "baixo")).toBe(compact);
    expect(() => setCoolerType(compact, "torre")).toThrow("Só o cooler baixo cabe neste gabinete.");
    expect(() => setCoolerType(compact, "water_cooler")).toThrow(
      "Este gabinete não tem lugar para o radiador do water cooler.",
    );
  });

  it("o water cooler: radiador, lugar e bomba; sair dele leva os três", () => {
    let scene = setCoolerType(sceneWith({ tamanho: "grande" }), "water_cooler");
    expect(validPc(scene).interior).toEqual({ cooler: { tipo: "water_cooler" } });
    scene = setRadiatorSize(scene, 240);
    scene = setRadiatorPlace(scene, "frente");
    scene = setPumpFace(scene, "tela");
    expect(validPc(scene).interior).toEqual({
      cooler: { tipo: "water_cooler", radiador: 240, lugar: "frente", bomba: "tela" },
    });
    expect(validPc(setRadiatorSize(scene, 360)).interior?.cooler).toEqual({
      tipo: "water_cooler",
      lugar: "frente",
      bomba: "tela",
    });
    expect(validPc(setRadiatorPlace(scene, "teto")).interior?.cooler).toEqual({
      tipo: "water_cooler",
      radiador: 240,
      bomba: "tela",
    });
    expect(validPc(setCoolerType(scene, "torre")).interior).toBeUndefined();
  });

  it("o radiador cabe só até o maior do lugar, e só onde o gabinete tem lugar", () => {
    const mesh = setCoolerType(sceneWith({ estilo: "malha" }), "water_cooler");
    expect(validPc(mesh).interior).toEqual({ cooler: { tipo: "water_cooler" } });
    expect(() => setRadiatorSize(mesh, 360)).toThrow("Na frente, cabe até o radiador de 240 mm.");
    expect(() => setRadiatorPlace(mesh, "teto")).toThrow("Este gabinete não tem lugar para radiador no teto.");
    expect(validPc(setRadiatorSize(mesh, 120)).interior?.cooler).toEqual({ tipo: "water_cooler", radiador: 120 });
  });

  it("sem water cooler, o radiador e a bomba pedem o water cooler", () => {
    const tower = sceneWith();
    expect(() => setRadiatorSize(tower, 240)).toThrow("o PC está sem water cooler: escolha o water cooler antes");
    expect(() => setRadiatorPlace(tower, "frente")).toThrow(SceneEditError);
    expect(() => setPumpFace(tower, "tela")).toThrow(SceneEditError);
  });

  it("a cor e o RGB do cooler gravam e voltam", () => {
    const off = setCoolerRgb(setCoolerColor(sceneWith(), "#ffffff"), false);
    expect(validPc(off).interior).toEqual({ cooler: { cor: "#ffffff", rgb: false } });
    expect(validPc(setCoolerRgb(setCoolerColor(off, null), true)).interior).toBeUndefined();
    expect(() => setCoolerRgb(off, "sim" as never)).toThrow(SceneEditError);
  });
});

describe("memória, fonte e cabos", () => {
  it("4 pentes gravam, 2 tiram o campo; a ITX tem só 2 slots", () => {
    const four = setRamCount(sceneWith(), 4);
    expect(validPc(four).interior).toEqual({ memoria: { pentes: 4 } });
    expect(validPc(setRamCount(four, 2)).interior).toBeUndefined();
    expect(() => setRamCount(sceneWith({ tamanho: "compacto" }), 4)).toThrow("A placa Mini-ITX tem só 2 slots de memória.");
    expect(() => setRamCount(sceneWith(), 3 as never)).toThrow(SceneEditError);
  });

  it("RGB e cor da memória, cor da fonte", () => {
    const scene = setPsuColor(setRamColor(setRamRgb(sceneWith(), false), "#f1f1f1"), "#f1f1f1");
    expect(validPc(scene).interior).toEqual({ memoria: { rgb: false, cor: "#f1f1f1" }, fonte: { cor: "#f1f1f1" } });
  });

  it("os cabos entram sem cor (a padrão), pintam e saem com a cor", () => {
    const on = setCables(sceneWith(), true);
    expect(validPc(on).interior).toEqual({ cabos: {} });
    expect(setCables(on, true)).toBe(on);
    const red = setCablesColor(on, "#FF3D3D");
    expect(validPc(red).interior).toEqual({ cabos: { cor: "#ff3d3d" } });
    expect(validPc(setCables(red, false)).interior).toBeUndefined();
    expect(() => setCablesColor(sceneWith(), "#ffffff")).toThrow("o PC está sem cabos extensores: ponha os cabos antes");
  });
});

describe("ventoinhas do gabinete", () => {
  it("todas as livres são o padrão; menos gravam por lugar", () => {
    const scene = sceneWith(glass);
    const one = setFanCount(scene, "topo", 1);
    expect(validPc(one).interior).toEqual({ ventoinhas: { topo: 1 } });
    expect(validPc(setFanCount(one, "topo", 2)).interior).toBeUndefined();
    expect(validPc(setFanCount(scene, "traseira", 0)).interior).toEqual({ ventoinhas: { traseira: 0 } });
  });

  it("as da frente do vidro são as do gabinete (`ventoinhas` do PC)", () => {
    expect(validPc(setFanCount(sceneWith(glass), "frente", 1))).toEqual({ ...pcOf(sceneWith(glass)), ventoinhas: 1 });
    const panoramic = sceneWith({ estilo: "panoramico" });
    expect(validPc(setFanCount(panoramic, "piso", 0)).ventoinhas).toBe(0);
  });

  it("recusa mais do que cabe, o lugar que o gabinete não tem e o lugar do radiador", () => {
    expect(() => setFanCount(sceneWith(glass), "topo", 3)).toThrow("Cabem até 2 aqui.");
    expect(() => setFanCount(sceneWith(), "topo", 1)).toThrow("Este gabinete não tem ventoinhas aqui.");
    expect(() => setFanCount(sceneWith(glass), "traseira", 2)).toThrow("Cabem até 1 aqui.");
    const water = setCoolerType(sceneWith(glass), "water_cooler");
    expect(() => setFanCount(water, "frente", 1)).toThrow("O radiador do water cooler ocupa a frente.");
  });

  it("o radiador na frente do mini tira também a segunda do topo", () => {
    const water = setCoolerType(sceneWith({ tamanho: "mini" }), "water_cooler");
    expect(() => setFanCount(water, "topo", 2)).toThrow("O radiador do water cooler ocupa o topo.");
    expect(setFanCount(water, "topo", 1)).toBe(water);
  });

  it("o radiador no lugar das ventoinhas escolhidas leva a escolha", () => {
    const full = setFanCount(sceneWith({ tamanho: "grande" }), "topo", 2);
    expect(validPc(setCoolerType(full, "water_cooler")).interior).toEqual({ cooler: { tipo: "water_cooler" } });
  });

  it("RGB e cor das ventoinhas", () => {
    const scene = setFansColor(setFansRgb(sceneWith(), false), "#f1f1f1");
    expect(validPc(scene).interior).toEqual({ ventoinhas: { rgb: false, cor: "#f1f1f1" } });
  });
});

describe("placa de vídeo do interior", () => {
  const withGpu = sceneWith({ placa_de_video: { ventoinhas: 2 } });

  it("o tipo: ventoinhas ou turbina", () => {
    const blower = setGpuKind(withGpu, "turbina");
    expect(validPc(blower).placa_de_video).toEqual({ ventoinhas: 1, turbina: true });
    expect(setGpuKind(blower, "turbina")).toBe(blower);
    expect(validPc(setGpuKind(blower, "3")).placa_de_video).toEqual({ ventoinhas: 3 });
    expect(validPc(setGpuKind(blower, "1")).placa_de_video).toEqual({ ventoinhas: 1 });
    expect(() => setGpuKind(withGpu, "4" as never)).toThrow(SceneEditError);
  });

  it("a montagem: a vertical grava onde há suporte; o slot tira o campo", () => {
    const vertical = setGpuMount(withGpu, "vertical");
    expect(validPc(vertical).placa_de_video).toEqual({ ventoinhas: 2, montagem: "vertical" });
    expect(validPc(setGpuMount(vertical, "slot")).placa_de_video).toEqual({ ventoinhas: 2 });
    expect(setGpuMount(withGpu, "slot")).toBe(withGpu);
    expect(() => setGpuMount(sceneWith({ tamanho: "mini", placa_de_video: { ventoinhas: 2 } }), "vertical")).toThrow(
      "Este gabinete não tem suporte para a placa de vídeo na vertical.",
    );
    // Ir para o mini leva a placa de volta ao slot.
    expect(validPc(setCaseSize(vertical, "mini")).placa_de_video).toEqual({ ventoinhas: 2 });
  });

  it("o RGB da placa; sem placa, as opções pedem a placa", () => {
    expect(validPc(setGpuRgb(withGpu, false)).placa_de_video).toEqual({ ventoinhas: 2, rgb: false });
    expect(setGpuRgb(withGpu, true)).toBe(withGpu);
    expect(() => setGpuRgb(sceneWith(), false)).toThrow("o PC está sem placa de vídeo: ponha a placa antes");
    expect(() => setGpuMount(sceneWith(), "slot")).toThrow(SceneEditError);
  });
});

describe("trocar de gabinete ajusta o interior", () => {
  it("o que não cabe no gabinete novo sai; o que cabe fica", () => {
    let scene = sceneWith({ tamanho: "grande", placa_de_video: { ventoinhas: 3, montagem: "vertical" } });
    scene = setCoolerType(scene, "water_cooler");
    scene = setRadiatorSize(scene, 360);
    scene = setRamCount(scene, 4);
    scene = setRamColor(scene, "#f1f1f1");
    scene = setPsuColor(scene, "#f1f1f1");
    scene = setFanCount(scene, "traseira", 0);
    // Radiador de 360 no teto do full: o padrão. No compacto, só o baixo, ITX e 2 pentes.
    const compact = validPc(setCaseSize(scene, "compacto"));
    expect(compact.interior).toEqual({ memoria: { cor: "#f1f1f1" }, fonte: { cor: "#f1f1f1" } });
    expect(compact.placa_de_video).toEqual({ ventoinhas: 3, montagem: "vertical" });
    // No mini: water cooler na frente, até 240 (o padrão); sem GPU vertical.
    const mini = validPc(setCaseSize(scene, "mini"));
    expect(mini.interior).toEqual({
      cooler: { tipo: "water_cooler" },
      memoria: { pentes: 4, cor: "#f1f1f1" },
      fonte: { cor: "#f1f1f1" },
      ventoinhas: { traseira: 0 },
    });
    expect(mini.placa_de_video).toEqual({ ventoinhas: 3 });
  });

  it("a placa menor que o novo padrão fica; o estilo da torre média também ajusta", () => {
    const itx = setBoardSize(sceneWith({ estilo: "panoramico" }), "itx");
    expect(validPc(setCaseStyle(itx, "malha")).interior).toEqual({ placa_mae: { tamanho: "itx" } });
  });
});

describe("luz colorida do gabinete", () => {
  it("apaga e acende o RGB de todas as peças de dentro, com a placa de vídeo", () => {
    const scene = sceneWith({ placa_de_video: { ventoinhas: 2 } });
    expect(pcLightsOn(resolveInterior(validPc(scene)))).toBe(true);
    const off = setPcLights(scene, false);
    const pc = validPc(off);
    expect(pc.interior).toEqual({ cooler: { rgb: false }, memoria: { rgb: false }, ventoinhas: { rgb: false } });
    expect(pc.placa_de_video).toEqual({ ventoinhas: 2, rgb: false });
    expect(pcLightsOn(resolveInterior(pc))).toBe(false);
    expect(validPc(setPcLights(off, true))).toEqual(validPc(scene));
  });

  it("sem placa de vídeo, só as peças de dentro; já acesa, a mesma cena", () => {
    const scene = sceneWith();
    expect(setPcLights(scene, true)).toBe(scene);
    expect(validPc(setPcLights(scene, false)).placa_de_video).toBeUndefined();
  });

  it("basta uma peça acesa para a luz contar como ligada", () => {
    const scene = setCoolerRgb(setPcLights(sceneWith(), false), true);
    expect(pcLightsOn(resolveInterior(validPc(scene)))).toBe(true);
  });
});
