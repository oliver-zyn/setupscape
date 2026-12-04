import type { ImportedCategoryId } from "./categories";
import { colorNameFromHex } from "./colors";
import { PRODUCT_NAME_MAX, type Product } from "./product";

/**
 * Registros diferentes da base podem chegar com o mesmo nome: o nome de
 * gabinete perde a descrição depois de "with" (painel, portas e às vezes a cor)
 * e a própria base repete nomes, como as cores de uma mesma GPU ou monitor.
 * Sem um diferencial no nome, a deduplicação juntaria o gabinete de vidro com
 * o de malha, ou a GPU preta com a branca.
 *
 * Para cada categoria, os atributos que distinguem variantes e aparecem no site.
 */
type VariantAttributes = (product: Product) => ReadonlyArray<string | undefined>;

const colorOnly: VariantAttributes = (product) => [colorNameFromHex(product.params_3d.cor)];

const VARIANT_ATTRIBUTES: Partial<Record<ImportedCategoryId, VariantAttributes>> = {
  pc_case: (product) => [
    textSpec(product.specs.painel_lateral),
    colorNameFromHex(product.params_3d.cor),
  ],
  gpu: colorOnly,
  monitor: colorOnly,
};

function textSpec(value: Product["specs"][string] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Chave de comparação de nomes: sem diferenciar maiúsculas. */
export function nameKey(product: Pick<Product, "nome">): string {
  return product.nome.toLowerCase();
}

function groupByName(products: readonly Product[]): Map<string, Product[]> {
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    const group = groups.get(nameKey(product));
    if (group) group.push(product);
    else groups.set(nameKey(product), [product]);
  }
  return groups;
}

/** Valores dos atributos que mudam dentro do grupo, um rótulo por peça do grupo. */
function variantLabels(group: readonly Product[], attributesOf: VariantAttributes): string[] {
  const attributes = group.map(attributesOf);
  const width = Math.max(...attributes.map((values) => values.length));
  const differs = Array.from({ length: width }, (_, index) =>
    new Set(attributes.map((values) => values[index])).size > 1,
  );
  return attributes.map((values) =>
    values.filter((value, index) => differs[index] && value !== undefined).join(", "),
  );
}

/**
 * Peças com o mesmo nome que diferem num atributo de variante ganham esse
 * atributo entre parênteses: "Fractal Design North XL ATX Full Tower Black
 * (Mesh)". Peças iguais nesses atributos ficam com o mesmo nome e a
 * deduplicação mantém uma. Não depende da ordem das peças.
 */
export function labelVariants(
  category: ImportedCategoryId,
  products: readonly Product[],
): Product[] {
  const attributesOf = VARIANT_ATTRIBUTES[category];
  if (!attributesOf) return [...products];

  const labels = new Map<Product, string>();
  for (const group of groupByName(products).values()) {
    if (group.length < 2) continue;
    const groupLabels = variantLabels(group, attributesOf);
    group.forEach((product, index) => labels.set(product, groupLabels[index] ?? ""));
  }

  return products.map((product) => {
    const label = labels.get(product);
    const nome = label ? `${product.nome} (${label})` : product.nome;
    return nome.length <= PRODUCT_NAME_MAX && nome !== product.nome ? { ...product, nome } : product;
  });
}
