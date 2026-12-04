import * as z from "zod";
import { ModelIdSchema, ProductIdSchema } from "../scene/schema";
import { CATEGORY_IDS, type CategoryId } from "./categories";
import { displayName } from "./display";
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
});

export type CatalogSearchResponse = z.infer<typeof CatalogSearchResponseSchema>;

export const CatalogProductsResponseSchema = z.object({
  produtos: z.array(PublicProductSchema),
});

export type CatalogProductsResponse = z.infer<typeof CatalogProductsResponseSchema>;

export const CatalogErrorResponseSchema = z.object({ erro: z.string() });

export type CatalogErrorResponse = z.infer<typeof CatalogErrorResponseSchema>;

const SearchParamsSchema = z.object({
  categoria: z.enum(CATEGORY_IDS, {
    error: (issue) => (issue.input === undefined ? "informe a categoria" : "categoria inválida"),
  }),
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
});

export interface CatalogSearchRequest {
  categoria: CategoryId;
  texto?: string;
  offset?: number;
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

/** Query da busca: `categoria` obrigatória, `texto` e `offset` opcionais. */
export function parseSearchParams(params: URLSearchParams): ParseResult<CatalogSearchRequest> {
  const result = SearchParamsSchema.safeParse({
    categoria: param(params, "categoria"),
    texto: param(params, "texto"),
    offset: param(params, "offset"),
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
