import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CatalogProductsResponseSchema,
  CatalogSearchResponseSchema,
  type PublicProduct,
} from "@/lib/catalog/api";
import { groupProducts } from "@/lib/catalog/display";
import { clearGroupNamesForTests } from "@/lib/catalog/display/names";
import { CATALOG_PRODUCT_FILES } from "@/lib/catalog/file-repository";
import { CATALOG_DIR } from "@/lib/catalog/files";
import { createMemoryCatalogRepository } from "@/lib/catalog/memory-repository";
import { CatalogFileSchema, type Product } from "@/lib/catalog/product";
import { createProductsHandler, createSearchHandler } from "./handlers";

/**
 * O caminho do navegador: ele não carrega o catálogo, então o nome do grupo
 * só pode vir de `nome_grupo` nas respostas da API. As respostas são pedidas
 * com o catálogo registrado (como no servidor) e agrupadas com o registro
 * vazio (como no navegador).
 */
const projectRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const catalogDir = path.resolve(projectRoot, CATALOG_DIR);
const PRODUCTS: Product[] = CATALOG_PRODUCT_FILES.flatMap(
  (name) => CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(catalogDir, name), "utf8"))).produtos,
);

// "be quiet! Dark Base 700 ATX Mid Tower Black" e "… White / Black" contra
// "DARK BASE 700 Mid-Tower Case - RGB…": a grafia mais comum é "Dark Base".
const DARK_BASE_NAME = "be quiet! Dark Base 700";
const DARK_BASE_BLACK = "f980eb91-19e2-4e06-8b8f-75c5eb42e011";
const DARK_BASE_RGB = "b220eebb-614b-460d-8e7e-d2c87fa68782";

const responses: Record<"black" | "rgb" | "byIds", PublicProduct[]> = { black: [], rgb: [], byIds: [] };

async function json(handler: (request: Request) => Promise<Response>, url: string): Promise<unknown> {
  const response = await handler(new Request(`http://localhost${url}`));
  expect(response.status).toBe(200);
  return response.json();
}

beforeAll(async () => {
  const repo = createMemoryCatalogRepository(PRODUCTS);
  const search = createSearchHandler(() => repo);
  const products = createProductsHandler(() => repo);
  const page = async (texto: string) =>
    CatalogSearchResponseSchema.parse(
      await json(search, `/api/catalog/search?categoria=pc_case&texto=${encodeURIComponent(texto)}`),
    ).produtos;
  responses.black = await page("dark base 700 atx black");
  responses.rgb = await page("dark base 700 rgb");
  responses.byIds = CatalogProductsResponseSchema.parse(
    await json(products, `/api/catalog/products?ids=${DARK_BASE_RGB},${DARK_BASE_BLACK}`),
  ).produtos;
  clearGroupNamesForTests();
});

afterAll(clearGroupNamesForTests);

describe("nome do grupo no navegador (nome_grupo da API)", () => {
  it("as duas buscas e /products trazem as peças certas", () => {
    expect(responses.black.map((item) => item.id)).toContain(DARK_BASE_BLACK);
    expect(responses.rgb.map((item) => item.id)).toEqual([DARK_BASE_RGB]);
    expect(responses.byIds.map((item) => item.id)).toEqual([DARK_BASE_RGB, DARK_BASE_BLACK]);
  });

  it("nome_grupo é o mesmo nas duas buscas com filtros diferentes e em /products", () => {
    const names = [...responses.black, ...responses.rgb, ...responses.byIds].map((item) => item.nome_grupo);
    expect(new Set(names)).toEqual(new Set([DARK_BASE_NAME]));
  });

  it("com o registro vazio, groupProducts dá o mesmo nome a qualquer resposta", () => {
    for (const produtos of [responses.black, responses.rgb, responses.byIds]) {
      expect(groupProducts(produtos).map((group) => group.name)).toEqual([DARK_BASE_NAME]);
    }
  });

  it("sem nome_grupo, a busca só pela RGB mostraria outra grafia (o campo é que segura)", () => {
    const withoutField = responses.rgb.map((item) => ({ ...item, nome_grupo: undefined }));
    expect(groupProducts(withoutField).map((group) => group.name)).toEqual(["be quiet! DARK BASE 700"]);
  });
});
