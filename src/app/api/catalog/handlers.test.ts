import { describe, expect, it, vi } from "vitest";
import {
  CATALOG_PAGE_SIZE,
  CatalogProductsResponseSchema,
  CatalogSearchResponseSchema,
} from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { describeProduct, groupProducts } from "@/lib/catalog/display";
import { createMemoryCatalogRepository } from "@/lib/catalog/memory-repository";
import type { Product } from "@/lib/catalog/product";
import type { CatalogRepository } from "@/lib/catalog/repository";
import { CATALOG_CACHE_CONTROL, createProductsHandler, createSearchHandler } from "./handlers";

function product(id: string, categoria: CategoryId, nome: string): Product {
  return {
    id,
    categoria,
    nome,
    marca: "Genérica",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    fonte: "manual",
  };
}

const GPUS = Array.from({ length: 25 }, (_, i) =>
  product(`gpu-${String(i).padStart(2, "0")}`, "gpu", `Placa ${String(i).padStart(2, "0")}`),
);
const CATALOG = [
  ...GPUS,
  product("rtx-4070", "gpu", "GeForce RTX 4070"),
  product("luminaria", "lamp", "Luminária articulada"),
];
const repo = createMemoryCatalogRepository(CATALOG);
const search = createSearchHandler(() => repo);
const products = createProductsHandler(() => repo);

const get = (handler: (request: Request) => Promise<Response>, path: string) =>
  handler(new Request(`http://localhost${path}`));

describe("GET /api/catalog/search", () => {
  it("devolve uma página de 20 com campos públicos e cache curto", async () => {
    const response = await get(search, "/api/catalog/search?categoria=gpu");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(CATALOG_CACHE_CONTROL);
    const body = await response.json();
    const result = CatalogSearchResponseSchema.parse(body);
    expect(result.produtos).toHaveLength(CATALOG_PAGE_SIZE);
    expect(result).toMatchObject({ total: 26, limite: 20, offset: 0 });
    expect(body.produtos[0]).not.toHaveProperty("fonte");
  });

  it("filtra por texto e pagina pelo offset", async () => {
    const byText = await (await get(search, "/api/catalog/search?categoria=gpu&texto=rtx%204070")).json();
    expect(byText.produtos.map((p: Product) => p.id)).toEqual(["rtx-4070"]);

    const page2 = await (await get(search, "/api/catalog/search?categoria=gpu&offset=20")).json();
    expect(page2.produtos).toHaveLength(6);
    expect(page2.offset).toBe(20);
  });

  it("400 com mensagem em português para query inválida", async () => {
    const response = await get(search, "/api/catalog/search?categoria=geladeira");
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ erro: "categoria inválida" });

    const missing = await get(search, "/api/catalog/search?texto=rtx");
    expect(missing.status).toBe(400);
  });

  it("500 curto se o catálogo falhar", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: CatalogRepository = {
      getById: async () => null,
      getByIds: async () => [],
      search: async () => {
        throw new Error("arquivo corrompido");
      },
    };
    const response = await get(createSearchHandler(() => broken), "/api/catalog/search?categoria=gpu");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ erro: "catálogo indisponível no momento" });
    error.mockRestore();
  });
});

describe("GET /api/catalog/products", () => {
  it("devolve as peças existentes na ordem pedida", async () => {
    const response = await get(products, "/api/catalog/products?ids=luminaria,nao-existe,rtx-4070");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(CATALOG_CACHE_CONTROL);
    const body = CatalogProductsResponseSchema.parse(await response.json());
    expect(body.produtos.map((p) => p.id)).toEqual(["luminaria", "rtx-4070"]);
  });

  it("400 sem ids, com id inválido ou com mais de 30", async () => {
    const tooMany = Array.from({ length: 31 }, (_, i) => `p${i}`).join(",");
    for (const query of ["", "?ids=", "?ids=Luminaria", `?ids=${tooMany}`]) {
      const response = await get(products, `/api/catalog/products${query}`);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ erro: expect.any(String) });
    }
  });
});

const SECRET_DETAIL = "ENOENT C:\segredo\data\catalog\gpu.json";

function brokenRepository(): CatalogRepository {
  const fail = async (): Promise<never> => {
    throw new Error(SECRET_DETAIL);
  };
  return { getById: fail, getByIds: fail, search: fail };
}

async function expectOpaque500(response: Response) {
  expect(response.status).toBe(500);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const text = await response.text();
  expect(JSON.parse(text)).toEqual({ erro: "catálogo indisponível no momento" });
  expect(text).not.toContain("segredo");
  expect(text).not.toContain("ENOENT");
  expect(text).not.toContain("stack");
}

describe("GET /api/catalog/search, casos de borda", () => {
  it("offset além do total devolve página vazia com o total certo", async () => {
    const response = await get(search, "/api/catalog/search?categoria=gpu&offset=999999");
    expect(response.status).toBe(200);
    expect(CatalogSearchResponseSchema.parse(await response.json())).toEqual({
      produtos: [],
      total: 26,
      limite: CATALOG_PAGE_SIZE,
      offset: 999999,
    });
  });

  it("ignora limite vindo da query: a página é sempre de 20", async () => {
    const body = await (await get(search, "/api/catalog/search?categoria=gpu&limite=50")).json();
    expect(body.produtos).toHaveLength(CATALOG_PAGE_SIZE);
    expect(body.limite).toBe(CATALOG_PAGE_SIZE);
  });

  it("categoria sem peças devolve lista vazia", async () => {
    const body = await (await get(search, "/api/catalog/search?categoria=chair")).json();
    expect(body).toEqual({ produtos: [], total: 0, limite: CATALOG_PAGE_SIZE, offset: 0 });
  });

  it.each([
    ["texto com 81 caracteres", `categoria=gpu&texto=${"a".repeat(81)}`],
    ["offset negativo", "categoria=gpu&offset=-1"],
    ["offset decimal", "categoria=gpu&offset=1.5"],
    ["offset enorme", "categoria=gpu&offset=1000000"],
    ["categoria em maiúsculas", "categoria=GPU"],
  ])("400 sem cache para %s", async (_name, query) => {
    const response = await get(search, `/api/catalog/search?${query}`);
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ erro: expect.any(String) });
  });

  it("nenhuma peça da resposta leva o campo fonte", async () => {
    const body = await (await get(search, "/api/catalog/search?categoria=gpu")).json();
    for (const item of body.produtos) expect(item).not.toHaveProperty("fonte");
  });

  it("erro do repositório vira 500 sem cache e sem vazar detalhes", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expectOpaque500(
      await get(createSearchHandler(brokenRepository), "/api/catalog/search?categoria=gpu"),
    );
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("fábrica do repositório que lança também vira 500", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = createSearchHandler(() => {
      throw new Error(SECRET_DETAIL);
    });
    await expectOpaque500(await get(handler, "/api/catalog/search?categoria=gpu"));
    error.mockRestore();
  });

  it("query inválida responde 400 sem tocar no repositório", async () => {
    const factory = vi.fn(() => repo);
    const response = await get(createSearchHandler(factory), "/api/catalog/search?categoria=x");
    expect(response.status).toBe(400);
    expect(factory).not.toHaveBeenCalled();
  });
});

describe("GET /api/catalog/products, casos de borda", () => {
  it("ids repetidos voltam uma vez só, na posição da primeira ocorrência", async () => {
    const response = await get(
      products,
      "/api/catalog/products?ids=rtx-4070,luminaria,rtx-4070,luminaria",
    );
    const body = CatalogProductsResponseSchema.parse(await response.json());
    expect(body.produtos.map((p) => p.id)).toEqual(["rtx-4070", "luminaria"]);
  });

  it("nenhum id existente devolve lista vazia com cache", async () => {
    const response = await get(products, "/api/catalog/products?ids=nao-existe");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(CATALOG_CACHE_CONTROL);
    expect(await response.json()).toEqual({ produtos: [] });
  });

  it("aceita exatamente 30 ids", async () => {
    const ids = GPUS.slice(0, 30).map((p) => p.id);
    while (ids.length < 30) ids.push(`falta-${ids.length}`);
    const response = await get(products, `/api/catalog/products?ids=${ids.join(",")}`);
    expect(response.status).toBe(200);
    const body = CatalogProductsResponseSchema.parse(await response.json());
    expect(body.produtos.map((p) => p.id)).toEqual(GPUS.map((p) => p.id));
  });

  it("as peças saem sem o campo fonte", async () => {
    const body = await (await get(products, "/api/catalog/products?ids=luminaria")).json();
    expect(body.produtos).toHaveLength(1);
    expect(body.produtos[0]).not.toHaveProperty("fonte");
  });

  it.each(["?ids=a,,b", "?ids=a,b,", "?ids=,", "?ids=a%2CB", "?ids=..%2Fx"])(
    "400 sem cache para %s",
    async (query) => {
      const response = await get(products, `/api/catalog/products${query}`);
      expect(response.status).toBe(400);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({ erro: expect.any(String) });
    },
  );

  it("erro do repositório vira 500 sem cache e sem vazar detalhes", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expectOpaque500(
      await get(createProductsHandler(brokenRepository), "/api/catalog/products?ids=a"),
    );
    error.mockRestore();
  });
});

describe("GET /api/catalog/search: páginas de grupos de variantes", () => {
  // 22 placas, cada uma com a versão comum e a OC: 22 grupos, 44 peças.
  const VARIANTS = Array.from({ length: 22 }, (_, i) => {
    const chip = `GeForce RTX ${4000 + i * 10}`;
    const base = (id: string, nome: string): Product => ({
      ...product(id, "gpu", nome),
      marca: "ASUS",
      specs: { chipset: chip, memoria_gb: 12 },
    });
    const n = String(i).padStart(2, "0");
    return [
      base(`tuf-${n}`, `ASUS TUF Gaming ${chip} 12GB`),
      base(`tuf-${n}-oc`, `ASUS TUF Gaming ${chip} OC 12GB`),
    ];
  }).flat();
  const grouped = createSearchHandler(() => createMemoryCatalogRepository(VARIANTS));
  const page = async (query: string) => {
    const response = await get(grouped, `/api/catalog/search?categoria=gpu${query}`);
    expect(response.status).toBe(200);
    return CatalogSearchResponseSchema.parse(await response.json());
  };
  /** Chaves de grupo na ordem da resposta, sem repetir seguidas. */
  const runs = (produtos: readonly { id: string }[]) =>
    produtos
      .map((item) => VARIANTS.find((candidate) => candidate.id === item.id))
      .map((item) => (item ? describeProduct(item).groupKey : "?"))
      .filter((key, index, keys) => key !== keys[index - 1]);

  it("o fixture tem mesmo 22 grupos de 2 opções", () => {
    const groups = groupProducts(VARIANTS);
    expect(groups).toHaveLength(22);
    expect(groups.every((group) => group.options.length === 2)).toBe(true);
  });

  it("a página traz 20 grupos (40 peças) e o total conta grupos", async () => {
    const first = await page("");
    expect(first).toMatchObject({ total: 22, limite: CATALOG_PAGE_SIZE, offset: 0 });
    expect(first.produtos).toHaveLength(40);
    expect(groupProducts(first.produtos)).toHaveLength(CATALOG_PAGE_SIZE);
    // Cada grupo vem inteiro e em sequência, nunca intercalado com outro.
    const keys = runs(first.produtos);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("o offset pula grupos: offset=20 traz os 2 últimos grupos inteiros", async () => {
    const second = await page("&offset=20");
    expect(second).toMatchObject({ total: 22, offset: 20 });
    expect(second.produtos).toHaveLength(4);
    const first = await page("");
    const ids = [...first.produtos, ...second.produtos].map((item) => item.id);
    expect(new Set(ids).size).toBe(VARIANTS.length);
  });

  it.each([22, 30, 43, 44, 999999])(
    "offset=%i, além do total de grupos, devolve página vazia com o total de grupos",
    async (offset) => {
      expect(await page(`&offset=${offset}`)).toEqual({
        produtos: [],
        total: 22,
        limite: CATALOG_PAGE_SIZE,
        offset,
      });
    },
  );

  it.each(["abc", "-5", "0", "1.5", "9999", "", "20&limite=1"])(
    "limite=%s vindo da query é ignorado: sempre 20 grupos",
    async (limite) => {
      const result = await page(`&limite=${limite}`);
      expect(result.limite).toBe(CATALOG_PAGE_SIZE);
      expect(groupProducts(result.produtos)).toHaveLength(CATALOG_PAGE_SIZE);
      expect(result.total).toBe(22);
    },
  );

  it.each([
    ["ausente", ""],
    ["vazio", "&texto="],
    ["só espaços", "&texto=%20%20%20"],
    ["só pontuação", "&texto=-%20%2F%20%2B"],
  ])("texto %s lista todos os grupos da categoria", async (_name, query) => {
    const result = await page(query);
    expect(result.total).toBe(22);
    expect(result.produtos).toHaveLength(40);
  });

  it("texto que casa só com a variante OC conta um grupo por placa, com só a OC", async () => {
    const result = await page("&texto=oc");
    expect(result.total).toBe(22);
    expect(result.produtos).toHaveLength(CATALOG_PAGE_SIZE);
    expect(result.produtos.every((item) => item.id.endsWith("-oc"))).toBe(true);
  });
});

describe("GET /api/catalog/search: chips e ordem", () => {
  function monitor(id: string, tamanho_pol: number, proporcao: string, curvo: boolean): Product {
    return {
      ...product(id, "monitor", `Monitor ${id}`),
      specs: { tamanho_pol, proporcao, curvo, resolucao: "2560x1440", taxa_hz: 165 },
    };
  }

  const monitors = createMemoryCatalogRepository([
    monitor("a", 34, "21:9", true),
    monitor("b", 27, "16:9", false),
    monitor("c", 49, "32:9", true),
    monitor("d", 24, "16:9", true),
    product("placa", "gpu", "Placa"),
  ]);
  const searchMonitors = createSearchHandler(() => monitors);

  it("filtra pelos chips, ordena por tamanho e devolve a contagem de cada chip", async () => {
    const response = await get(
      searchMonitors,
      "/api/catalog/search?categoria=monitor&filtros=curvo&ordem=tamanho",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(CATALOG_CACHE_CONTROL);
    const body = CatalogSearchResponseSchema.parse(await response.json());
    expect(body.produtos.map((p) => p.id)).toEqual(["c", "a", "d"]);
    expect(body.total).toBe(3);
    expect(body.facetas).toEqual([
      { id: "ultrawide", total: 2 },
      { id: "curvo", total: 3 },
      { id: "4k", total: 0 },
      { id: "qhd", total: 3 },
      { id: "240hz", total: 0 },
      { id: "27pol", total: 2 },
    ]);
  });

  it("lê características no texto", async () => {
    const body = await (await get(searchMonitors, "/api/catalog/search?categoria=monitor&texto=curvo%2034")).json();
    expect(body.produtos.map((p: Product) => p.id)).toEqual(["a"]);
  });

  it("categoria sem chips não manda contagens", async () => {
    const body = await (await get(searchMonitors, "/api/catalog/search?categoria=gpu")).json();
    expect(body).not.toHaveProperty("facetas");
  });

  it("400 sem tocar no repositório para chip ou ordem inválidos", async () => {
    const getRepository = vi.fn(() => monitors);
    const handler = createSearchHandler(getRepository);
    for (const query of ["filtros=malha", "filtros=curvo,,4k", "ordem=preco", "filtros=curvo&ordem=maior"]) {
      const response = await get(handler, `/api/catalog/search?categoria=monitor&${query}`);
      expect(response.status, query).toBe(400);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    const gpu = await get(handler, "/api/catalog/search?categoria=gpu&ordem=tamanho");
    expect(gpu.status).toBe(400);
    expect(getRepository).not.toHaveBeenCalled();
  });
});
