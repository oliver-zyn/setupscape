import { describe, expect, it, vi } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { SceneEditError } from "@/lib/scene/edit";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import { createSceneStore } from "./scene-store";

function product(id: string, categoria: CategoryId): PublicProduct {
  return {
    id,
    categoria,
    nome: id,
    marca: "Genérica",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
  };
}

describe("store da cena", () => {
  it("começa com a cena recebida e sem grupo escolhido", () => {
    const scene = createEmptyScene();
    const store = createSceneStore(scene);
    expect(store.getState().scene).toBe(scene);
    expect(store.getState().selectedGroup).toBeNull();
    expect(store.getState().products.size).toBe(0);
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
    actions.setSlotItem("pc", "gabinete-a");
    actions.setPcPart("gpu", "rtx");
    actions.addPcStorage("ssd");
    actions.setSlotColor("pc", "#FFFFFF");
    actions.setSlotItem("monitor", "monitor-a");
    actions.addSecondMonitor();
    actions.setSlotItem("mouse", "mouse-a");
    actions.setWallColor("#101010");
    actions.setDeskColor("#202020");
    actions.setDeskModel("desk_l");
    actions.addExtra(product("luminaria", "lamp"));
    actions.setExtraColor("luminaria", "#00ff00");
    actions.removeSlotItem("mouse");
    actions.removePcStorage(0);

    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene).toEqual({
      ...createEmptyScene(),
      quarto: { modelo: "room_basic", cor_parede: "#101010" },
      mesa: { modelo: "desk_l", cor: "#202020" },
      itens: [
        { slot: "pc", produto_id: "gabinete-a", config: { gpu: "rtx", cor: "#ffffff" } },
        { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
        { slot: "extra", produto_id: "luminaria", cor: "#00ff00" },
      ],
    });
    actions.removeExtra("luminaria");
    expect(store.getState().scene.itens).toHaveLength(3);
  });

  it("grava a posição do gabinete e o lado do gaveteiro", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.setSlotItem("pc", "gabinete-a");
    actions.setPcPosition("mesa_esquerda");
    actions.setDeskModel("desk_120_drawers");
    actions.setDrawerSide("direita");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.mesa.gaveteiro).toBe("direita");
    expect(scene.itens).toEqual([{ slot: "pc", produto_id: "gabinete-a", config: {}, posicao: "mesa_esquerda" }]);
    actions.setPcPosition(null);
    actions.setDrawerSide("esquerda");
    expect(store.getState().scene.itens).toEqual([{ slot: "pc", produto_id: "gabinete-a", config: {} }]);
    expect(Object.hasOwn(store.getState().scene.mesa, "gaveteiro")).toBe(false);
  });

  it("grava a cor do RGB do PC e volta ao padrão sem o campo", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.setSlotItem("pc", "gabinete-a");
    actions.setPcRgb("#FF3D3D");
    expect(store.getState().scene.itens).toEqual([{ slot: "pc", produto_id: "gabinete-a", config: { rgb: "#ff3d3d" } }]);
    actions.setPcRgb("ambiente");
    const { scene } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([{ slot: "pc", produto_id: "gabinete-a", config: { rgb: "ambiente" } }]);
    actions.setPcRgb(null);
    expect(store.getState().scene.itens).toEqual([{ slot: "pc", produto_id: "gabinete-a", config: {} }]);
    expect(() => store.getState().setPcRgb("vermelho")).toThrow(SceneEditError);
  });

  it("acrescenta o extra da mesma superfície ao lado do outro, sem trocar", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addExtra(product("luminaria", "lamp"));
    actions.addExtra(product("headset", "headset"));
    expect(store.getState().scene.itens).toEqual([
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "headset" },
    ]);
  });

  it("recusa o extra onde ele não cabe, com o motivo, sem mudar a cena", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    expect(() => store.getState().addExtra(product("luminaria", "lamp"), "prateleira")).toThrow(
      "Ligue a prateleira na seção Quarto.",
    );
    expect(store.getState().scene).toBe(before);
  });

  it("\"Onde fica\": leva o extra para a prateleira ligada e recusa a superfície que não cabe", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.addExtra(product("luminaria", "lamp"));
    expect(() => actions.setExtraSurface("luminaria", "prateleira")).toThrow("Ligue a prateleira na seção Quarto.");
    actions.setWallShelf(true);
    store.getState().setExtraSurface("luminaria", "prateleira");
    expect(store.getState().scene.itens).toEqual([{ slot: "extra", produto_id: "luminaria", superficie: "prateleira" }]);
    expect(() => store.getState().setExtraSurface("sumiu", "mesa")).toThrow(SceneEditError);
  });

  it("edição sem efeito não avisa os ouvintes", () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().removeSlotItem("cadeira");
    store.getState().rememberProducts([]);
    expect(listener).not.toHaveBeenCalled();
  });

  it("argumento inválido lança erro sem mudar o estado", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    expect(() => store.getState().setSlotColor("teclado", "#000000")).toThrow(SceneEditError);
    expect(() => store.getState().setWallColor("azul")).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
  });
});

describe("store da cena, ações sem efeito", () => {
  /** Cena com tudo que as ações abaixo tocam, já com as cores escolhidas. */
  function storeWithScene() {
    const store = createSceneStore({
      ...createEmptyScene(),
      quarto: { modelo: "room_basic", cor_parede: "#101010" },
      mesa: { modelo: "desk_120", cor: "#202020" },
      itens: [
        { slot: "pc", produto_id: "gabinete-a", config: { cpu: "ryzen", cor: "#ffffff" } },
        { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
        { slot: "teclado", produto_id: "teclado-a", cor: "#aabbcc" },
        { slot: "mouse", produto_id: "mouse-a" },
        { slot: "extra", produto_id: "luminaria", cor: "#123456" },
        { slot: "extra", produto_id: "planta" },
      ],
    });
    store.getState().rememberProducts([product("luminaria", "lamp"), product("planta", "plant")]);
    return store;
  }

  type Store = ReturnType<typeof storeWithScene>;
  const noOps: [string, (store: Store) => void][] = [
    ["selectGroup com o grupo atual", (s) => s.getState().selectGroup(null)],
    ["setSlotItem com o mesmo produto", (s) => s.getState().setSlotItem("teclado", "teclado-a")],
    ["removeSlotItem de slot vazio", (s) => s.getState().removeSlotItem("cadeira")],
    ["addExtra do extra que já está", (s) => s.getState().addExtra(product("luminaria", "lamp"))],
    ["removeExtra de extra ausente", (s) => s.getState().removeExtra("poster")],
    ["setSlotColor com a mesma cor", (s) => s.getState().setSlotColor("teclado", "#aabbcc")],
    ["setSlotColor com a mesma cor em maiúsculas", (s) => s.getState().setSlotColor("teclado", "#AABBCC")],
    ["setSlotColor null sem cor", (s) => s.getState().setSlotColor("mouse", null)],
    ["setSlotColor do PC com a mesma cor", (s) => s.getState().setSlotColor("pc", "#ffffff")],
    ["setExtraColor com a mesma cor", (s) => s.getState().setExtraColor("luminaria", "#123456")],
    ["setExtraColor null sem cor", (s) => s.getState().setExtraColor("planta", null)],
    ["setWallColor com a mesma cor", (s) => s.getState().setWallColor("#101010")],
    ["setDeskColor com a mesma cor", (s) => s.getState().setDeskColor("#202020")],
    ["addSecondMonitor com dois monitores", (s) => s.getState().addSecondMonitor()],
    ["setMonitorOrientation com a mesma orientação", (s) => s.getState().setMonitorOrientation(1, "paisagem")],
    ["setKeyboardFormat null no Auto", (s) => s.getState().setKeyboardFormat(null)],
    ["setPcPart com a mesma peça", (s) => s.getState().setPcPart("cpu", "ryzen")],
    ["setPcPart null de peça ausente", (s) => s.getState().setPcPart("gpu", null)],
    ["removePcStorage sem armazenamento", (s) => s.getState().removePcStorage(0)],
    ["removeRoomLight sem luz colorida", (s) => s.getState().removeRoomLight()],
    ["rememberProducts vazio", (s) => s.getState().rememberProducts([])],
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
    expect(() => store.getState().setSlotItem("mouse", "Mouse B")).toThrow(SceneEditError);
    expect(() => store.getState().setExtraColor("luminaria", "verde")).toThrow(SceneEditError);
    expect(() => store.getState().setMonitorOrientation(0, "deitado" as never)).toThrow(SceneEditError);
    expect(() => store.getState().setRoomLightIntensity(0.5)).toThrow(SceneEditError);
    expect(() => store.getState().setRoomLightColor("roxo")).toThrow(SceneEditError);
    expect(listener).not.toHaveBeenCalled();
  });

  it("uma ação com efeito avisa uma vez só", () => {
    const store = storeWithScene();
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setSlotItem("cadeira", "cadeira-a");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("o formato do teclado vai para a cena, e o Auto o tira", () => {
    const store = storeWithScene();
    const keyboard = () => store.getState().scene.itens.find((item) => item.slot === "teclado");
    store.getState().setKeyboardFormat("60");
    expect(keyboard()).toEqual({ slot: "teclado", produto_id: "teclado-a", cor: "#aabbcc", formato: "60" });
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setKeyboardFormat("60");
    expect(listener).not.toHaveBeenCalled();
    store.getState().setKeyboardFormat(null);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(keyboard()).toEqual({ slot: "teclado", produto_id: "teclado-a", cor: "#aabbcc" });
  });
});

describe("cache de produtos do store", () => {
  it("guarda por id, troca a versão antiga e não muda o mapa anterior", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().rememberProducts([product("a", "lamp"), product("b", "plant")]);
    const first = store.getState().products;
    const renamed = { ...product("a", "lamp"), nome: "Luminária nova" };
    store.getState().rememberProducts([renamed]);

    const { products } = store.getState();
    expect(products).not.toBe(first);
    expect(first.get("a")?.nome).toBe("a");
    expect(products.get("a")).toBe(renamed);
    expect([...products.keys()]).toEqual(["a", "b"]);
  });

  it("nasce com as peças recebidas (lidas no servidor) no cache", () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [{ slot: "extra", produto_id: "a" }],
    };
    const lamp = product("a", "lamp");
    const store = createSceneStore(scene, [lamp, product("b", "plant")]);
    expect(store.getState().scene).toBe(scene);
    expect(store.getState().products.get("a")).toBe(lamp);
    expect([...store.getState().products.keys()]).toEqual(["a", "b"]);

    // O extra da mesma superfície se soma ao que já estava.
    store.getState().addExtra(product("c", "lamp"));
    expect(store.getState().scene.itens).toEqual([
      { slot: "extra", produto_id: "a" },
      { slot: "extra", produto_id: "c" },
    ]);
  });

  it("guardar peças não mexe na cena", () => {
    const store = createSceneStore(createEmptyScene());
    const scene = store.getState().scene;
    store.getState().rememberProducts([product("a", "lamp")]);
    expect(store.getState().scene).toBe(scene);
  });

  it("extra da cena ainda não visto não é trocado por superfície", () => {
    const store = createSceneStore({
      ...createEmptyScene(),
      itens: [{ slot: "extra", produto_id: "luminaria" }],
    });
    store.getState().addExtra(product("headset", "headset"));
    expect(store.getState().scene.itens).toEqual([
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "headset" },
    ]);
  });

  it("addExtra guarda a peça no cache: o próximo extra da mesma superfície se soma", () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().addExtra(product("luminaria", "lamp"));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().products.get("luminaria")?.categoria).toBe("lamp");
    store.getState().addExtra(product("headset", "headset"));
    expect(store.getState().scene.itens).toEqual([
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "headset" },
    ]);
  });

  it("peça já no cache fica com a versão do cache", () => {
    const store = createSceneStore(createEmptyScene());
    const cached = product("luminaria", "lamp");
    store.getState().rememberProducts([cached]);
    store.getState().addExtra({ ...cached, nome: "outra versão" });
    expect(store.getState().products.get("luminaria")).toBe(cached);
  });
});

describe("chooseProduct", () => {
  it("põe cada peça onde a categoria manda e guarda no cache", () => {
    const store = createSceneStore(createEmptyScene());
    const choose = (id: string, categoria: CategoryId) =>
      store.getState().chooseProduct(product(id, categoria));
    choose("gabinete-a", "pc_case");
    choose("ryzen", "cpu");
    choose("rtx", "gpu");
    choose("ddr5", "ram");
    choose("fonte-750", "psu");
    choose("ssd", "storage");
    choose("ssd", "storage");
    choose("monitor-a", "monitor");
    choose("teclado-a", "keyboard");
    choose("mouse-a", "mouse");
    choose("cadeira-a", "chair");
    choose("luminaria", "lamp");
    choose("planta", "plant");
    choose("headset", "headset");

    const { scene, products } = store.getState();
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(scene.itens).toEqual([
      {
        slot: "pc",
        produto_id: "gabinete-a",
        config: { cpu: "ryzen", gpu: "rtx", ram: "ddr5", fonte: "fonte-750", armazenamento: ["ssd", "ssd"] },
      },
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
      { slot: "teclado", produto_id: "teclado-a" },
      { slot: "mouse", produto_id: "mouse-a" },
      { slot: "cadeira", produto_id: "cadeira-a" },
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "headset" },
    ]);
    expect(products.size).toBe(13);
  });

  it("põe o tapete no slot dele; outro tamanho mantém a cor escolhida", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().chooseProduct(product("desk-mat-90x40-preto", "deskmat"));
    store.getState().setSlotColor("tapete", "#c0392b");
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setDeskmatSize(product("desk-mat-120x60-preto", "deskmat"));
    expect(listener).toHaveBeenCalledTimes(1);
    const { scene, products } = store.getState();
    expect(scene.itens).toEqual([
      { slot: "tapete", produto_id: "desk-mat-120x60-preto", cor: "#c0392b" },
    ]);
    expect(products.has("desk-mat-120x60-preto")).toBe(true);
    expect(parseScene(scene)).toEqual({ ok: true, scene });
  });

  it("trocar o tamanho sem tapete lança erro e não muda nada", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState();
    expect(() => store.getState().setDeskmatSize(product("desk-mat-120x60-preto", "deskmat"))).toThrow(
      SceneEditError,
    );
    expect(store.getState()).toBe(before);
  });

  it("troca o produto do slot e avisa uma vez só por escolha", () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().chooseProduct(product("teclado-a", "keyboard"));
    store.getState().chooseProduct(product("teclado-b", "keyboard"));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.getState().scene.itens).toEqual([{ slot: "teclado", produto_id: "teclado-b" }]);
  });

  it("escolher de novo o que já está, com a peça no cache, não avisa", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().chooseProduct(product("teclado-a", "keyboard"));
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().chooseProduct(product("teclado-a", "keyboard"));
    expect(listener).not.toHaveBeenCalled();
  });

  it("peça do PC sem gabinete lança erro e não guarda nada", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState();
    expect(() => store.getState().chooseProduct(product("rtx", "gpu"))).toThrow(SceneEditError);
    expect(store.getState()).toBe(before);
    expect(store.getState().products.size).toBe(0);
  });
});

describe("monitores pelo store", () => {
  function monitor(id: string, escala?: { x: number; y: number }): PublicProduct {
    return { ...product(id, "monitor"), modelo_3d_id: "monitor_27_flat", params_3d: escala ? { escala } : {} };
  }
  const m27 = monitor("monitor-27");
  const m24 = monitor("monitor-24", { x: 0.89, y: 0.89 });
  const ultrawide = monitor("monitor-34-uw", { x: 1.33, y: 0.99 });
  const superwide = monitor("monitor-49", { x: 2, y: 1 });
  const at = (produto_id: string, orientacao: "paisagem" | "retrato") =>
    ({ slot: "monitor", produto_id, orientacao }) as const;

  it("adiciona o segundo, vira um para retrato e tira o principal: o segundo passa a ser o principal", () => {
    const store = createSceneStore(createEmptyScene());
    const actions = store.getState();
    actions.setMonitor(0, m27);
    actions.addSecondMonitor();
    actions.setMonitor(1, m24);
    actions.setMonitorOrientation(1, "retrato");
    expect(store.getState().scene.itens).toEqual([at("monitor-27", "paisagem"), at("monitor-24", "retrato")]);
    actions.removeMonitor(0);
    const { scene } = store.getState();
    expect(scene.itens).toEqual([at("monitor-24", "retrato")]);
    expect(parseScene(scene)).toEqual({ ok: true, scene });
    expect(store.getState().products.get("monitor-24")).toBe(m24);
  });

  it.each([
    ["ultrawide 34\"", ultrawide],
    ["super ultrawide 49\"", superwide],
  ])("escolher um %s num monitor em retrato o põe em paisagem", (_label, wide) => {
    const store = createSceneStore({
      ...createEmptyScene(),
      itens: [at("monitor-27", "retrato"), at("monitor-24", "retrato")],
    });
    store.getState().setMonitor(1, wide);
    expect(store.getState().scene.itens).toEqual([at("monitor-27", "retrato"), at(wide.id, "paisagem")]);
    store.getState().setMonitor(0, wide);
    expect(store.getState().scene.itens).toEqual([at(wide.id, "paisagem"), at(wide.id, "paisagem")]);
  });

  it("pela busca (chooseProduct), o ultrawide também entra em paisagem no principal", () => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at("monitor-27", "retrato")] });
    store.getState().chooseProduct(ultrawide);
    expect(store.getState().scene.itens).toEqual([at(ultrawide.id, "paisagem")]);
  });

  it("um 16:9 escolhido num monitor em retrato continua em retrato", () => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at("monitor-27", "retrato")] });
    store.getState().setMonitor(0, m24);
    expect(store.getState().scene.itens).toEqual([at("monitor-24", "retrato")]);
  });

  it("virar para a orientação que já está não avisa quem ouve o store", () => {
    const store = createSceneStore({ ...createEmptyScene(), itens: [at("monitor-27", "retrato")] });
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
    const at = (produto_id: string, orientacao: "paisagem" | "retrato") =>
      ({ slot: "monitor", produto_id, orientacao }) as const;
    const store = createSceneStore({ ...createEmptyScene(), itens: [at("monitor-a", "paisagem"), at("monitor-b", "retrato")] });
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().setMonitorWallpaper(0, "floresta");
    store.getState().setMonitorWallpaper(1, "galaxia");
    expect(store.getState().scene.itens).toEqual([
      { ...at("monitor-a", "paisagem"), papel_de_parede: "floresta" },
      { ...at("monitor-b", "retrato"), papel_de_parede: "galaxia" },
    ]);
    expect(listener).toHaveBeenCalledTimes(2);
    store.getState().setMonitorWallpaper(1, "galaxia");
    expect(listener).toHaveBeenCalledTimes(2);
    store.getState().setMonitorWallpaper(0, null);
    expect(store.getState().scene.itens[0]).toEqual(at("monitor-a", "paisagem"));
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
