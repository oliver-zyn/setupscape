import { describe, expect, it } from "vitest";
import { fitKey, hasPlaceChoice, nominalExtra, placementRuleOf, sameFitScene } from "./extra-fit";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";

/** Uma cena com tudo o que tem cor ou forma: monitor, PC, extras, prateleira, fitas e luz. */
function fullScene(): Scene {
  return {
    ...createEmptyScene(),
    mesa: { modelo: "desk_120_drawers", cor: "#f1f1f1", gaveteiro: "esquerda" },
    ambiente: { cor: "#7c4dff", intensidade: 0.7 },
    fitas: { mesa: true, monitor: true, cor: "#ff00aa" },
    prateleira: { cor: "#ffffff", painel: true, cor_painel: "ambiente" },
    itens: [
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", suporte: "pe", papel_de_parede: "galaxia" },
      { slot: "pc", produto_id: "gabinete-a", config: { cor: "#222222", rgb: "#00ffcc" }, posicao: "chao" },
      { slot: "teclado", produto_id: "teclado-a", cor: "#333333" },
      { slot: "extra", produto_id: "luminaria", cor: "#444444", superficie: "mesa" },
    ],
  };
}

type ItemOf<S extends SceneItem["slot"]> = Extract<SceneItem, { slot: S }>;

/** A cena com o item do `slot` trocado por `change`. */
function withItem<S extends SceneItem["slot"]>(scene: Scene, slot: S, change: (item: ItemOf<S>) => ItemOf<S>): Scene {
  const isSlot = (item: SceneItem): item is ItemOf<S> => item.slot === slot;
  return { ...scene, itens: scene.itens.map((item) => (isSlot(item) ? change(item) : item)) };
}

describe("fitKey", () => {
  const scene = fullScene();

  it("trocar uma cor, o RGB, o papel de parede ou a luz do quarto mantém a chave", () => {
    const looks: Scene[] = [
      { ...scene, quarto: { ...scene.quarto, cor_parede: "#101010" } },
      { ...scene, mesa: { ...scene.mesa, cor: "#202020" } },
      { ...scene, ambiente: { cor: "#00ff00", intensidade: 0.2 } },
      { ...scene, ambiente: undefined },
      { ...scene, fitas: { ...scene.fitas, cor: "#00ff00" } },
      { ...scene, prateleira: { ...scene.prateleira, cor: "#303030", cor_painel: "#00ff00" } },
      withItem(scene, "monitor", (item) => ({ ...item, papel_de_parede: "floresta" })),
      withItem(scene, "pc", (item) => ({ ...item, config: { cor: "#ffffff", rgb: "ambiente" } })),
      withItem(scene, "teclado", (item) => ({ ...item, cor: "#ffffff" })),
      withItem(scene, "extra", (item) => ({ ...item, cor: undefined })),
    ];
    for (const look of looks) expect(fitKey(look)).toBe(fitKey(scene));
  });

  it("trocar peça, superfície, orientação, suporte, posição do PC, gaveteiro, prateleira ou painel muda a chave", () => {
    const shapes: Scene[] = [
      withItem(scene, "extra", (item) => ({ ...item, produto_id: "planta" })),
      withItem(scene, "extra", (item) => ({ ...item, superficie: "prateleira" })),
      withItem(scene, "monitor", (item) => ({ ...item, orientacao: "retrato" })),
      withItem(scene, "monitor", (item) => ({ ...item, suporte: "braco" })),
      withItem(scene, "pc", (item) => ({ ...item, posicao: "mesa_direita" })),
      { ...scene, mesa: { ...scene.mesa, gaveteiro: "direita" } },
      { ...scene, mesa: { ...scene.mesa, modelo: "desk_120" } },
      { ...scene, prateleira: undefined },
      { ...scene, prateleira: { ...scene.prateleira, painel: false } },
      { ...scene, fitas: { ...scene.fitas, mesa: false } },
      { ...scene, itens: scene.itens.slice(0, 3) },
    ];
    const keys = new Set([fitKey(scene), ...shapes.map(fitKey)]);
    expect(keys.size).toBe(shapes.length + 1);
  });
});

describe("sameFitScene", () => {
  it("devolve a mesma cena enquanto só a aparência muda e a nova quando a forma muda", () => {
    const fit = sameFitScene();
    const scene = fullScene();
    expect(fit(scene)).toBe(scene);
    const recolored = { ...scene, quarto: { ...scene.quarto, cor_parede: "#101010" } };
    expect(fit(recolored)).toBe(scene);
    const moved = withItem(recolored, "extra", (item) => ({ ...item, superficie: "prateleira" }));
    expect(fit(moved)).toBe(moved);
  });
});

describe("hasPlaceChoice", () => {
  it("só a categoria com mais de uma superfície tem o que escolher", () => {
    expect(hasPlaceChoice(nominalExtra("lamp"))).toBe(true);
    expect(hasPlaceChoice(nominalExtra("plant"))).toBe(true);
    expect(hasPlaceChoice(nominalExtra("poster"))).toBe(false);
  });

  it("o modelo com regra própria manda: a planta pendente só fica na prateleira, o cacto na mesa ou nela", () => {
    expect(hasPlaceChoice({ categoria: "plant", modelo_3d_id: "plant_hanging" })).toBe(false);
    expect(placementRuleOf({ categoria: "plant", modelo_3d_id: "plant_hanging" })?.permitidas).toEqual(["prateleira"]);
    expect(placementRuleOf({ categoria: "plant", modelo_3d_id: "plant_shelf" })?.permitidas).toEqual([
      "mesa",
      "prateleira",
    ]);
    expect(placementRuleOf({ categoria: "lamp", modelo_3d_id: "lamp_small" })?.permitidas).toEqual(["mesa", "prateleira"]);
    expect(hasPlaceChoice({ categoria: "speaker", modelo_3d_id: "speaker" })).toBe(false);
    expect(placementRuleOf({ categoria: "monitor", modelo_3d_id: null })).toBeNull();
  });
});
