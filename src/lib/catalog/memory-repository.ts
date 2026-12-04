import type { CategoryId } from "./categories";
import type { Product } from "./product";
import {
  foldSearchText,
  normalizeSearchQuery,
  type CatalogRepository,
  type CatalogSearchQuery,
  type CatalogSearchResult,
} from "./repository";

/**
 * Nome e marca dobrados, só com letras e números colados, e onde começa cada
 * palavra. Sequências de letras e de números contam como palavras separadas.
 */
interface SearchableText {
  compact: string;
  wordStarts: number[];
}

interface IndexedProduct {
  product: Product;
  text: SearchableText;
}

function toSearchableText(text: string): SearchableText {
  const words = foldSearchText(text).match(/\p{L}+|\p{N}+/gu) ?? [];
  const wordStarts: number[] = [];
  let compact = "";
  for (const word of words) {
    wordStarts.push(compact.length);
    compact += word;
  }
  return { compact, wordStarts };
}

/** A palavra da busca casa se começar no início de alguma palavra da peça. */
function matchesToken({ compact, wordStarts }: SearchableText, token: string): boolean {
  return wordStarts.some((start) => compact.startsWith(token, start));
}

const nameCollator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

function compareProducts(a: Product, b: Product): number {
  return (
    nameCollator.compare(a.nome, b.nome) ||
    nameCollator.compare(a.marca, b.marca) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * Catálogo em memória, já indexado por id e por categoria (cada categoria
 * ordenada uma vez). Base do adaptador em arquivo e útil em testes. As peças
 * são congeladas: quem recebe uma peça não altera o cache dos outros.
 */
export function createMemoryCatalogRepository(products: readonly Product[]): CatalogRepository {
  const byId = new Map<string, Product>();
  const byCategory = new Map<CategoryId, IndexedProduct[]>();

  for (const product of [...products].sort(compareProducts)) {
    if (byId.has(product.id)) {
      throw new Error(`id de peça repetido no catálogo: ${product.id}`);
    }
    deepFreeze(product);
    byId.set(product.id, product);
    const list = byCategory.get(product.categoria) ?? [];
    list.push({ product, text: toSearchableText(`${product.nome} ${product.marca}`) });
    byCategory.set(product.categoria, list);
  }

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
      const { categoria, tokens, limite, offset } = normalizeSearchQuery(query);
      const candidates = byCategory.get(categoria) ?? [];
      const matches =
        tokens.length === 0
          ? candidates
          : candidates.filter(({ text }) => tokens.every((token) => matchesToken(text, token)));
      return {
        produtos: matches.slice(offset, offset + limite).map(({ product }) => product),
        total: matches.length,
        limite,
        offset,
      };
    },
  };
}

function deepFreeze(value: unknown): void {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
}
