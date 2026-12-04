import { describe, expect, it, vi } from "vitest";
import {
  CATALOG_PAGE_SIZE,
  CatalogProductsResponseSchema,
  CatalogSearchResponseSchema,
} from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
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
