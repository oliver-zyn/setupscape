import type { CategoryId } from "./categories";
import type { Product } from "./product";
import { clampInteger } from "@/lib/pagination";

/**
 * Acesso ao catálogo de peças. Hoje o adaptador lê `data/catalog` (veja
 * `file-repository.ts`); depois um adaptador de Postgres implementa a mesma
 * interface. O catálogo inteiro tem megabytes: só o servidor o carrega, e o
 * navegador recebe apenas páginas de busca e as peças pedidas por id.
 */
export interface CatalogRepository {
  /** A peça com este id, ou null se não existe. */
  getById(id: string): Promise<Product | null>;
  /**
   * As peças com estes ids, na ordem pedida. Ids inexistentes são ignorados e
   * ids repetidos aparecem uma vez só, na posição da primeira ocorrência.
   */
  getByIds(ids: readonly string[]): Promise<Product[]>;
  /** Uma página das peças da categoria que casam com o texto. */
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
   */
  texto?: string;
  /** Padrão 20, máximo 50. */
  limite?: number;
  /** Quantas peças pular, para paginar. Padrão 0. */
  offset?: number;
}

export interface CatalogSearchResult {
  /**
   * Ordenadas por nome (pt-BR, números em ordem numérica: "RTX 4060" antes de
   * "RTX 4070"), depois marca e id, para a ordem ser estável entre páginas.
   */
  produtos: Product[];
  /** Total de peças que casam, para a paginação. */
  total: number;
  /** Limite e offset efetivamente aplicados. */
  limite: number;
  offset: number;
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
  tokens: string[];
  limite: number;
  offset: number;
}

/**
 * Aplica padrões e limites à busca: todo adaptador usa a mesma regra. Limite
 * fora de 1..50 é ajustado para a faixa; offset negativo vira 0.
 */
export function normalizeSearchQuery(query: CatalogSearchQuery): NormalizedSearchQuery {
  return {
    categoria: query.categoria,
    tokens: searchTokens(query.texto ?? ""),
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

