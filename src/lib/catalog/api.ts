import * as z from "zod";
import { ModelIdSchema, ProductIdSchema } from "../scene/schema";
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "./categories";
import { displayName } from "./display";
import {
  DEFAULT_SEARCH_ORDER,
  facetsFor,
  orderFacetIds,
  ordersFor,
  SEARCH_ORDERS,
  type SearchOrder,
} from "./facets";
import { Params3dSchema, SpecsSchema, type Product } from "./product";
import { MAX_SEARCH_TEXT_LENGTH } from "./repository";

/**
 * Contrato da API do catálogo, usado pelas rotas e pelo navegador. O
 * catálogo inteiro fica no servidor: a API só devolve páginas de busca e as
 * peças pedidas por id, com os campos públicos.
 */
export const CATALOG_API = {
  search: "/api/catalog/search",
  products: "/api/catalog/products",
} as const;

/**
 * Grupos de variantes por página da busca (fixo: o navegador não escolhe).
 * A página traz todas as peças que casam desses grupos.
 */
export const CATALOG_PAGE_SIZE = 20;
/** O mesmo limite do repositório (um valor só para o site inteiro). */
export const MAX_SEARCH_QUERY_LENGTH = MAX_SEARCH_TEXT_LENGTH;
export const MAX_PRODUCT_IDS_PER_REQUEST = 30;
const MAX_OFFSET_DIGITS = 6;
/** Mais que os chips de qualquer categoria; o servidor confere cada id contra a categoria. */
const MAX_FILTERS_PER_REQUEST = 12;
const MAX_FILTER_ID_LENGTH = 20;

/** Campos de uma peça que o navegador recebe e guarda em cache. */
export const PublicProductSchema = z.object({
  id: ProductIdSchema,
  categoria: z.enum(CATEGORY_IDS),
  nome: z.string(),
  marca: z.string(),
  specs: SpecsSchema,
  modelo_3d_id: ModelIdSchema.nullable(),
  params_3d: Params3dSchema,
  /**
   * Nome do grupo de variantes, o mesmo em todas as opções e com qualquer
   * filtro da busca: o navegador não tem o catálogo inteiro para escolher.
   */
  nome_grupo: z.string().optional(),
});

export type PublicProduct = z.infer<typeof PublicProductSchema>;

export function toPublicProduct(product: Product): PublicProduct {
  const { id, categoria, nome, marca, specs, modelo_3d_id, params_3d } = product;
  return { id, categoria, nome, marca, specs, modelo_3d_id, params_3d, nome_grupo: displayName(product) };
}

/**
 * Uma página da busca: as peças dos grupos da página, cada grupo em
 * sequência (o navegador reagrupa com `groupProducts`). `total`, `limite` e
 * `offset` contam grupos, não peças.
 */
export const CatalogSearchResponseSchema = z.object({
  produtos: z.array(PublicProductSchema),
  total: z.number().int().nonnegative(),
  limite: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
  /**
   * Só nas categorias com chips: cada chip com o total de grupos que a busca
   * teria com ele ligado (no chip ligado, o próprio `total`).
   */
  facetas: z
    .array(z.object({ id: z.string(), total: z.number().int().nonnegative() }))
    .optional(),
});

export type CatalogSearchResponse = z.infer<typeof CatalogSearchResponseSchema>;

export const CatalogProductsResponseSchema = z.object({
  produtos: z.array(PublicProductSchema),
});

export type CatalogProductsResponse = z.infer<typeof CatalogProductsResponseSchema>;

export const CatalogErrorResponseSchema = z.object({ erro: z.string() });

export type CatalogErrorResponse = z.infer<typeof CatalogErrorResponseSchema>;

const SearchParamsSchema = z.object({
  categoria: z
    .enum(CATEGORY_IDS, {
      error: (issue) => (issue.input === undefined ? "informe a categoria" : "categoria inválida"),
    })
    // O braço do monitor entra pela escolha do suporte, nunca pela busca.
    .refine((categoria) => CATEGORIES[categoria].hidden !== true, "categoria inválida"),
  texto: z
    .string()
    .max(
      MAX_SEARCH_QUERY_LENGTH,
      `texto da busca longo demais: use até ${MAX_SEARCH_QUERY_LENGTH} caracteres`,
    )
    .optional(),
  offset: z
    .string()
    .regex(
      new RegExp(`^\\d{1,${MAX_OFFSET_DIGITS}}$`),
      "offset inválido: use um número inteiro a partir de 0",
    )
    .transform(Number)
    .optional(),
  filtros: z
    .string()
    .transform((raw) => raw.split(","))
    .pipe(
      z
        .array(
          z
            .string()
            .max(MAX_FILTER_ID_LENGTH, "filtro inválido")
            .regex(/^[a-z0-9_]+$/, "filtro inválido: use os ids dos chips separados por vírgula"),
        )
        .max(MAX_FILTERS_PER_REQUEST, `use no máximo ${MAX_FILTERS_PER_REQUEST} filtros`),
    )
    .optional(),
  ordem: z.enum(SEARCH_ORDERS, { error: "ordem inválida: use relevancia ou tamanho" }).optional(),
});

/** Chips e ordem precisam ser da categoria pedida. */
const CategorySearchParamsSchema = SearchParamsSchema.superRefine((query, ctx) => {
  const known = new Set(facetsFor(query.categoria).map((facet) => facet.id));
  const unknown = query.filtros?.find((id) => !known.has(id));
  if (unknown !== undefined) {
    ctx.addIssue({ code: "custom", path: ["filtros"], message: `filtro desconhecido nesta categoria: ${unknown}` });
  }
  if (query.ordem && !ordersFor(query.categoria).includes(query.ordem)) {
    ctx.addIssue({ code: "custom", path: ["ordem"], message: `ordem indisponível nesta categoria: ${query.ordem}` });
  }
});

export interface CatalogSearchRequest {
  categoria: CategoryId;
  texto?: string;
  offset?: number;
  /** Chips ligados, ids de `facetsFor(categoria)`. */
  filtros?: readonly string[];
  ordem?: SearchOrder;
}

/**
 * Query da busca para o navegador: os chips na ordem da tela e a ordem
 * padrão omitida, para a mesma busca dar sempre a mesma URL (e o mesmo cache).
 */
export function catalogSearchParams(query: CatalogSearchRequest): URLSearchParams {
  const params = new URLSearchParams({ categoria: query.categoria });
  if (query.texto) params.set("texto", query.texto);
  if (query.offset) params.set("offset", String(query.offset));
  const filtros = orderFacetIds(query.categoria, query.filtros ?? []);
  if (filtros.length > 0) params.set("filtros", filtros.join(","));
  if (query.ordem && query.ordem !== DEFAULT_SEARCH_ORDER) params.set("ordem", query.ordem);
  return params;
}

const ProductIdsParamSchema = z
  .string({ error: "informe os ids das peças" })
  .transform((raw) => raw.split(",").map((id) => id.trim()))
  .pipe(
    z
      .array(ProductIdSchema)
      .max(
        MAX_PRODUCT_IDS_PER_REQUEST,
        `peça no máximo ${MAX_PRODUCT_IDS_PER_REQUEST} ids por vez`,
      ),
  );

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Query da busca: `categoria` obrigatória; `texto`, `offset`, `filtros`
 * (ids dos chips da categoria, separados por vírgula) e `ordem` opcionais.
 */
export function parseSearchParams(params: URLSearchParams): ParseResult<CatalogSearchRequest> {
  const result = CategorySearchParamsSchema.safeParse({
    categoria: param(params, "categoria"),
    texto: param(params, "texto"),
    offset: param(params, "offset"),
    filtros: param(params, "filtros"),
    ordem: param(params, "ordem"),
  });
  return result.success ? { ok: true, value: result.data } : firstError(result.error);
}

/** Query `ids=a,b,c`: de 1 a 30 ids válidos, na ordem pedida. */
export function parseProductIdsParams(params: URLSearchParams): ParseResult<string[]> {
  const result = ProductIdsParamSchema.safeParse(param(params, "ids"));
  return result.success ? { ok: true, value: result.data } : firstError(result.error);
}

/** Valor do parâmetro, com vazio tratado como ausente. */
function param(params: URLSearchParams, name: string): string | undefined {
  return params.get(name) || undefined;
}

function firstError(error: z.ZodError): { ok: false; error: string } {
  return { ok: false, error: error.issues[0]?.message ?? "pedido inválido" };
}
