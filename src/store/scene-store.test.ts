import { describe, expect, it, vi } from "vitest";
import { SceneEditError } from "@/lib/scene/edit";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import { createSceneStore } from "./scene-store";

/** Um monitor plano nas polegadas e na orientação. */
const at = (tamanho: 24 | 27 | 32, orientacao: "paisagem" | "retrato") =>
  ({ slot: "monitor", formato: "plano", tamanho, orientacao }) as const;

/** O PC que "Adicionar" põe: a torre média com a placa de vídeo de 2 ventoinhas. */
const NEW_PC = { slot: "pc", tamanho: "medio", rgb: "ambiente", placa_de_video: { ventoinhas: 2 } } as const;

describe("store da cena", () => {
  it("começa com a cena recebida e sem grupo escolhido", () => {
    const scene = createEmptyScene();
    const store = createSceneStore(scene);
    expect(store.getState().scene).toBe(scene);
    expect(store.getState().selectedGroup).toBeNull();
  });

  it("escolhe o grupo do painel", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().selectGroup("perifericos");
    expect(store.getState().selectedGroup).toBe("perifericos");
    store.getState().selectGroup(null);
    expect(store.getState().selectedGroup).toBeNull();
  });

  it("as ações editam a cena e o resultado segue válido", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("pc");
    actions.setGpu(true);
    actions.setGpuFans(2);
    actions.setSlotColor("pc", "#FFFFFF");
    actions.addSlotItem("monitor");
    actions.addSecondMonitor();
    actions.addSlotItem("mouse");
    actions.setWallColor("#101010");
    actions.setDeskColor("#202020");
    actions.setDeskModel("desk_l");
    actions.addExtra({ tipo: "luminaria" });
    actions.setExtraColor(0, "#00ff00");
    actions.removeSlotItem("mouse");

    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene).toEqual({
      ...createEmptyScene(),
      quarto: { modelo: "room_basic", cor_parede: "#101010" },
      mesa: { modelo: "desk_l", cor: "#202020" },
      itens: [
        { slot: "pc", tamanho: "medio", rgb: "ambiente", placa_de_video: { ventoinhas: 2 }, cor: "#ffffff" },
        at(27, "paisagem"),
        at(27, "paisagem"),
        { slot: "extra", id: "e1", tipo: "luminaria", cor: "#00ff00" },
      ],
    });
    actions.removeExtra(0);
    expect(store.getState().scene.itens).toHaveLength(3);
  });

  it("as opções do gabinete e da placa de vídeo vão para a cena", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("pc");
    actions.setCaseStyle("vidro");
    actions.setCaseSide("fechada");
    actions.setCaseFans(1);
    actions.setGpu(true);
    actions.setGpuColor("#FFFFFF");
    expect(store.getState().scene.itens).toEqual([
      {
        slot: "pc",
        tamanho: "medio",
        estilo: "vidro",
        lateral: "fechada",
        ventoinhas: 1,
        rgb: "ambiente",
        placa_de_video: { ventoinhas: 2, cor: "#ffffff" },
      },
    ]);
    // Fora da torre média, o estilo sai; o resto fica.
    actions.setCaseSize("grande");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([
      { slot: "pc", tamanho: "grande", lateral: "fechada", ventoinhas: 1, rgb: "ambiente", placa_de_video: { ventoinhas: 2, cor: "#ffffff" } },
    ]);
    expect(() => store.getState().setCaseStyle("madeira")).toThrow("o estilo só existe na torre média");
    store.getState().setGpu(false);
    expect(store.getState().scene.itens).toEqual([{ slot: "pc", tamanho: "grande", lateral: "fechada", ventoinhas: 1, rgb: "ambiente" }]);
    expect(() => store.getState().setGpuFans(2)).toThrow(SceneEditError);
  });

  it("o \"Ver por dentro\" só abre com PC e fecha quando ele sai ou a cena troca", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().setInteriorView(true);
    expect(store.getState().interiorView).toBe(false);
    store.getState().addSlotItem("pc");
    store.getState().setInteriorView(true);
    expect(store.getState().interiorView).toBe(true);
    store.getState().removeSlotItem("pc");
    expect(store.getState().interiorView).toBe(false);
    store.getState().addSlotItem("pc");
    store.getState().setInteriorView(true);
    store.getState().replaceScene(store.getState().scene);
    expect(store.getState().interiorView).toBe(false);
  });

  it("as escolhas do interior vão para a cena; o que não cabe é recusado sem mudar nada", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("pc");
    actions.setCaseSize("grande");
    actions.setGpuKind("turbina");
    actions.setGpuMount("vertical");
    actions.setCoolerType("water_cooler");
    actions.setRadiatorPlace("frente");
    actions.setPumpFace("tela");
    actions.setRamCount(4);
    actions.setFanCount("traseira", 0);
    actions.setCables(true);
    actions.setCablesColor("#ff3d3d");
    actions.setFansRgb(false);
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([
      {
        slot: "pc",
        tamanho: "grande",
        rgb: "ambiente",
        placa_de_video: { ventoinhas: 1, turbina: true, montagem: "vertical" },
        interior: {
          cooler: { tipo: "water_cooler", lugar: "frente", bomba: "tela" },
          memoria: { pentes: 4 },
          ventoinhas: { traseira: 0, rgb: false },
          cabos: { cor: "#ff3d3d" },
        },
      },
    ]);
    expect(() => store.getState().setBoardSize("eatx" as never)).toThrow(SceneEditError);
    expect(() => store.getState().setFanCount("frente", 1)).toThrow("O radiador do water cooler ocupa a frente.");
    expect(store.getState().scene).toBe(scene);
  });

  it("o formato, as polegadas e a cor do monitor vão para a cena", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.setMonitorFormat(0, "ultrawide_curvo");
    actions.setMonitorSize(0, 38);
    actions.setMonitorColor(0, "#FFFFFF");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([
      { slot: "monitor", formato: "ultrawide_curvo", tamanho: 38, orientacao: "paisagem", cor: "#ffffff" },
    ]);
    expect(() => store.getState().setMonitorSize(0, 27)).toThrow(SceneEditError);
    expect(() => store.getState().setMonitorOrientation(0, "retrato")).toThrow("só o monitor plano fica em retrato");
  });

  it("o formato do teclado, o tamanho do tapete e o tipo da cadeira vão para a cena, com a cor mantida", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("teclado");
    actions.addSlotItem("tapete");
    actions.addSlotItem("cadeira");
    actions.setSlotColor("teclado", "#7B2CBF");
    actions.setSlotColor("tapete", "#c0392b");
    actions.setSlotColor("cadeira", "#d62828");
    actions.setKeyboardFormat("65");
    actions.setDeskmatSize("120x60");
    actions.setChairType("ergonomica");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([
      { slot: "teclado", formato: "65", cor: "#7b2cbf" },
      { slot: "tapete", tamanho: "120x60", cor: "#c0392b" },
      { slot: "cadeira", tipo: "ergonomica", cor: "#d62828" },
    ]);
  });

  it("sem a peça, a opção dela lança erro e não muda nada", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState();
    expect(() => store.getState().setKeyboardFormat("60")).toThrow("ponha um teclado antes do formato");
    expect(() => store.getState().setDeskmatSize("120x60")).toThrow(SceneEditError);
    expect(() => store.getState().setChairType("gamer")).toThrow(SceneEditError);
    expect(() => store.getState().setCaseSize("mini")).toThrow(SceneEditError);
    expect(() => store.getState().setMonitorSize(0, 27)).toThrow(SceneEditError);
    expect(store.getState()).toBe(before);
  });

  it("grava a posição do gabinete e o lado do gaveteiro", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("pc");
    actions.setPcPosition("mesa_esquerda");
    actions.setDeskModel("desk_120_drawers");
    actions.setDrawerSide("direita");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.mesa.gaveteiro).toBe("direita");
    expect(scene.itens).toEqual([{ ...NEW_PC, posicao: "mesa_esquerda" }]);
    actions.setPcPosition(null);
    actions.setDrawerSide("esquerda");
    expect(store.getState().scene.itens).toEqual([NEW_PC]);
    expect(Object.hasOwn(store.getState().scene.mesa, "gaveteiro")).toBe(false);
  });

  it("grava a cor do RGB do PC e volta ao padrão sem o campo", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("pc");
    actions.setPcRgb("#FF3D3D");
    expect(store.getState().scene.itens).toEqual([{ ...NEW_PC, rgb: "#ff3d3d" }]);
    actions.setPcRgb("ambiente");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([{ ...NEW_PC, rgb: "ambiente" }]);
    actions.setPcRgb(null);
    // Sem `rgb`, o azul de sempre (o PC novo segue o quarto, com "ambiente").
    expect(store.getState().scene.itens).toEqual([{ ...NEW_PC, rgb: undefined }]);
    expect(() => store.getState().setPcRgb("vermelho")).toThrow(SceneEditError);
  });

  it("acrescenta o extra da mesma superfície ao lado do outro, sem trocar; o mesmo tipo pode repetir", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addExtra({ tipo: "luminaria" });
    actions.addExtra({ tipo: "headset" });
    actions.addExtra({ tipo: "luminaria", variante: "cogumelo" });
    expect(store.getState().scene.itens).toEqual([
      { slot: "extra", id: "e1", tipo: "luminaria" },
      { slot: "extra", id: "e2", tipo: "headset" },
      { slot: "extra", id: "e3", tipo: "luminaria", variante: "cogumelo" },
    ]);
  });

  it("troca a variante do extra e mantém a cor", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().addExtra({ tipo: "poster" });
    store.getState().setExtraColor(0, "#ffffff");
    store.getState().setExtraVariant(0, "a2");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([{ slot: "extra", id: "e1", tipo: "poster", variante: "a2", cor: "#ffffff" }]);
    expect(() => store.getState().setExtraVariant(0, "a0")).toThrow(SceneEditError);
  });

  it("recusa o extra onde ele não cabe, com o motivo, sem mudar a cena", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    expect(() => store.getState().addExtra({ tipo: "luminaria" }, "prateleira")).toThrow(
      "Ponha a prateleira em Decoração.",
    );
    expect(store.getState().scene).toBe(before);
  });

  it("\"Onde fica\": leva o extra para a prateleira ligada e recusa a superfície que não cabe", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addExtra({ tipo: "luminaria" });
    expect(() => actions.setExtraSurface(0, "prateleira")).toThrow("Ponha a prateleira em Decoração.");
    actions.setWallShelf(true);
    store.getState().setExtraSurface(0, "prateleira");
    expect(store.getState().scene.itens).toEqual([{ slot: "extra", id: "e1", tipo: "luminaria", superficie: "prateleira" }]);
    expect(() => store.getState().setExtraSurface(3, "mesa")).toThrow(SceneEditError);
  });

  it("edição sem efeito não avisa os ouvintes", () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().removeSlotItem("cadeira");
    store.getState().removeExtra(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it("argumento inválido lança erro sem mudar o estado", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    expect(() => store.getState().setSlotColor("teclado", "#000000")).toThrow(SceneEditError);
    expect(() => store.getState().setWallColor("azul")).toThrow(SceneEditError);
    expect(() => store.getState().addExtra({ tipo: "vaso" as never })).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
  });

  it("troca a cena inteira por um modelo válido e fecha o grupo; a inválida não muda nada", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().selectGroup("pc");
    const preset: Scene = { ...createEmptyScene(), itens: [{ slot: "pc", tamanho: "mini" }, at(24, "retrato")] };
    store.getState().replaceScene(preset);
    expect(store.getState().scene).toEqual(preset);
    expect(store.getState().selectedGroup).toBeNull();
    const before = store.getState();
    const old = { ...createEmptyScene(), versao: 3, itens: [{ slot: "pc", produto_id: "gabinete-a", config: {} }] };
    expect(() => store.getState().replaceScene(old as unknown as Scene)).toThrow(SceneEditError);
    expect(store.getState()).toBe(before);
  });
});

describe("store da cena, ações sem efeito", () => {
  /** Cena com tudo que as ações abaixo tocam, já com as cores escolhidas. */
  function storeWithScene() {
    return createSceneStore({
      ...createEmptyScene(),
      quarto: { modelo: "room_basic", cor_parede: "#101010" },
      mesa: { modelo: "desk_120", cor: "#202020" },
      itens: [
        { slot: "pc", tamanho: "medio", estilo: "vidro", cor: "#ffffff", placa_de_video: { ventoinhas: 2 } },
        at(27, "paisagem"),
        at(27, "paisagem"),
        { slot: "teclado", formato: "tkl", cor: "#aabbcc" },
        { slot: "mouse" },
        { slot: "tapete", tamanho: "90x40" },
        { slot: "cadeira", tipo: "gamer" },
        { slot: "extra", tipo: "luminaria", cor: "#123456" },
        { slot: "extra", tipo: "planta" },
      ],
    });
  }

  type Store = ReturnType<typeof storeWithScene>;
  const noOps: [string, (store: Store) => void][] = [
    ["selectGroup com o grupo atual", (s) => s.getState().selectGroup(null)],
    ["addSlotItem de slot ocupado", (s) => s.getState().addSlotItem("teclado")],
    ["removeExtra de extra ausente", (s) => s.getState().removeExtra(5)],
    ["setSlotColor com a mesma cor", (s) => s.getState().setSlotColor("teclado", "#aabbcc")],
    ["setSlotColor com a mesma cor em maiúsculas", (s) => s.getState().setSlotColor("teclado", "#AABBCC")],
    ["setSlotColor null sem cor", (s) => s.getState().setSlotColor("mouse", null)],
    ["setSlotColor do PC com a mesma cor", (s) => s.getState().setSlotColor("pc", "#ffffff")],
    ["setExtraColor com a mesma cor", (s) => s.getState().setExtraColor(0, "#123456")],
    ["setExtraColor null sem cor", (s) => s.getState().setExtraColor(1, null)],
    ["setExtraVariant com a variante padrão", (s) => s.getState().setExtraVariant(1, "pequena")],
    ["setWallColor com a mesma cor", (s) => s.getState().setWallColor("#101010")],
    ["setDeskColor com a mesma cor", (s) => s.getState().setDeskColor("#202020")],
    ["addSecondMonitor com dois monitores", (s) => s.getState().addSecondMonitor()],
    ["setMonitorOrientation com a mesma orientação", (s) => s.getState().setMonitorOrientation(1, "paisagem")],
    ["setMonitorFormat com o mesmo formato", (s) => s.getState().setMonitorFormat(0, "plano")],
    ["setMonitorSize com as mesmas polegadas", (s) => s.getState().setMonitorSize(1, 27)],
    ["setMonitorColor null sem cor", (s) => s.getState().setMonitorColor(0, null)],
    ["setKeyboardFormat com o mesmo formato", (s) => s.getState().setKeyboardFormat("tkl")],
    ["setDeskmatSize com o mesmo tamanho", (s) => s.getState().setDeskmatSize("90x40")],
    ["setChairType com o mesmo tipo", (s) => s.getState().setChairType("gamer")],
    ["setCaseSize com o mesmo tamanho", (s) => s.getState().setCaseSize("medio")],
    ["setCaseStyle com o mesmo estilo", (s) => s.getState().setCaseStyle("vidro")],
    ["setCaseSide com a lateral padrão", (s) => s.getState().setCaseSide("vidro")],
    ["setCaseFans com as ventoinhas padrão", (s) => s.getState().setCaseFans(3)],
    ["setGpu com a placa já posta", (s) => s.getState().setGpu(true)],
    ["setGpuFans com as mesmas ventoinhas", (s) => s.getState().setGpuFans(2)],
    ["setGpuColor null sem cor", (s) => s.getState().setGpuColor(null)],
    ["setPcPosition null no automático", (s) => s.getState().setPcPosition(null)],
    ["removeRoomLight sem luz colorida", (s) => s.getState().removeRoomLight()],
  ];

  it.each(noOps)("%s não avisa os ouvintes nem troca a cena", (_name, run) => {
    const store = storeWithScene();
    const before = store.getState();
    const listener = vi.fn();
    store.subscribe(listener);
    run(store);
    expect(listener).not.toHaveBeenCalled();
    expect(store.getState().scene).toBe(before.scene);
  });

  it("argumento inválido não avisa os ouvintes", () => {
    const store = storeWithScene();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(() => store.getState().setKeyboardFormat("70" as never)).toThrow(SceneEditError);
    expect(() => store.getState().setExtraColor(0, "verde")).toThrow(SceneEditError);
    expect(() => store.getState().setMonitorOrientation(0, "deitado" as never)).toThrow(SceneEditError);
    expect(() => store.getState().setMonitorSize(0, 30)).toThrow(SceneEditError);
    expect(() => store.getState().setCaseFans(5 as never)).toThrow(SceneEditError);
    expect(() => store.getState().setRoomLightIntensity(0.5)).toThrow(SceneEditError);
    expect(() => store.getState().setRoomLightColor("roxo")).toThrow(SceneEditError);
    expect(listener).not.toHaveBeenCalled();
  });

  it("uma ação com efeito avisa uma vez só", () => {
    const store = storeWithScene();
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setChairType("ergonomica");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("o formato do teclado vai para a cena, com a cor mantida, e o mesmo formato não avisa", () => {
    const store = storeWithScene();
    const keyboard = () => store.getState().scene.itens.find((item) => item.slot === "teclado");
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setKeyboardFormat("60");
    expect(keyboard()).toEqual({ slot: "teclado", formato: "60", cor: "#aabbcc" });
    store.getState().setKeyboardFormat("60");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("monitores pelo store", () => {
  it("adiciona o segundo, vira um para retrato e tira o principal: o segundo passa a ser o principal", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("monitor");
    actions.addSecondMonitor();
    actions.setMonitorSize(1, 24);
    actions.setMonitorOrientation(1, "retrato");
    expect(store.getState().scene.itens).toEqual([at(27, "paisagem"), at(24, "retrato")]);
    actions.removeMonitor(0);
    const { scene } = store.getState();
    expect(scene.itens).toEqual([at(24, "retrato")]);
    expect(parseScene(scene)).toEqual({ ok: true, scene });
  });

  it("põe o segundo à esquerda e de volta à direita (sem o campo); tirado o principal, o lado sai", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addSlotItem("monitor");
    actions.addSecondMonitor();
    actions.setSecondMonitorSide("esquerda");
    expect(store.getState().scene.itens).toEqual([at(27, "paisagem"), { ...at(27, "paisagem"), lado: "esquerda" }]);
    actions.setSecondMonitorSide("direita");
    expect(store.getState().scene.itens).toEqual([at(27, "paisagem"), at(27, "paisagem")]);
    actions.setSecondMonitorSide("esquerda");
    actions.removeMonitor(0);
    const { scene } = store.getState();
    expect(scene.itens).toEqual([at(27, "paisagem")]);
    expect(parseScene(scene)).toEqual({ ok: true, scene });
  });

  it.each([
    ["ultrawide plano", "ultrawide_plano", 34],
    ["ultrawide curvo", "ultrawide_curvo", 34],
    ["superwide curvo", "superwide_curvo", 49],
    ["curvo", "curvo", 27],
  ] as const)("trocar para o formato %s num monitor em retrato o põe em paisagem", (_label, formato, tamanho) => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at(27, "retrato"), at(24, "retrato")] });
    store.getState().setMonitorFormat(1, formato);
    const wide = { slot: "monitor", formato, tamanho, orientacao: "paisagem" } as const;
    const second = { ...wide, tamanho: formato === "curvo" ? 24 : tamanho };
    expect(store.getState().scene.itens).toEqual([at(27, "retrato"), second]);
    store.getState().setMonitorFormat(0, formato);
    expect(store.getState().scene.itens).toEqual([wide, second]);
  });

  it("sem monitor, escolher o formato põe o principal nele, nas polegadas padrão", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().setMonitorFormat(0, "superwide_curvo");
    expect(store.getState().scene.itens).toEqual([
      { slot: "monitor", formato: "superwide_curvo", tamanho: 49, orientacao: "paisagem" },
    ]);
    expect(() => store.getState().setMonitorFormat(1, "plano")).toThrow(SceneEditError);
  });

  it("outras polegadas no plano em retrato: continua em retrato", () => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at(27, "retrato")] });
    store.getState().setMonitorSize(0, 24);
    expect(store.getState().scene.itens).toEqual([at(24, "retrato")]);
  });

  it("o segundo monitor copia o formato, as polegadas e a cor do principal, em paisagem", () => {
    const store = createSceneStore({
      ...createEmptyScene(),
      itens: [{ ...at(32, "retrato"), cor: "#ffffff" }],
    });
    store.getState().addSecondMonitor();
    expect(store.getState().scene.itens).toEqual([
      { ...at(32, "retrato"), cor: "#ffffff" },
      { ...at(32, "paisagem"), cor: "#ffffff" },
    ]);
  });

  it("virar para a orientação que já está não avisa quem ouve o store", () => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at(27, "retrato")] });
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setMonitorOrientation(0, "retrato");
    expect(listener).not.toHaveBeenCalled();
    store.getState().setMonitorOrientation(0, "paisagem");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("store da cena: luz colorida do quarto", () => {
  it("liga, ajusta e tira a luz; sem efeito, não avisa ninguém", () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setRoomLightColor("#9050FF");
    expect(store.getState().scene.ambiente).toEqual({ cor: "#9050ff", intensidade: 0.7 });
    store.getState().setRoomLightIntensity(0.35);
    store.getState().setRoomLightColor("#3d6bff");
    expect(store.getState().scene.ambiente).toEqual({ cor: "#3d6bff", intensidade: 0.35 });
    expect(listener).toHaveBeenCalledTimes(3);

    store.getState().setRoomLightIntensity(0.35);
    expect(listener).toHaveBeenCalledTimes(3);

    store.getState().removeRoomLight();
    expect(Object.hasOwn(store.getState().scene, "ambiente")).toBe(false);
    expect(parseScene(store.getState().scene)).toEqual({ ok: true, scene: createEmptyScene() });
  });
});

describe("store da cena: fitas de LED", () => {
  it("liga, colore e apaga as fitas; sem efeito, não avisa ninguém", () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setLedStrip("mesa", true);
    store.getState().setLedStripColor("#FF4FA8");
    expect(store.getState().scene.fitas).toEqual({ mesa: true, cor: "#ff4fa8" });
    store.getState().followRoomLightWithStrips();
    expect(store.getState().scene.fitas).toEqual({ mesa: true });
    expect(listener).toHaveBeenCalledTimes(3);

    store.getState().setLedStrip("mesa", true);
    store.getState().followRoomLightWithStrips();
    expect(listener).toHaveBeenCalledTimes(3);

    expect(() => store.getState().setLedStrip("monitor", true)).toThrow(SceneEditError);
    store.getState().setLedStrip("mesa", false);
    expect(Object.hasOwn(store.getState().scene, "fitas")).toBe(false);
    expect(parseScene(store.getState().scene)).toEqual({ ok: true, scene: createEmptyScene() });
    expect(() => store.getState().setLedStripColor("#ff4fa8")).toThrow(SceneEditError);
    expect(listener).toHaveBeenCalledTimes(4);
  });
});

describe("store da cena: papel de parede das telas", () => {
  it("põe o papel em cada monitor, volta ao padrão e, sem efeito, não avisa ninguém", () => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at(27, "paisagem"), at(24, "retrato")] });
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setMonitorWallpaper(0, "floresta");
    store.getState().setMonitorWallpaper(1, "galaxia");
    expect(store.getState().scene.itens).toEqual([
      { ...at(27, "paisagem"), papel_de_parede: "floresta" },
      { ...at(24, "retrato"), papel_de_parede: "galaxia" },
    ]);
    expect(listener).toHaveBeenCalledTimes(2);
    store.getState().setMonitorWallpaper(1, "galaxia");
    expect(listener).toHaveBeenCalledTimes(2);
    store.getState().setMonitorWallpaper(0, null);
    expect(store.getState().scene.itens[0]).toEqual(at(27, "paisagem"));
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
  });
});

describe("prateleira no store", () => {
  it("põe a prateleira, o painel e as cores, e tirar a prateleira volta à cena de antes", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    store.getState().setWallShelf(true);
    store.getState().setWallShelfColor("#1E1F24");
    store.getState().setHexPanel(true);
    store.getState().setHexPanelColor("#FF4FA8");
    store.getState().setLedStrip("prateleira", true);
    expect(store.getState().scene.prateleira).toEqual({ cor: "#1e1f24", painel: true, cor_painel: "#ff4fa8" });
    store.getState().followRoomLightWithHexPanel();
    store.getState().resetWallShelfColor();
    expect(store.getState().scene.prateleira).toEqual({ painel: true });
    store.getState().setWallShelf(false);
    expect(store.getState().scene).toEqual(before);
  });

  it("ação inválida lança sem mudar a cena", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    expect(() => store.getState().setHexPanel(true)).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
  });
});
