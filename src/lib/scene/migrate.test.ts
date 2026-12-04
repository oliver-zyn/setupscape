import { describe, expect, it } from "vitest";
import { migrateSceneV1 } from "./migrate";
import { parseScene, SceneSchema, type Scene, type SceneV1 } from "./schema";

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

  it("parseScene lê a versão 1 (quantidade ausente vale 1, mesa sem modelo vira a desk_120) e devolve a 2", () => {
    const scene = parsed({
      versao: 1,
      quarto: { cor_parede: "#FFFFFF" },
      mesa: { cor: "#000000" },
      itens: [{ slot: "monitor", produto_id: "m" }],
    });
    expect(scene).toEqual({
      versao: 2,
      quarto: { modelo: "room_basic", cor_parede: "#ffffff" },
      mesa: { modelo: "desk_120", cor: "#000000" },
      itens: [paisagem("m")],
    });
  });

  it("a cena migrada passa de novo em parseScene sem mudar (gravar a v2 e reabrir dá o mesmo)", () => {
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

  it("a v1 com 9 itens (o limite antigo) e quantidade 2 vira uma v2 com 10, que o schema atual aceita", () => {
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
    ["v3", 3],
    ["v0", 0],
    ["versão em texto", "2"],
    ["versão nula", null],
    ["versão fracionária", 1.5],
  ])("%s é recusada no campo versao, sem migrar", (_label, versao) => {
    expect(parseScene({ ...V1, versao, itens: [] })).toEqual({
      ok: false,
      error: "versao: Entrada inválida: esperava 2",
    });
  });

  it("sem versão também é recusada", () => {
    const withoutVersion: Record<string, unknown> = { ...V1, itens: [] };
    delete withoutVersion.versao;
    expect(parseScene(withoutVersion)).toEqual({
      ok: false,
      error: "versao: Entrada inválida: esperava 2",
    });
  });

  it("idempotente: a v2 (com retrato e dois monitores diferentes) passa por parseScene sem mudar", () => {
    const v2: Scene = {
      versao: 2,
      quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
      mesa: { modelo: "desk_l", cor: "#1e1f24" },
      itens: [
        { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
        { slot: "monitor", produto_id: "monitor-24", orientacao: "retrato" },
        { slot: "extra", produto_id: "planta" },
      ],
    };
    const once = parsed(v2);
    expect(once).toEqual(v2);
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
