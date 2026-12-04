import type * as z from "zod";
import {
  CATALOG_API,
  CatalogErrorResponseSchema,
  CatalogProductsResponseSchema,
  CatalogSearchResponseSchema,
  MAX_PRODUCT_IDS_PER_REQUEST,
  type CatalogSearchRequest,
  type CatalogSearchResponse,
  type PublicProduct,
} from "@/lib/catalog/api";
import type { SceneStoreApi } from "./scene-store";

export class CatalogRequestError extends Error {
  override name = "CatalogRequestError";
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface CatalogRequestOptions {
  signal?: AbortSignal;
  /** Troca o `fetch` global (testes). */
  fetch?: FetchLike;
}

/** Uma página da busca; as peças recebidas entram no cache do store. */
export async function searchCatalog(
  store: SceneStoreApi,
  query: CatalogSearchRequest,
  options: CatalogRequestOptions = {},
): Promise<CatalogSearchResponse> {
  const params = new URLSearchParams({ categoria: query.categoria });
  if (query.texto) params.set("texto", query.texto);
  if (query.offset) params.set("offset", String(query.offset));
  const result = await getJson(
    `${CATALOG_API.search}?${params}`,
    CatalogSearchResponseSchema,
    options,
  );
  store.getState().rememberProducts(result.produtos);
  return result;
}

/**
 * Ids que o catálogo não devolveu, por store: não são pedidos de novo. Fica
 * fora do estado porque não muda nada na tela.
 */
const absentIdsByStore = new WeakMap<SceneStoreApi, Set<string>>();

function absentIds(store: SceneStoreApi): Set<string> {
  let absent = absentIdsByStore.get(store);
  if (!absent) {
    absent = new Set();
    absentIdsByStore.set(store, absent);
  }
  return absent;
}

/**
 * As peças com estes ids, na ordem pedida. Pede à API só as que não estão no
 * cache do store, em lotes de 30. Ids que o catálogo não tem ficam de fora e
 * não são pedidos de novo. Chamadas em paralelo não se juntam: cada uma usa
 * o próprio `signal` e `fetch`, e cancelar uma não afeta a outra.
 */
export async function loadProducts(
  store: SceneStoreApi,
  ids: readonly string[],
  options: CatalogRequestOptions = {},
): Promise<PublicProduct[]> {
  const absent = absentIds(store);
  const unique = [...new Set(ids)];
  const missing = unique.filter((id) => !store.getState().products.has(id) && !absent.has(id));
  for (let start = 0; start < missing.length; start += MAX_PRODUCT_IDS_PER_REQUEST) {
    const chunk = missing.slice(start, start + MAX_PRODUCT_IDS_PER_REQUEST);
    const params = new URLSearchParams({ ids: chunk.join(",") });
    const result = await getJson(
      `${CATALOG_API.products}?${params}`,
      CatalogProductsResponseSchema,
      options,
    );
    store.getState().rememberProducts(result.produtos);
    const found = new Set(result.produtos.map((product) => product.id));
    for (const id of chunk) {
      if (!found.has(id)) absent.add(id);
    }
  }
  const { products } = store.getState();
  return unique.flatMap((id) => products.get(id) ?? []);
}

async function getJson<T>(
  url: string,
  schema: z.ZodType<T>,
  { signal, fetch: fetchImpl = fetch }: CatalogRequestOptions,
): Promise<T> {
  const response = await fetchImpl(url, { signal, headers: { Accept: "application/json" } }).catch(
    (error: unknown) => {
      // TypeError é a falha de rede do fetch; cancelamento (AbortError) passa como está.
      throw error instanceof TypeError
        ? new CatalogRequestError("sem conexão com o catálogo")
        : error;
    },
  );
  const body: unknown = await response.json().catch((error: unknown) => {
    if (isAbortError(error)) throw error;
    return null;
  });
  if (!response.ok) {
    const error = CatalogErrorResponseSchema.safeParse(body);
    throw new CatalogRequestError(
      error.success ? error.data.erro : `o catálogo respondeu com erro ${response.status}`,
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new CatalogRequestError("resposta inesperada do catálogo");
  }
  return parsed.data;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}
