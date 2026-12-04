import type { CategoryId } from "@/lib/catalog/categories";
import type { SpecValue } from "@/lib/catalog/product";

/** O que o seletor de tamanho precisa da peça (vale para `PublicProduct`). */
export interface DeskmatProduct {
  id: string;
  categoria: CategoryId;
  specs: Readonly<Record<string, SpecValue>>;
  params_3d: { cor?: string };
}

/** Um tamanho de tapete do catálogo, com as peças (cores) que o têm. */
export interface DeskmatSize<P extends DeskmatProduct> {
  /** "90x40": estável, serve de `key` e de valor do rádio. */
  key: string;
  /** "90 × 40 cm". */
  label: string;
  /** Pelo menos uma, na ordem recebida. */
  products: readonly P[];
}

/**
 * Chave do tamanho pelas specs `largura_cm` e `profundidade_cm` do tapete;
 * `null` em outra categoria ou sem as duas medidas.
 */
export function deskmatSizeKey(product: DeskmatProduct): string | null {
  const width = product.specs.largura_cm;
  const depth = product.specs.profundidade_cm;
  if (product.categoria !== "deskmat" || !isMeasure(width) || !isMeasure(depth)) {
    return null;
  }
  return `${width}x${depth}`;
}

/** Os tamanhos dos tapetes recebidos, da menor para a maior área. */
export function deskmatSizes<P extends DeskmatProduct>(products: readonly P[]): DeskmatSize<P>[] {
  const bySize = new Map<string, { width: number; depth: number; products: P[] }>();
  for (const product of products) {
    const key = deskmatSizeKey(product);
    const { largura_cm: width, profundidade_cm: depth } = product.specs;
    if (key === null || !isMeasure(width) || !isMeasure(depth)) continue;
    const size = bySize.get(key);
    if (size) size.products.push(product);
    else bySize.set(key, { width, depth, products: [product] });
  }
  return [...bySize]
    .sort(([, a], [, b]) => a.width * a.depth - b.width * b.depth || a.width - b.width)
    .map(([key, { width, depth, products: sized }]) => ({
      key,
      label: `${width} × ${depth} cm`,
      products: sized,
    }));
}

/**
 * A peça do tamanho escolhido: a da mesma cor de catálogo do tapete atual, se
 * houver; senão a primeira do tamanho.
 */
export function productForSize<P extends DeskmatProduct>(
  size: DeskmatSize<P>,
  current: DeskmatProduct | undefined,
): P {
  const [first] = size.products;
  if (!first) {
    throw new Error(`tamanho sem peças: ${size.key}`);
  }
  const color = current?.params_3d.cor?.toLowerCase();
  return size.products.find((product) => product.params_3d.cor?.toLowerCase() === color) ?? first;
}

function isMeasure(value: SpecValue | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
