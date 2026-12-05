import type { CategoryId } from "./categories";
import { describeProduct, registerGroupNames } from "./display";
import { facetsFor, matchesQueryFilter, productSize } from "./facets";
import type { Product } from "./product";
import {
  foldSearchText,
  normalizeSearchQuery,
  type CatalogRepository,
  type CatalogSearchQuery,
  type CatalogSearchResult,
  type NormalizedSearchQuery,
} from "./repository";

/**
 * Nome e marca dobrados, só com letras e números colados, e onde começa cada
 * palavra. Sequências de letras e de números contam como palavras separadas.
 */
interface SearchableText {
  compact: string;
  wordStarts: number[];
  /** Onde começa ou acaba alguma palavra (inclui o fim do texto). */
  boundaries: ReadonlySet<number>;
}

interface IndexedProduct {
  product: Product;
  text: SearchableText;
  /** Os chips da categoria em que a peça entra. */
  facets: ReadonlySet<string>;
  /** A medida da ordem "tamanho", se a categoria tem uma. */
  size: number | undefined;
}

/** Um grupo que casa com a busca e as peças dele que casam. */
interface GroupMatch {
  members: IndexedProduct[];
  size: number;
}

/** Variantes da mesma peça (veja `catalog/display`): a busca pagina por grupo. */
interface IndexedGroup {
  name: string;
  key: string;
  members: IndexedProduct[];
}

function toSearchableText(text: string): SearchableText {
  const words = foldSearchText(text).match(/\p{L}+|\p{N}+/gu) ?? [];
  const wordStarts: number[] = [];
  let compact = "";
  for (const word of words) {
    wordStarts.push(compact.length);
    compact += word;
  }
  return { compact, wordStarts, boundaries: new Set([...wordStarts, compact.length]) };
}

/** A palavra da busca casa se começar no início de alguma palavra da peça. */
function matchesToken({ compact, wordStarts }: SearchableText, token: string): boolean {
  return wordStarts.some((start) => compact.startsWith(token, start));
}

/** Palavras inteiras, em sequência: "240hz" casa com "240Hz", "mesh" não casa com "Meshify". */
function matchesWholeWords({ compact, wordStarts, boundaries }: SearchableText, words: string): boolean {
  return (
    words.length > 0 &&
    wordStarts.some((start) => compact.startsWith(words, start) && boundaries.has(start + words.length))
  );
}

const nameCollator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

function compareProducts(a: Product, b: Product): number {
  return (
    nameCollator.compare(a.nome, b.nome) ||
    nameCollator.compare(a.marca, b.marca) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

function compareGroups(a: IndexedGroup, b: IndexedGroup): number {
  return nameCollator.compare(a.name, b.name) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}

function indexProduct(product: Product): IndexedProduct {
  const facets = facetsFor(product.categoria).filter((facet) => facet.matches(product));
  return {
    product,
    text: toSearchableText(`${product.nome} ${product.marca}`),
    facets: new Set(facets.map((facet) => facet.id)),
    size: productSize(product.categoria, product),
  };
}

/** A maior medida entre as peças; sem medida, fica atrás de todas. */
function groupSize(members: readonly IndexedProduct[]): number {
  return Math.max(...members.map(({ size }) => size ?? Number.NEGATIVE_INFINITY));
}

/**
 * Filtra os grupos da categoria e conta os chips na mesma passada. A peça
 * precisa casar com o texto, os termos lidos do texto (filtro ou as mesmas
 * palavras inteiras no nome) e os chips ligados (só o filtro); o
 * chip conta os grupos com alguma dessas peças que também entra nele.
 */
function matchGroups(
  groups: readonly IndexedGroup[],
  query: NormalizedSearchQuery,
): { matches: GroupMatch[]; counts: Map<string, number> } {
  const { categoria, tokens, termos, facetas } = query;
  const counts = new Map(facetsFor(categoria).map((facet) => [facet.id, 0]));
  const matches: GroupMatch[] = [];
  const matchesQuery = ({ text, facets, product }: IndexedProduct) =>
    tokens.every((token) => matchesToken(text, token)) &&
    facetas.every((id) => facets.has(id)) &&
    termos.every(
      ({ filtro, palavra }) =>
        matchesQueryFilter(categoria, filtro, product) || matchesWholeWords(text, palavra),
    );

  for (const { members } of groups) {
    const found = members.filter(matchesQuery);
    if (found.length === 0) continue;
    matches.push({ members: found, size: groupSize(found) });
    for (const [id, count] of counts) {
      if (found.some(({ facets }) => facets.has(id))) counts.set(id, count + 1);
    }
  }
  if (query.ordem === "tamanho") {
    // `sort` é estável: no empate (e entre os sem medida), fica a ordem do nome.
    matches.sort((a, b) => (a.size === b.size ? 0 : b.size - a.size));
  }
  return { matches, counts };
}

/**
 * Grupos da categoria pelo nome do grupo (o mesmo que o navegador mostra);
 * dentro do grupo, as peças seguem ordenadas por nome.
 */
function groupCategory(products: readonly IndexedProduct[]): IndexedGroup[] {
  const groups = new Map<string, IndexedGroup>();
  for (const indexed of products) {
    const { groupKey, name } = describeProduct(indexed.product);
    const group = groups.get(groupKey);
    if (group) group.members.push(indexed);
    else groups.set(groupKey, { key: groupKey, name, members: [indexed] });
  }
  return [...groups.values()].sort(compareGroups);
}

/**
 * Catálogo em memória, já indexado por id e por categoria (cada categoria
 * agrupada e ordenada uma vez) e com o nome de cada grupo registrado (veja
 * `catalog/display`). Base do adaptador em arquivo e útil em testes. As
 * peças são congeladas: quem recebe uma peça não altera o cache dos outros.
 */
export function createMemoryCatalogRepository(products: readonly Product[]): CatalogRepository {
  registerGroupNames(products);
  const byId = new Map<string, Product>();
  const byCategory = new Map<CategoryId, IndexedProduct[]>();

  for (const product of [...products].sort(compareProducts)) {
    if (byId.has(product.id)) {
      throw new Error(`id de peça repetido no catálogo: ${product.id}`);
    }
    deepFreeze(product);
    byId.set(product.id, product);
    const list = byCategory.get(product.categoria) ?? [];
    list.push(indexProduct(product));
    byCategory.set(product.categoria, list);
  }

  const groupsByCategory = new Map<CategoryId, IndexedGroup[]>(
    [...byCategory].map(([categoria, list]) => [categoria, groupCategory(list)]),
  );

  return {
    async getById(id) {
      return byId.get(id) ?? null;
    },

    async getByIds(ids) {
      const found: Product[] = [];
      for (const id of new Set(ids)) {
        const product = byId.get(id);
        if (product) found.push(product);
      }
      return found;
    },

    async search(query: CatalogSearchQuery): Promise<CatalogSearchResult> {
      const normalized = normalizeSearchQuery(query);
      const { categoria, limite, offset } = normalized;
      const { matches, counts } = matchGroups(groupsByCategory.get(categoria) ?? [], normalized);
      return {
        produtos: matches
          .slice(offset, offset + limite)
          .flatMap(({ members }) => members.map(({ product }) => product)),
        total: matches.length,
        limite,
        offset,
        facetas: [...counts].map(([id, total]) => ({ id, total })),
      };
    },
  };
}

function deepFreeze(value: unknown): void {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
}
