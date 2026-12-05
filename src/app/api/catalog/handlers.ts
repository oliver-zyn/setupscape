// Só servidor: as rotas de /api/catalog. A fábrica do repositório é injetada
// para os testes usarem um catálogo em memória.
import {
  CATALOG_PAGE_SIZE,
  parseProductIdsParams,
  parseSearchParams,
  toPublicProduct,
  type CatalogErrorResponse,
  type CatalogProductsResponse,
  type CatalogSearchResponse,
} from "@/lib/catalog/api";
import type { CatalogRepository } from "@/lib/catalog/repository";

type RouteHandler = (request: Request) => Promise<Response>;
type RepositoryFactory = () => CatalogRepository;

/** O catálogo só muda com deploy: o navegador e a CDN podem guardar alguns minutos. */
export const CATALOG_CACHE_CONTROL = "public, max-age=300, s-maxage=300";

/**
 * GET /api/catalog/search?categoria=&texto=&offset=&filtros=&ordem= — uma
 * página de 20 grupos e, nas categorias com chips, a contagem de cada chip.
 */
export function createSearchHandler(getRepository: RepositoryFactory): RouteHandler {
  return async (request) => {
    const query = parseSearchParams(new URL(request.url).searchParams);
    if (!query.ok) {
      return errorResponse(query.error, 400);
    }
    const { filtros, ...rest } = query.value;
    return withCatalog(async () => {
      const result = await getRepository().search({
        ...rest,
        facetas: filtros,
        limite: CATALOG_PAGE_SIZE,
      });
      const body: CatalogSearchResponse = {
        produtos: result.produtos.map(toPublicProduct),
        total: result.total,
        limite: result.limite,
        offset: result.offset,
        ...(result.facetas.length > 0 && { facetas: result.facetas }),
      };
      return cachedJson(body);
    });
  };
}

/** GET /api/catalog/products?ids=a,b,c — as peças existentes, na ordem pedida. */
export function createProductsHandler(getRepository: RepositoryFactory): RouteHandler {
  return async (request) => {
    const ids = parseProductIdsParams(new URL(request.url).searchParams);
    if (!ids.ok) {
      return errorResponse(ids.error, 400);
    }
    return withCatalog(async () => {
      const products = await getRepository().getByIds(ids.value);
      const body: CatalogProductsResponse = { produtos: products.map(toPublicProduct) };
      return cachedJson(body);
    });
  };
}

async function withCatalog(respond: () => Promise<Response>): Promise<Response> {
  try {
    return await respond();
  } catch (error) {
    console.error("falha ao ler o catálogo", error);
    return errorResponse("catálogo indisponível no momento", 500);
  }
}

function cachedJson(body: CatalogSearchResponse | CatalogProductsResponse): Response {
  return Response.json(body, { headers: { "Cache-Control": CATALOG_CACHE_CONTROL } });
}

function errorResponse(message: string, status: number): Response {
  const body: CatalogErrorResponse = { erro: message };
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
