import { describe, expect, it } from "vitest";
import type { CategoryId } from "./categories";
import { createMemoryCatalogRepository } from "./memory-repository";
import type { Product } from "./product";
import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "./repository";

function product(id: string, categoria: CategoryId, nome: string, marca = "Genérica"): Product {
  return {
    id,
    categoria,
    nome,
    marca,
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    fonte: "manual",
  };
}

const CATALOG = [
  product("rtx-4070", "gpu", "GeForce RTX 4070", "NVIDIA"),
  product("rtx-4060", "gpu", "GeForce RTX 4060", "NVIDIA"),
  product("strix-4070-ti", "gpu", "ROG Strix RTX 4070 Ti", "ASUS"),
  product("rx-7800", "gpu", "Radeon RX 7800 XT", "AMD"),
  product("rx-7900-xfx", "gpu", "Radeon RX 7900 XT 3x Displayport", "XFX"),
  product("rtx-5080-colado", "gpu", "RTX5080 Gamer", "Zotac"),
  product("luminaria", "lamp", "Luminária articulada"),
  product("cadeira", "chair", "Cadeira Ergonomica", "Conforto"),
  product("cadeira-rtx", "chair", "Cadeira RTX", "Conforto"),
];

const repo = createMemoryCatalogRepository(CATALOG);

async function ids(texto: string, categoria: CategoryId = "gpu") {
  const result = await repo.search({ categoria, texto });
  return result.produtos.map((p) => p.id);
}

describe("busca por texto", () => {
  it("exige todas as palavras, em qualquer ordem", async () => {
    expect(await ids("rtx 4070")).toEqual(["rtx-4070", "strix-4070-ti"]);
    expect(await ids("4070 RTX")).toEqual(["rtx-4070", "strix-4070-ti"]);
    expect(await ids("4070 radeon")).toEqual([]);
  });

  it("ignora espaços e pontuação dentro da palavra", async () => {
    expect(await ids("rtx4070")).toEqual(["rtx-4070", "strix-4070-ti"]);
    expect(await ids("4070-ti")).toEqual(["strix-4070-ti"]);
    expect(await ids("7800xt")).toEqual(["rx-7800"]);
  });

  it("casa com o começo das palavras, separando letras de números", async () => {
    expect(await ids("5080")).toEqual(["rtx-5080-colado"]);
    expect(await ids("gef")).toEqual(["rtx-4060", "rtx-4070"]);
    expect(await ids("force")).toEqual([]);
  });

  it("não junta o fim de uma palavra com o começo da outra", async () => {
    expect(await ids("rtx")).not.toContain("rx-7900-xfx");
    expect(await ids("xfx")).toEqual(["rx-7900-xfx"]);
  });

  it("não diferencia maiúsculas", async () => {
    expect(await ids("GEFORCE")).toEqual(["rtx-4060", "rtx-4070"]);
  });

  it("procura também na marca", async () => {
    expect(await ids("asus")).toEqual(["strix-4070-ti"]);
    expect(await ids("generica", "lamp")).toEqual(["luminaria"]);
  });

  it("não diferencia acentos, nem na busca nem na peça", async () => {
    expect(await ids("luminaria", "lamp")).toEqual(["luminaria"]);
    expect(await ids("LUMINÁRIA", "lamp")).toEqual(["luminaria"]);
    expect(await ids("ergonômica", "chair")).toEqual(["cadeira"]);
  });

  it("dobra ç, til e maiúsculas acentuadas dos dois lados", async () => {
    const extras = createMemoryCatalogRepository([
      product("coracao", "poster", "Pôster Coração Ação", "Criação"),
    ]);
    const search = async (texto: string) =>
      (await extras.search({ categoria: "poster", texto })).produtos.map((p) => p.id);
    expect(await search("coracao acao")).toEqual(["coracao"]);
    expect(await search("CORAÇÃO")).toEqual(["coracao"]);
    expect(await search("poster criacao")).toEqual(["coracao"]);
    expect(await search("racao")).toEqual([]);
  });

  it("fica dentro da categoria pedida", async () => {
    expect(await ids("rtx", "chair")).toEqual(["cadeira-rtx"]);
    expect(await ids("rtx", "lamp")).toEqual([]);
    expect(await ids("", "poster")).toEqual([]);
  });

  it("sem texto, ou só com pontuação, lista a categoria inteira", async () => {
    expect(await ids("")).toHaveLength(6);
    expect(await ids(" !? ")).toHaveLength(6);
  });
});

describe("ordem e paginação", () => {
  const many = Array.from({ length: 120 }, (_, i) =>
    product(`item-${String(i).padStart(3, "0")}`, "mouse", `Mouse ${i % 60}`),
  );
  const big = createMemoryCatalogRepository(many);

  it("ordena por nome com números em ordem numérica e desempata pelo id", async () => {
    const { produtos } = await big.search({ categoria: "mouse", limite: 6 });
    expect(produtos.map((p) => [p.nome, p.id])).toEqual([
      ["Mouse 0", "item-000"],
      ["Mouse 0", "item-060"],
      ["Mouse 1", "item-001"],
      ["Mouse 1", "item-061"],
      ["Mouse 2", "item-002"],
      ["Mouse 2", "item-062"],
    ]);
    const tenth = await big.search({ categoria: "mouse", limite: 1, offset: 20 });
    expect(tenth.produtos[0]?.nome).toBe("Mouse 10");
  });

  it("devolve 20 por padrão e no máximo 50, com o total", async () => {
    const standard = await big.search({ categoria: "mouse" });
    expect(standard.produtos).toHaveLength(DEFAULT_SEARCH_LIMIT);
    expect(standard).toMatchObject({ total: 120, limite: DEFAULT_SEARCH_LIMIT, offset: 0 });

    const capped = await big.search({ categoria: "mouse", limite: 500 });
    expect(capped.produtos).toHaveLength(MAX_SEARCH_LIMIT);
    expect(capped.limite).toBe(MAX_SEARCH_LIMIT);
  });

  it("pagina sem repetir nem pular peças, na mesma ordem a cada chamada", async () => {
    const seen: string[] = [];
    for (let offset = 0; offset < 120; offset += 50) {
      const page = await big.search({ categoria: "mouse", limite: 50, offset });
      expect(page.total).toBe(120);
      seen.push(...page.produtos.map((p) => p.id));
    }
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
    const again = await big.search({ categoria: "mouse", limite: 50 });
    expect(again.produtos.map((p) => p.id)).toEqual(seen.slice(0, 50));
  });

  it("offset além do fim devolve página vazia com o total", async () => {
    const page = await big.search({ categoria: "mouse", texto: "mouse 1", offset: 1000 });
    expect(page.produtos).toEqual([]);
    expect(page.total).toBe(22);
  });

  it("offset negativo vira 0 e limite fora da faixa é ajustado, sem mudar o total", async () => {
    const first = await big.search({ categoria: "mouse", limite: 5 });
    const negative = await big.search({ categoria: "mouse", limite: 5, offset: -10 });
    expect(negative.produtos).toEqual(first.produtos);
    expect(negative).toMatchObject({ offset: 0, total: 120 });

    const zero = await big.search({ categoria: "mouse", limite: 0 });
    expect(zero.produtos).toHaveLength(1);
    expect(zero).toMatchObject({ limite: 1, total: 120 });

    const fraction = await big.search({ categoria: "mouse", limite: 2.9, offset: 1.7 });
    expect(fraction.produtos.map((p) => p.id)).toEqual(
      first.produtos.slice(1, 3).map((p) => p.id),
    );
    expect(fraction).toMatchObject({ limite: 2, offset: 1, total: 120 });
  });

  it("o total conta todas as peças que casam, não só a página", async () => {
    const page = await big.search({ categoria: "mouse", texto: "mouse 1", limite: 3, offset: 5 });
    expect(page.produtos).toHaveLength(3);
    expect(page.total).toBe(22);
  });

  it("ordena números pelo valor, não pelo texto", async () => {
    const monitors = createMemoryCatalogRepository([
      product("m100", "monitor", "Monitor 100"),
      product("m9", "monitor", "Monitor 9"),
      product("m10", "monitor", "Monitor 10"),
      product("rtx-4070-b", "monitor", "RTX 4070"),
      product("rtx-4060-b", "monitor", "RTX 4060"),
    ]);
    const { produtos } = await monitors.search({ categoria: "monitor" });
    expect(produtos.map((p) => p.id)).toEqual(["m9", "m10", "m100", "rtx-4060-b", "rtx-4070-b"]);
  });

  it("não depende da ordem de entrada", async () => {
    const reversed = createMemoryCatalogRepository([...many].reverse());
    const a = await big.search({ categoria: "mouse", limite: 50 });
    const b = await reversed.search({ categoria: "mouse", limite: 50 });
    expect(b.produtos.map((p) => p.id)).toEqual(a.produtos.map((p) => p.id));
  });
});

describe("busca por id", () => {
  it("devolve a peça ou null", async () => {
    expect((await repo.getById("rx-7800"))?.nome).toBe("Radeon RX 7800 XT");
    expect(await repo.getById("nao-existe")).toBeNull();
    expect(await repo.getById("")).toBeNull();
  });

  it("mantém a ordem pedida, ignora inexistentes e repetidos", async () => {
    const found = await repo.getByIds(["luminaria", "nao-existe", "rtx-4060", "luminaria"]);
    expect(found.map((p) => p.id)).toEqual(["luminaria", "rtx-4060"]);
    expect(await repo.getByIds([])).toEqual([]);
  });
});

describe("integridade", () => {
  it("congela as peças para ninguém alterar o cache", async () => {
    const found = await repo.getById("rtx-4070");
    expect(found).not.toBeNull();
    expect(() => {
      (found as Product).nome = "outro";
    }).toThrow(TypeError);
    expect(() => {
      (found as Product).params_3d.cor = "#000000";
    }).toThrow(TypeError);
  });

  it("recusa id repetido", () => {
    const twice = [product("a", "gpu", "A"), product("a", "lamp", "B")];
    expect(() => createMemoryCatalogRepository(twice)).toThrow(/repetido no catálogo: a/);
  });
});
