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
    expect(await ids("rtx 4070")).toEqual(["strix-4070-ti", "rtx-4070"]);
    expect(await ids("4070 RTX")).toEqual(["strix-4070-ti", "rtx-4070"]);
    expect(await ids("4070 radeon")).toEqual([]);
  });

  it("ignora espaços e pontuação dentro da palavra", async () => {
    expect(await ids("rtx4070")).toEqual(["strix-4070-ti", "rtx-4070"]);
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
  // 120 peças com 60 nomes: cada nome é um grupo de 2 variantes.
  const many = Array.from({ length: 120 }, (_, i) =>
    product(`item-${String(i).padStart(3, "0")}`, "mouse", `Mouse ${i % 60}`),
  );
  const big = createMemoryCatalogRepository(many);

  it("ordena os grupos pelo nome curto com números em ordem numérica; no grupo, pelo id", async () => {
    const { produtos, total } = await big.search({ categoria: "mouse", limite: 3 });
    expect(total).toBe(60);
    expect(produtos.map((p) => [p.nome, p.id])).toEqual([
      ["Mouse 0", "item-000"],
      ["Mouse 0", "item-060"],
      ["Mouse 1", "item-001"],
      ["Mouse 1", "item-061"],
      ["Mouse 2", "item-002"],
      ["Mouse 2", "item-062"],
    ]);
    const tenth = await big.search({ categoria: "mouse", limite: 1, offset: 10 });
    expect(tenth.produtos.map((p) => p.nome)).toEqual(["Mouse 10", "Mouse 10"]);
  });

  it("devolve 20 grupos por padrão e no máximo 50, com o total de grupos", async () => {
    const standard = await big.search({ categoria: "mouse" });
    expect(standard.produtos).toHaveLength(DEFAULT_SEARCH_LIMIT * 2);
    expect(standard).toMatchObject({ total: 60, limite: DEFAULT_SEARCH_LIMIT, offset: 0 });

    const capped = await big.search({ categoria: "mouse", limite: 500 });
    expect(capped.produtos).toHaveLength(MAX_SEARCH_LIMIT * 2);
    expect(capped.limite).toBe(MAX_SEARCH_LIMIT);
  });

  it("pagina sem repetir, pular nem partir grupos, na mesma ordem a cada chamada", async () => {
    const seen: string[] = [];
    for (let offset = 0; offset < 60; offset += 25) {
      const page = await big.search({ categoria: "mouse", limite: 25, offset });
      expect(page.total).toBe(60);
      const names = page.produtos.map((p) => p.nome);
      for (const name of new Set(names)) {
        expect(names.filter((other) => other === name)).toHaveLength(2);
      }
      seen.push(...page.produtos.map((p) => p.id));
    }
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
    const again = await big.search({ categoria: "mouse", limite: 25 });
    expect(again.produtos.map((p) => p.id)).toEqual(seen.slice(0, 50));
  });

  it("offset além do fim devolve página vazia com o total", async () => {
    const page = await big.search({ categoria: "mouse", texto: "mouse 1", offset: 1000 });
    expect(page.produtos).toEqual([]);
    expect(page.total).toBe(11);
  });

  it("offset negativo vira 0 e limite fora da faixa é ajustado, sem mudar o total", async () => {
    const first = await big.search({ categoria: "mouse", limite: 5 });
    const negative = await big.search({ categoria: "mouse", limite: 5, offset: -10 });
    expect(negative.produtos).toEqual(first.produtos);
    expect(negative).toMatchObject({ offset: 0, total: 60 });

    const zero = await big.search({ categoria: "mouse", limite: 0 });
    expect(zero.produtos).toHaveLength(2);
    expect(zero).toMatchObject({ limite: 1, total: 60 });

    const fraction = await big.search({ categoria: "mouse", limite: 2.9, offset: 1.7 });
    expect(fraction.produtos.map((p) => p.id)).toEqual(
      first.produtos.slice(2, 6).map((p) => p.id),
    );
    expect(fraction).toMatchObject({ limite: 2, offset: 1, total: 60 });
  });

  it("o total conta todos os grupos que casam, não só a página", async () => {
    const page = await big.search({ categoria: "mouse", texto: "mouse 1", limite: 3, offset: 5 });
    expect(page.produtos).toHaveLength(6);
    expect(page.total).toBe(11);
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

  it("variantes da mesma peça vêm juntas e só as que casam com o texto", async () => {
    const gpus = createMemoryCatalogRepository([
      gpu("astral-btf", "Asus ROG Astral BTF GeForce RTX 5090 32GB GDDR7 Black / Silver"),
      gpu("astral-btf-oc", "Asus ROG Astral BTF OC GeForce RTX 5090 32GB GDDR7 Black Silver"),
      gpu("astral", "ASUS ROG Astral GeForce RTX 5090 32GB GDDR7"),
    ]);
    const all = await gpus.search({ categoria: "gpu" });
    expect(all.total).toBe(2);
    // "ROG Astral BTF" vem antes de "ROG Astral RTX 5090" pelo nome curto.
    expect(all.produtos.map((p) => p.id)).toEqual(["astral-btf", "astral-btf-oc", "astral"]);
    const oc = await gpus.search({ categoria: "gpu", texto: "btf oc" });
    expect(oc).toMatchObject({ total: 1 });
    expect(oc.produtos.map((p) => p.id)).toEqual(["astral-btf-oc"]);
  });
});

function gpu(id: string, nome: string): Product {
  return {
    ...product(id, "gpu", nome, "ASUS"),
    specs: { chipset: "GeForce RTX 5090", memoria_gb: 32, tipo_memoria: "GDDR7" },
  };
}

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

describe("filtros por característica", () => {
  function monitor(id: string, nome: string, specs: Product["specs"]): Product {
    return { ...product(id, "monitor", nome, "Marca"), specs };
  }

  function pcCase(id: string, nome: string, specs: Product["specs"], cor?: string): Product {
    return { ...product(id, "pc_case", nome, "Marca"), specs, params_3d: cor ? { cor } : {} };
  }

  const ultrawide = { proporcao: "21:9", resolucao: "3440x1440", curvo: true };
  const MONITORS = [
    monitor("uw-34-curvo", "Alfa 34 Curvo", { tamanho_pol: 34, taxa_hz: 165, ...ultrawide }),
    monitor("uw-34-plano", "Beta 34 Plano", { tamanho_pol: 34, taxa_hz: 144, ...ultrawide, curvo: false }),
    monitor("sw-49", "Gama 49", { tamanho_pol: 49, taxa_hz: 240, proporcao: "32:9", resolucao: "5120x1440", curvo: true }),
    monitor("4k-27", "Delta 27 4K", { tamanho_pol: 27, taxa_hz: 144, proporcao: "16:9", resolucao: "3840x2160", curvo: false }),
    monitor("4k-26", "Delta 26.5 4K", { tamanho_pol: 26.5, taxa_hz: 240, proporcao: "16:9", resolucao: "3840x2160", curvo: false }),
    monitor("4k-32", "Eta 32 4K", { tamanho_pol: 32, taxa_hz: 144, proporcao: "16:9", resolucao: "3840x2160", curvo: false }),
    monitor("qhd-27", "XG27AQM", { tamanho_pol: 27, taxa_hz: 270, proporcao: "16:9", resolucao: "2560x1440", curvo: false }),
    monitor("fhd-24", "Zeta 24", { tamanho_pol: 24, taxa_hz: 165, proporcao: "16:9", resolucao: "1920x1080", curvo: false }),
    monitor("sem-specs", "Omega", {}),
  ];
  const CASES = [
    pcCase("pano-branco", "Aquario", { tipo: "panoramico" }, "#f1f1f1"),
    pcCase("malha-preto", "Fluxo", { tipo: "torre_media_malha" }, "#1e1f24"),
    pcCase("itx-preto", "Mini", { tipo: "compacto", frente: "malha" }, "#1e1f24"),
    pcCase("vidro-branco", "Vitrine", { tipo: "torre_media_vidro" }, "#f1f1f1"),
    pcCase("completa-cinza", "Gigante", { tipo: "torre_completa" }, "#8a8d93"),
  ];
  const catalog = createMemoryCatalogRepository([...MONITORS, ...CASES, ...CATALOG]);

  async function search(query: Omit<Parameters<typeof catalog.search>[0], "categoria">, categoria: CategoryId = "monitor") {
    const result = await catalog.search({ categoria, limite: 50, ...query });
    return { ...result, ids: result.produtos.map((p) => p.id) };
  }

  const counts = (result: { facetas: { id: string; total: number }[] }) =>
    Object.fromEntries(result.facetas.map(({ id, total }) => [id, total]));

  it("sem filtro, conta cada chip na categoria inteira", async () => {
    const result = await search({});
    expect(result.total).toBe(9);
    expect(counts(result)).toEqual({ ultrawide: 3, curvo: 2, "4k": 3, qhd: 1, "240hz": 3, "27pol": 7 });
  });

  it("combina chips com E, e cada contagem é a de ligar o chip junto dos ligados", async () => {
    const result = await search({ facetas: ["ultrawide", "curvo"] });
    expect(result.ids.sort()).toEqual(["sw-49", "uw-34-curvo"]);
    expect(result.total).toBe(2);
    expect(counts(result)).toEqual({ ultrawide: 2, curvo: 2, "4k": 0, qhd: 0, "240hz": 1, "27pol": 2 });
  });

  it("combina chips com a busca de texto e com as características lidas dela", async () => {
    expect((await search({ texto: "27 4k" })).ids.sort()).toEqual(["4k-26", "4k-27"]);
    expect((await search({ texto: "curvo 34" })).ids).toEqual(["uw-34-curvo"]);
    expect((await search({ texto: "delta", facetas: ["240hz"] })).ids).toEqual(["4k-26"]);
    expect((await search({ texto: "27 4k", facetas: ["240hz"] })).ids).toEqual(["4k-26"]);
    const typed = await search({ texto: "4k" });
    expect(counts(typed)["4k"]).toBe(3);
    expect(counts(typed).qhd).toBe(0);
  });

  it("um código de modelo continua busca por nome", async () => {
    expect((await search({ texto: "XG27AQM" })).ids).toEqual(["qhd-27"]);
  });

  it("ordena por tamanho, maior primeiro, com o nome no empate e os sem medida no fim", async () => {
    const result = await search({ ordem: "tamanho" });
    expect(result.ids).toEqual([
      "sw-49",
      "uw-34-curvo",
      "uw-34-plano",
      "4k-32",
      "4k-27",
      "qhd-27",
      "4k-26",
      "fhd-24",
      "sem-specs",
    ]);
  });

  it("pagina com filtros e ordem sem repetir nem pular grupos", async () => {
    const all = await search({ facetas: ["27pol"], ordem: "tamanho" });
    const pages = [0, 3, 6].map((offset) => search({ facetas: ["27pol"], ordem: "tamanho", limite: 3, offset }));
    const ids = (await Promise.all(pages)).flatMap((page) => page.ids);
    expect(ids).toEqual(all.ids);
    expect(all.total).toBe(7);
  });

  it("ignora chips de outra categoria", async () => {
    const result = await search({ facetas: ["malha"] });
    expect(result.total).toBe(9);
  });

  it("gabinetes por tipo, frente e cor", async () => {
    const base = await search({}, "pc_case");
    expect(counts(base)).toEqual({
      panoramico: 1,
      malha: 2,
      compacto: 1,
      mini_torre: 0,
      torre_media: 2,
      torre_completa: 1,
      branco: 2,
      preto: 2,
    });
    expect((await search({ facetas: ["malha", "preto"] }, "pc_case")).ids.sort()).toEqual([
      "itx-preto",
      "malha-preto",
    ]);
    expect((await search({ texto: "branco panorâmico" }, "pc_case")).ids).toEqual(["pano-branco"]);
  });

  it("categoria sem chips não tem contagens", async () => {
    expect((await search({}, "gpu")).facetas).toEqual([]);
  });
});

describe("característica lida da busca também casa com a palavra no nome", () => {
  function item(id: string, categoria: CategoryId, nome: string, specs: Product["specs"]): Product {
    return { ...product(id, categoria, nome, "Marca"), specs };
  }

  const catalog = createMemoryCatalogRepository([
    item("malha", "pc_case", "Fluxo Mid Tower", { tipo: "torre_media_malha" }),
    item("azza", "pc_case", "Azza Aero ATX Mid Tower Black Mesh Side Panel", { tipo: "torre_media" }),
    item("meshify", "pc_case", "Meshify Tower", { tipo: "torre_media", frente: "vidro" }),
    item("itx-torre", "pc_case", "Torre Mini-ITX Tower", { tipo: "mini_torre" }),
    item("sansui", "monitor", "SANSUI 24 Curved, Ultrawide", { tamanho_pol: 24, proporcao: "16:9", curvo: true }),
    item("plano", "monitor", "Plano 24", { tamanho_pol: 24, proporcao: "16:9", curvo: false }),
    item("hz", "monitor", "Rapido 240Hz", { tamanho_pol: 24, taxa_hz: 144 }),
  ]);

  async function search(categoria: CategoryId, texto: string, facetas: string[] = []) {
    const result = await catalog.search({ categoria, texto, facetas });
    return {
      ids: result.produtos.map((p) => p.id).sort(),
      total: result.total,
      counts: Object.fromEntries(result.facetas.map(({ id, total }) => [id, total])),
    };
  }

  it('"mesh" acha a frente de malha e o "Mesh Side Panel", mas não "Meshify"', async () => {
    const mesh = await search("pc_case", "mesh");
    expect(mesh.ids).toEqual(["azza", "malha"]);
    // O chip continua estrito, e a contagem dele é a de ligá-lo nesta busca.
    expect(mesh.counts.malha).toBe(1);
    expect((await search("pc_case", "mesh", ["malha"])).ids).toEqual(["malha"]);
  });

  it('"itx", "ultrawide" e "240hz" também acham a palavra no nome', async () => {
    expect((await search("pc_case", "itx")).ids).toEqual(["itx-torre"]);
    const ultrawide = await search("monitor", "ultrawide");
    expect(ultrawide.ids).toEqual(["sansui"]);
    expect(ultrawide.counts.ultrawide).toBe(0);
    expect((await search("monitor", "240hz")).ids).toEqual(["hz"]);
    expect((await search("monitor", "240 hz")).ids).toEqual(["hz"]);
  });
});
