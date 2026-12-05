import type { CategoryId } from "./categories";
import {
  DEFAULT_SEARCH_ORDER,
  orderFacetIds,
  ordersFor,
  parseSearchText,
  type QueryFilter,
  type SearchOrder,
} from "./facets";
import type { Product } from "./product";
import { clampInteger } from "@/lib/pagination";

/**
 * Acesso ao catálogo de peças. Hoje o adaptador lê `data/catalog` (veja
 * `file-repository.ts`); depois um adaptador de Postgres implementa a mesma
 * interface. O catálogo inteiro tem megabytes: só o servidor o carrega, e o
 * navegador recebe apenas páginas de busca e as peças pedidas por id.
 *
 * Todo adaptador (o de arquivo, o futuro de Postgres) precisa chamar
 * `registerGroupNames` (de `catalog/display`) com o catálogo inteiro de cada
 * categoria antes de servir peças, como faz `createMemoryCatalogRepository`.
 * Sem isso, as opções de um grupo voltam a mostrar grafias diferentes da
 * série ("DARK BASE" e "Dark Base") e nenhum teste do adaptador percebe.
 */
export interface CatalogRepository {
  /** A peça com este id, ou null se não existe. */
  getById(id: string): Promise<Product | null>;
  /**
   * As peças com estes ids, na ordem pedida. Ids inexistentes são ignorados e
   * ids repetidos aparecem uma vez só, na posição da primeira ocorrência.
   */
  getByIds(ids: readonly string[]): Promise<Product[]>;
  /**
   * Uma página dos grupos de variantes da categoria (veja `catalog/display`)
   * que têm alguma peça casando com o texto. Paginar por grupo garante que
   * um grupo nunca se parte entre páginas.
   */
  search(query: CatalogSearchQuery): Promise<CatalogSearchResult>;
}

export interface CatalogSearchQuery {
  categoria: CategoryId;
  /**
   * Busca por nome e marca sem diferenciar maiúsculas nem acentos. Toda
   * palavra digitada precisa casar com o começo de uma palavra da peça, em
   * qualquer ordem. Letras e números contam como palavras separadas e a
   * pontuação é ignorada: "rtx4070" casa com "RTX 4070" e "4070" com
   * "RTX4070", mas "rtx" não casa com "Displayport XFX". Vazio lista tudo.
   * Nas categorias com chips, as palavras que são característica ("27",
   * "4k", "curvo", "malha") viram filtros (veja `parseSearchText`).
   */
  texto?: string;
  /**
   * Chips ligados (ids de `facetsFor(categoria)`), combinados com E entre si
   * e com o texto. Ids que a categoria não tem são ignorados.
   */
  facetas?: readonly string[];
  /** Padrão "relevancia"; "tamanho" (maior primeiro) só onde a categoria tem medida. */
  ordem?: SearchOrder;
  /** Grupos por página. Padrão 20, máximo 50. */
  limite?: number;
  /** Quantos grupos pular, para paginar. Padrão 0. */
  offset?: number;
}

export interface CatalogSearchResult {
  /**
   * As peças que casam dos grupos da página, cada grupo em sequência. Os
   * grupos seguem o nome curto (pt-BR, números em ordem numérica: "RTX 4060"
   * antes de "RTX 4070") e a chave; as peças do grupo, o nome, a marca e o
   * id. Na ordem "tamanho", o grupo com a maior medida vem antes e o empate
   * mantém a ordem do nome. A ordem é estável entre páginas.
   */
  produtos: Product[];
  /** Total de grupos que casam, para a paginação. */
  total: number;
  /** Limite e offset efetivamente aplicados, em grupos. */
  limite: number;
  offset: number;
  /**
   * Cada chip da categoria, na ordem da tela (vazia sem chips), com o total
   * de grupos que a busca teria com ele ligado junto dos que já estão: num
   * chip ligado, o próprio `total`.
   */
  facetas: FacetCount[];
}

export interface FacetCount {
  id: string;
  total: number;
}

export const DEFAULT_SEARCH_LIMIT = 20;
export const MAX_SEARCH_LIMIT = 50;
/**
 * Limite único do texto da busca: o campo do painel não deixa passar disso,
 * a API recusa acima disso e o repositório corta o que sobrar.
 */
export const MAX_SEARCH_TEXT_LENGTH = 80;
const MAX_SEARCH_TOKENS = 8;

export interface NormalizedSearchQuery {
  categoria: CategoryId;
  /** As palavras da busca que não viraram filtro. */
  tokens: string[];
  /**
   * Características lidas do texto ("27", "4k"): a peça casa com o filtro
   * ou com `palavra` (as palavras de onde veio, coladas e dobradas como os
   * tokens) inteira no nome.
   */
  termos: { filtro: QueryFilter; palavra: string }[];
  /** Chips ligados, na ordem da tela. */
  facetas: string[];
  ordem: SearchOrder;
  limite: number;
  offset: number;
}

/**
 * Aplica padrões e limites à busca: todo adaptador usa a mesma regra. Limite
 * fora de 1..50 é ajustado para a faixa; offset negativo vira 0; chips que a
 * categoria não tem saem e uma ordem que ela não oferece vira "relevancia".
 */
export function normalizeSearchQuery(query: CatalogSearchQuery): NormalizedSearchQuery {
  const { categoria } = query;
  const parsed = parseSearchText(categoria, (query.texto ?? "").slice(0, MAX_SEARCH_TEXT_LENGTH));
  const ordem = query.ordem ?? DEFAULT_SEARCH_ORDER;
  return {
    categoria,
    tokens: searchTokens(parsed.texto),
    termos: parsed.termos.map(({ filtro, palavras }) => ({
      filtro,
      palavra: searchTokens(palavras).join(""),
    })),
    facetas: orderFacetIds(categoria, query.facetas ?? []),
    ordem: ordersFor(categoria).includes(ordem) ? ordem : DEFAULT_SEARCH_ORDER,
    limite: clampInteger(query.limite, DEFAULT_SEARCH_LIMIT, 1, MAX_SEARCH_LIMIT),
    offset: clampInteger(query.offset, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}

/** Minúsculas e sem acentos. */
export function foldSearchText(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
}

/**
 * Palavras da busca: dobradas, só com letras e números, sem vazias nem
 * repetidas ("4070-Ti" vira "4070ti").
 */
export function searchTokens(text: string): string[] {
  const words = text.slice(0, MAX_SEARCH_TEXT_LENGTH).split(/\s+/u);
  const tokens = words
    .map((word) => foldSearchText(word).replace(/[^\p{L}\p{N}]+/gu, ""))
    .filter((token) => token.length > 0);
  return [...new Set(tokens)].slice(0, MAX_SEARCH_TOKENS);
}

