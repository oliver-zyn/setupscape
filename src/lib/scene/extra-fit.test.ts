import { describe, expect, it } from "vitest";
import { SceneEditError, extraItems, extraRule, extraRuleOf, extraSurface } from "./edit";
import {
  addExtraWhereItFits,
  extraPlaceOptions,
  extraVariantFit,
  fitKey,
  hasPlaceChoice,
  sameFitScene,
  setExtraVariantWhereItFits,
} from "./extra-fit";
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
      {
        slot: "monitor",
        formato: "plano",
        tamanho: 27,
        orientacao: "paisagem",
        suporte: "pe",
        papel_de_parede: "galaxia",
      },
      { slot: "pc", tamanho: "medio", cor: "#222222", rgb: "#00ffcc", posicao: "chao", placa_de_video: { ventoinhas: 3 } },
      { slot: "teclado", formato: "full", cor: "#333333" },
      { slot: "extra", tipo: "luminaria", cor: "#444444", superficie: "mesa" },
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

  it("trocar uma cor (da peça ou da placa de vídeo), o RGB, o papel de parede ou a luz do quarto mantém a chave", () => {
    const looks: Scene[] = [
      { ...scene, quarto: { ...scene.quarto, cor_parede: "#101010" } },
      { ...scene, mesa: { ...scene.mesa, cor: "#202020" } },
      { ...scene, ambiente: { cor: "#00ff00", intensidade: 0.2 } },
      { ...scene, ambiente: undefined },
      { ...scene, fitas: { ...scene.fitas, cor: "#00ff00" } },
      { ...scene, prateleira: { ...scene.prateleira, cor: "#303030", cor_painel: "#00ff00" } },
      withItem(scene, "monitor", (item) => ({ ...item, papel_de_parede: "floresta" })),
      withItem(scene, "pc", (item) => ({ ...item, cor: "#ffffff", rgb: "ambiente" })),
      withItem(scene, "pc", (item) => ({ ...item, placa_de_video: { ventoinhas: 3, cor: "#ffffff" } })),
      withItem(scene, "teclado", (item) => ({ ...item, cor: "#ffffff" })),
      withItem(scene, "extra", (item) => ({ ...item, cor: undefined })),
    ];
    for (const look of looks) expect(fitKey(look)).toBe(fitKey(scene));
  });

  it("trocar forma, tamanho, superfície, orientação, suporte, posição do PC, gaveteiro, prateleira ou painel muda a chave", () => {
    const shapes: Scene[] = [
      withItem(scene, "extra", (item) => ({ ...item, tipo: "planta" })),
      withItem(scene, "extra", (item) => ({ ...item, variante: "cogumelo" })),
      withItem(scene, "monitor", (item) => ({ ...item, tamanho: 32 })),
      withItem(scene, "monitor", (item) => ({ ...item, formato: "curvo" })),
      withItem(scene, "pc", (item) => ({ ...item, tamanho: "grande" })),
      withItem(scene, "teclado", (item) => ({ ...item, formato: "60" })),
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
  it("só o tipo com mais de uma superfície tem o que escolher", () => {
    expect(hasPlaceChoice({ tipo: "luminaria" })).toBe(true);
    expect(hasPlaceChoice({ tipo: "planta" })).toBe(true);
    expect(hasPlaceChoice({ tipo: "poster" })).toBe(false);
    expect(hasPlaceChoice({ tipo: "caixas_de_som" })).toBe(false);
  });

  it("a variante com regra própria manda: a planta pendente só fica na prateleira, o cacto na mesa ou nela", () => {
    expect(hasPlaceChoice({ tipo: "planta", variante: "pendente" })).toBe(false);
    expect(extraRule({ tipo: "planta", variante: "pendente" }).permitidas).toEqual(["prateleira"]);
    expect(extraRule({ tipo: "planta", variante: "cacto" }).permitidas).toEqual(["mesa", "prateleira"]);
    expect(extraRule({ tipo: "planta" }).permitidas).toEqual(["chao", "mesa", "prateleira"]);
    expect(extraRule({ tipo: "luminaria", variante: "cogumelo" }).permitidas).toEqual(["mesa", "prateleira"]);
  });

  it("um modelo de outra categoria não troca a regra", () => {
    expect(extraRuleOf("lamp", "plant_hanging")).toEqual(extraRuleOf("lamp"));
  });
});

describe("trocar a variante de um extra", () => {
  const smallPlant: SceneItem = { slot: "extra", tipo: "planta", variante: "pequena", superficie: "chao" };
  const headsets = (count: number, superficie?: "prateleira"): SceneItem[] =>
    Array.from({ length: count }, () => ({ slot: "extra", tipo: "headset", ...(superficie && { superficie }) }));
  const withShelf = (itens: SceneItem[]): Scene => ({ ...createEmptyScene(), prateleira: { cor: "#f1f1f1" }, itens });
  const surfaceOf = (scene: Scene | null, index: number) => scene && extraSurface(extraItems(scene)[index]!);

  it("fica onde está quando a variante nova cabe lá", () => {
    const fit = extraVariantFit(withShelf([smallPlant]), 0, "media", null);
    expect(fit.blocked).toBeNull();
    expect(extraItems(fit.scene!)[0]).toMatchObject({ variante: "media" });
    expect(surfaceOf(fit.scene, 0)).toBe("chao");
  });

  it("vai para a superfície da variante: a planta pendente sai do chão para a prateleira", () => {
    expect(surfaceOf(extraVariantFit(withShelf([smallPlant]), 0, "pendente", null).scene, 0)).toBe("prateleira");
  });

  it("com a mesa cheia, o cacto (mesa ou prateleira) vai para a prateleira", () => {
    const scene = withShelf([...headsets(6), smallPlant]);
    expect(surfaceOf(extraVariantFit(scene, 6, "cacto", null).scene, 6)).toBe("prateleira");
  });

  it("sem lugar que caiba, a variante fica bloqueada com o motivo e a troca é recusada", () => {
    const noShelf: Scene = { ...createEmptyScene(), itens: [smallPlant] };
    expect(extraVariantFit(noShelf, 0, "pendente", null)).toEqual({
      scene: null,
      blocked: "Ligue a prateleira na seção Quarto.",
    });
    expect(() => setExtraVariantWhereItFits(noShelf, 0, "pendente", null)).toThrow(SceneEditError);

    const fullShelf = withShelf([...headsets(4, "prateleira"), smallPlant]);
    expect(extraVariantFit(fullShelf, 4, "pendente", null)).toEqual({
      scene: null,
      blocked: "A prateleira está cheia.",
    });
  });

  it("a variante atual nunca é bloqueada, e variante que não existe é recusada", () => {
    const noShelf: Scene = { ...createEmptyScene(), itens: [smallPlant] };
    expect(extraVariantFit(noShelf, 0, "pequena", null)).toEqual({ scene: noShelf, blocked: null });
    expect(() => extraVariantFit(noShelf, 0, "gigante", null)).toThrow(SceneEditError);
  });
});

describe("extraPlaceOptions com um tipo que não existe", () => {
  it("não tem opção, e acrescentar recusa com o motivo (SceneEditError, nunca um erro solto)", () => {
    const scene = createEmptyScene();
    expect(extraPlaceOptions(scene, { tipo: "vaso" as never }, null)).toEqual([]);
    expect(extraPlaceOptions(scene, 0, null)).toEqual([]);
    expect(() => addExtraWhereItFits(scene, { tipo: "vaso" as never }, null)).toThrow(SceneEditError);
    expect(() => addExtraWhereItFits(scene, { tipo: "poster", variante: "a0" }, null)).toThrow(SceneEditError);
  });
});
