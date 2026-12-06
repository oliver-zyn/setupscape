import { describe, expect, it } from "vitest";
import { migrateSceneV1, migrateSceneV2 } from "./migrate";
import { parseScene, SceneSchema, type Scene, type SceneV1, type SceneV2 } from "./schema";

const V1: SceneV1 = {
  versao: 1,
  quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
  mesa: { modelo: "desk_140", cor: "#1e1f24" },
  itens: [
    { slot: "pc", produto_id: "gabinete", config: { gpu: "rtx", cor: "#ffffff" } },
    { slot: "monitor", produto_id: "monitor-27", quantidade: 2 },
    { slot: "tapete", produto_id: "desk-mat", cor: "#c0392b" },
    { slot: "extra", produto_id: "planta" },
  ],
};

const paisagem = (produto_id: string) => ({ slot: "monitor", produto_id, orientacao: "paisagem" }) as const;

function parsed(input: unknown): Scene {
  const result = parseScene(input);
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

describe("migração da versão 1 para a 2", () => {
  it("quantidade 2 vira dois monitores iguais em paisagem, no mesmo lugar da lista", () => {
    expect(migrateSceneV1(V1)).toEqual({
      versao: 2,
      quarto: V1.quarto,
      mesa: V1.mesa,
      itens: [V1.itens[0], paisagem("monitor-27"), paisagem("monitor-27"), V1.itens[2], V1.itens[3]],
    });
  });

  it("quantidade 1 vira um monitor em paisagem; sem monitor, a lista fica igual", () => {
    const one: SceneV1 = { ...V1, itens: [{ slot: "monitor", produto_id: "m", quantidade: 1 }] };
    expect(migrateSceneV1(one).itens).toEqual([paisagem("m")]);
    const none: SceneV1 = { ...V1, itens: [{ slot: "extra", produto_id: "poster" }] };
    expect(migrateSceneV1(none).itens).toEqual(none.itens);
  });

  it("não mexe na entrada", () => {
    const copy = structuredClone(V1);
    migrateSceneV1(copy);
    expect(copy).toEqual(V1);
  });

  it("parseScene lê a versão 1 (quantidade ausente vale 1, mesa sem modelo vira a desk_120) e devolve a 3", () => {
    const scene = parsed({
      versao: 1,
      quarto: { cor_parede: "#FFFFFF" },
      mesa: { cor: "#000000" },
      itens: [{ slot: "monitor", produto_id: "m" }],
    });
    expect(scene).toEqual({
      versao: 3,
      quarto: { modelo: "room_basic", cor_parede: "#ffffff" },
      mesa: { modelo: "desk_120", cor: "#000000" },
      itens: [paisagem("m")],
    });
  });

  it("a cena migrada passa de novo em parseScene sem mudar (gravar a v3 e reabrir dá o mesmo)", () => {
    const scene = parsed(V1);
    expect(parsed(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("cada versão aceita só o próprio formato do monitor", () => {
    const v1 = (item: unknown) => parseScene({ ...V1, itens: [item] });
    const v2 = (item: unknown) => parseScene({ ...V1, versao: 2, itens: [item] });
    expect(v1({ slot: "monitor", produto_id: "m", quantidade: 3 })).toEqual({
      ok: false,
      error: "itens[0].quantidade: quantidade inválida: use 1 ou 2",
    });
    expect(v1({ slot: "monitor", produto_id: "m", orientacao: "retrato" }).ok).toBe(false);
    expect(v2({ slot: "monitor", produto_id: "m", quantidade: 2 }).ok).toBe(false);
    expect(v2({ slot: "monitor", produto_id: "m", orientacao: "deitado" })).toEqual({
      ok: false,
      error: "itens[0].orientacao: orientação inválida: use paisagem ou retrato",
    });
  });

  it("a versão 1 aceita um item de monitor; a 2, dois", () => {
    const monitor = { slot: "monitor", produto_id: "m" };
    expect(parseScene({ ...V1, itens: [monitor, monitor] }).ok).toBe(false);
    expect(parsed({ ...V1, versao: 2, itens: [monitor, monitor] }).itens).toEqual([paisagem("m"), paisagem("m")]);
    expect(parseScene({ ...V1, versao: 2, itens: [monitor, monitor, monitor] }).ok).toBe(false);
  });
});

describe("migração da versão 1: limites e recusas", () => {
  /** Uma v1 cheia: 9 itens, o limite antigo, com o monitor em quantidade 2. */
  const FULL_V1 = {
    versao: 1,
    quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
    mesa: { modelo: "desk_160", cor: "#f1f1f1" },
    itens: [
      { slot: "pc", produto_id: "gabinete", config: { gpu: "rtx" } },
      { slot: "monitor", produto_id: "monitor-27", quantidade: 2 },
      { slot: "teclado", produto_id: "teclado", cor: "#111111" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "tapete", produto_id: "desk-mat" },
      { slot: "cadeira", produto_id: "cadeira" },
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "headset" },
    ],
  };

  it("a v1 com 9 itens (o limite antigo) e quantidade 2 vira uma v3 com 10, que o schema atual aceita", () => {
    const scene = parsed(FULL_V1);
    expect(scene.itens).toHaveLength(10);
    expect(scene.itens.filter((item) => item.slot === "monitor")).toEqual([
      paisagem("monitor-27"),
      paisagem("monitor-27"),
    ]);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("a v1 com 10 itens continua recusada pelo limite de cada slot da v1", () => {
    const ten = { ...FULL_V1, itens: [...FULL_V1.itens, { slot: "extra", produto_id: "poster" }] };
    expect(parseScene(ten)).toEqual({
      ok: false,
      error: 'itens[9].slot: o slot "extra" aceita no máximo 3 itens',
    });
  });

  it.each([
    ["quantidade 2", 2],
    ["quantidade 1", 1],
  ])("a v2 com %s é recusada com a chave apontada, em pt-BR", (_label, quantidade) => {
    expect(
      parseScene({ ...V1, versao: 2, itens: [{ slot: "monitor", produto_id: "m", quantidade }] }),
    ).toEqual({ ok: false, error: 'itens[0]: chave desconhecida: "quantidade"' });
  });

  it("a v2 com 3 monitores é recusada no terceiro, em pt-BR", () => {
    const monitor = paisagem("m");
    expect(parseScene({ ...V1, versao: 2, itens: [monitor, monitor, monitor] })).toEqual({
      ok: false,
      error: 'itens[2].slot: o slot "monitor" aceita no máximo 2 itens',
    });
  });

  it("a v1 com orientação é recusada: a orientação só existe na v2", () => {
    expect(
      parseScene({ ...V1, itens: [{ slot: "monitor", produto_id: "m", orientacao: "paisagem" }] }),
    ).toEqual({ ok: false, error: 'itens[0]: chave desconhecida: "orientacao"' });
  });

  it.each([
    ["v4", 4],
    ["v0", 0],
    ["versão em texto", "2"],
    ["versão nula", null],
    ["versão fracionária", 1.5],
  ])("%s é recusada no campo versao, sem migrar", (_label, versao) => {
    expect(parseScene({ ...V1, versao, itens: [] })).toEqual({
      ok: false,
      error: "versao: Entrada inválida: esperava 3",
    });
  });

  it("sem versão também é recusada", () => {
    const withoutVersion: Record<string, unknown> = { ...V1, itens: [] };
    delete withoutVersion.versao;
    expect(parseScene(withoutVersion)).toEqual({
      ok: false,
      error: "versao: Entrada inválida: esperava 3",
    });
  });

  it("idempotente: a v3 (com retrato e dois monitores diferentes) passa por parseScene sem mudar", () => {
    const v3: Scene = {
      versao: 3,
      quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
      mesa: { modelo: "desk_l", cor: "#1e1f24" },
      itens: [
        { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
        { slot: "monitor", produto_id: "monitor-24", orientacao: "retrato" },
        { slot: "extra", produto_id: "planta" },
      ],
    };
    const once = parsed(v3);
    expect(once).toEqual(v3);
    expect(parsed(JSON.parse(JSON.stringify(once)))).toEqual(once);
    expect(parsed(parsed(FULL_V1))).toEqual(parsed(FULL_V1));
  });

  it("a ordem dos itens que não são monitor não muda com a migração", () => {
    const scene = parsed(FULL_V1);
    expect(scene.itens.map((item) => item.slot)).toEqual([
      "pc",
      "monitor",
      "monitor",
      "teclado",
      "mouse",
      "tapete",
      "cadeira",
      "extra",
      "extra",
      "extra",
    ]);
  });
});

describe("migração da versão 2 para a 3", () => {
  /** Uma v2 como o site gravava: dois monitores (um em retrato), teclado com formato, 3 extras. */
  const V2: SceneV2 = {
    versao: 2,
    quarto: { modelo: "room_basic", cor_parede: "#41485d" },
    mesa: { modelo: "desk_160", cor: "#1e1f24" },
    itens: [
      { slot: "pc", produto_id: "gabinete", config: { gpu: "rtx", armazenamento: ["ssd"], cor: "#ffffff" } },
      { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor-24", orientacao: "retrato" },
      { slot: "teclado", produto_id: "teclado", formato: "tkl", cor: "#111111" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "tapete", produto_id: "desk-mat", cor: "#c0392b" },
      { slot: "cadeira", produto_id: "cadeira" },
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "luminaria", cor: "#ffcc00" },
      { slot: "extra", produto_id: "poster" },
    ],
  };

  it("só a versão muda: nenhum campo novo, nada some", () => {
    const migrated = migrateSceneV2(V2);
    expect(migrated).toEqual({ ...V2, versao: 3 });
    expect(JSON.stringify(migrated)).toBe(JSON.stringify({ ...V2, versao: 3 }));
  });

  it("não escreve suporte no monitor nem superfície no extra", () => {
    const { itens } = migrateSceneV2(V2);
    for (const item of itens) {
      expect(Object.hasOwn(item, "suporte")).toBe(false);
      expect(Object.hasOwn(item, "superficie")).toBe(false);
    }
  });

  it("não mexe na entrada", () => {
    const copy = structuredClone(V2);
    migrateSceneV2(copy);
    expect(copy).toEqual(V2);
  });

  it("parseScene lê a v2 e devolve a mesma cena na v3", () => {
    expect(parsed(structuredClone(V2))).toEqual({ ...V2, versao: 3 });
  });

  it("a v1 passa pela v2 e chega na v3", () => {
    expect(parsed(V1)).toEqual(migrateSceneV2(migrateSceneV1(V1)));
    expect(parsed(V1).versao).toBe(3);
  });

  it("gravar a v3 migrada e reabrir dá o mesmo", () => {
    const scene = parsed(structuredClone(V2));
    expect(parsed(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it.each([
    ["suporte no monitor", { slot: "monitor", produto_id: "m", suporte: "braco" }, "suporte"],
    ["suporte pe no monitor", { slot: "monitor", produto_id: "m", suporte: "pe" }, "suporte"],
    ["superfície no extra", { slot: "extra", produto_id: "planta", superficie: "mesa" }, "superficie"],
  ])("a v2 com %s é recusada: o campo só existe na v3", (_label, item, key) => {
    expect(parseScene({ ...V2, itens: [item] })).toEqual({
      ok: false,
      error: `itens[0]: chave desconhecida: "${key}"`,
    });
  });

  it("a v1 com suporte também é recusada", () => {
    expect(parseScene({ ...V1, itens: [{ slot: "monitor", produto_id: "m", suporte: "braco" }] })).toEqual({
      ok: false,
      error: 'itens[0]: chave desconhecida: "suporte"',
    });
  });

  it("a v2 continua com 3 extras e 10 itens; a v3 aceita mais extras", () => {
    const fourExtras = Array.from({ length: 4 }, (_, index) => ({ slot: "extra", produto_id: `extra-${index}` }));
    expect(parseScene({ ...V2, itens: fourExtras })).toEqual({
      ok: false,
      error: 'itens[3].slot: o slot "extra" aceita no máximo 3 itens',
    });
    expect(parseScene({ ...V2, itens: [...V2.itens, { slot: "extra", produto_id: "headset" }] })).toEqual({
      ok: false,
      error: "itens: a cena aceita no máximo 10 itens",
    });
    expect(parsed({ ...V2, versao: 3, itens: fourExtras }).itens).toHaveLength(4);
  });
});

describe("migração: a luz colorida do quarto", () => {
  it("a v1 e a v2 chegam na v3 sem ambiente: o quarto fica sem luz colorida, como era", () => {
    const v2: SceneV2 = { versao: 2, quarto: V1.quarto, mesa: V1.mesa, itens: [paisagem("monitor-27")] };
    for (const input of [V1, v2]) {
      const scene = parsed(structuredClone(input));
      expect(scene.versao).toBe(3);
      expect(Object.hasOwn(scene, "ambiente")).toBe(false);
    }
    expect(Object.hasOwn(migrateSceneV2(v2), "ambiente")).toBe(false);
  });

  it("a v3 com ambiente passa por parseScene sem mudar", () => {
    const scene = parsed({ ...parsed(V1), ambiente: { cor: "#9050ff", intensidade: 0.8 } });
    expect(scene.ambiente).toEqual({ cor: "#9050ff", intensidade: 0.8 });
    expect(parsed(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });
});

describe("migração: as fitas de LED", () => {
  it("a v1 e a v2 chegam na v3 sem fitas: a cena fica sem fitas, como era", () => {
    const v2: SceneV2 = { versao: 2, quarto: V1.quarto, mesa: V1.mesa, itens: [paisagem("monitor-27")] };
    for (const input of [V1, v2]) {
      const scene = parsed(structuredClone(input));
      expect(scene.versao).toBe(3);
      expect(Object.hasOwn(scene, "fitas")).toBe(false);
    }
    expect(Object.hasOwn(migrateSceneV2(v2), "fitas")).toBe(false);
  });

  it("a v3 com fitas e luz do quarto passa por parseScene sem mudar", () => {
    const scene = parsed({
      ...parsed(V1),
      ambiente: { cor: "#9050ff", intensidade: 0.8 },
      fitas: { mesa: true, monitor: true, cor: "#2cc8e8" },
    });
    expect(scene.fitas).toEqual({ mesa: true, monitor: true, cor: "#2cc8e8" });
    expect(parsed(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });
});

describe("migração: posição do gabinete e lado do gaveteiro", () => {
  const V2_DRAWERS: SceneV2 = {
    versao: 2,
    quarto: { modelo: "room_basic", cor_parede: "#41485d" },
    mesa: { modelo: "desk_120_drawers", cor: "#1e1f24" },
    itens: [{ slot: "pc", produto_id: "gabinete", config: { gpu: "rtx" } }],
  };

  it("a v2 e a v1 migram sem posição no PC nem lado do gaveteiro", () => {
    for (const scene of [parsed(structuredClone(V2_DRAWERS)), parsed(V1)]) {
      expect(Object.hasOwn(scene.mesa, "gaveteiro")).toBe(false);
      for (const item of scene.itens) {
        expect(Object.hasOwn(item, "posicao")).toBe(false);
      }
    }
    expect(parsed(structuredClone(V2_DRAWERS))).toEqual({ ...V2_DRAWERS, versao: 3 });
  });

  it("a v2 e a v1 com os campos são recusadas: eles só existem na v3", () => {
    const pc = { slot: "pc", produto_id: "gabinete", config: {}, posicao: "mesa_esquerda" };
    const unknownKey = (key: string, at: string) => ({ ok: false, error: `${at}: chave desconhecida: "${key}"` });
    expect(parseScene({ ...V2_DRAWERS, itens: [pc] })).toEqual(unknownKey("posicao", "itens[0]"));
    expect(parseScene({ ...V1, itens: [pc] })).toEqual(unknownKey("posicao", "itens[0]"));
    const mesa = { ...V2_DRAWERS.mesa, gaveteiro: "direita" };
    expect(parseScene({ ...V2_DRAWERS, mesa })).toEqual(unknownKey("gaveteiro", "mesa"));
    expect(parseScene({ ...V1, mesa })).toEqual(unknownKey("gaveteiro", "mesa"));
  });
});
