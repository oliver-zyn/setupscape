import { keyWord } from "./colors";
import { describeProduct, productLine, type DisplayableProduct } from "./describe";
import { nameWords } from "./parse";

/** Uma peça específica dentro do grupo: é o `produto_id` que a cena guarda. */
export interface ProductOption<P extends DisplayableProduct> {
  product: P;
  /** O que distingue esta opção das outras do grupo ("OC", "White", "27\""). */
  label: string;
  /** Segunda linha da peça (etiquetas e specs). */
  line: string[];
}

/** Variantes da mesma peça (marca + série + chip), mostradas como um item. */
export interface ProductGroup<P extends DisplayableProduct> {
  key: string;
  /** Nome curto do grupo (o da primeira opção). */
  name: string;
  /** Pelo menos uma, ordenadas pelos atributos de variante. */
  options: ProductOption<P>[];
  /** Segunda linha do item: a da peça, ou o que as opções têm em comum e quantas são. */
  line: string[];
}

/** Rótulo de uma opção quando nada a distingue (a variante sem OC, sem cor no nome). */
export const DEFAULT_OPTION_LABEL = "Padrão";

const countFormat = new Intl.NumberFormat("pt-BR");

/**
 * Junta as peças pela chave de grupo, na ordem da primeira aparição de cada
 * grupo. Dentro do grupo, as opções seguem os atributos de variante, então
 * o resultado não depende da ordem das peças no grupo: a mesma lista dá
 * sempre os mesmos grupos, nomes e rótulos.
 */
export function groupProducts<P extends DisplayableProduct>(
  products: readonly P[],
): ProductGroup<P>[] {
  const byKey = new Map<string, P[]>();
  for (const product of products) {
    const key = describeProduct(product).groupKey;
    const members = byKey.get(key);
    if (members) members.push(product);
    else byKey.set(key, [product]);
  }
  return [...byKey].map(([key, members]) => toGroup(key, members));
}

const optionCollator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

/** Ordem das opções: pelos atributos de variante (sem o atributo primeiro), nome e id. */
function compareOptions(a: DisplayableProduct, b: DisplayableProduct): number {
  const variantA = describeProduct(a).variant;
  const variantB = describeProduct(b).variant;
  const width = Math.max(variantA.length, variantB.length);
  for (let index = 0; index < width; index += 1) {
    const valueA = variantA[index];
    const valueB = variantB[index];
    if (valueA === valueB) continue;
    if (valueA === undefined) return -1;
    if (valueB === undefined) return 1;
    const order = optionCollator.compare(withoutThousands(valueA), withoutThousands(valueB));
    if (order !== 0) return order;
  }
  return optionCollator.compare(a.nome, b.nome) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** "1.000 W" vira "1000 W", para vir depois de "850 W" na ordem numérica. */
function withoutThousands(value: string): string {
  return value.replace(/(\d)\.(?=\d{3}(?!\d))/gu, "$1");
}

function toGroup<P extends DisplayableProduct>(key: string, products: P[]): ProductGroup<P> {
  const members = [...products].sort(compareOptions);
  const labels = optionLabels(members);
  const options = members.map((product, index) => ({
    product,
    label: labels[index] ?? DEFAULT_OPTION_LABEL,
    line: productLine(product),
  }));
  const first = members[0] as P;
  return {
    key,
    name: describeProduct(first).name,
    options,
    line: members.length === 1 ? productLine(first) : groupLine(members),
  };
}

/** Specs iguais em todas as opções, mais "2 opções". */
function groupLine(members: readonly DisplayableProduct[]): string[] {
  const [first, ...others] = members.map((product) => describeProduct(product).details);
  const common = (first ?? []).filter((detail) => others.every((details) => details.includes(detail)));
  return [...common, `${countFormat.format(members.length)} opções`];
}

/** Índices dos atributos de variante que mudam dentro do grupo. */
function differingIndexes(variants: readonly (string | undefined)[][]): number[] {
  const width = Math.max(0, ...variants.map((variant) => variant.length));
  return Array.from({ length: width }, (_, index) => index).filter(
    (index) => new Set(variants.map((variant) => variant[index])).size > 1,
  );
}

/**
 * Rótulo de cada opção: os atributos que mudam no grupo ("OC · White").
 * Opções que ainda empatam ganham os specs que as separam, depois as
 * palavras do nome que as separam e, só se o nome também é igual (a base
 * repete a peça), um número: nenhuma opção repete o rótulo de outra.
 */
function optionLabels(members: readonly DisplayableProduct[]): string[] {
  if (members.length === 1) return [DEFAULT_OPTION_LABEL];
  const displays = members.map(describeProduct);
  const indexes = differingIndexes(displays.map((display) => display.variant));
  // Nada muda entre as opções (a base repete a peça): as etiquetas dela, e os empates abaixo.
  const labels = displays.map((display) => {
    const parts =
      indexes.length > 0 ? indexes.flatMap((index) => display.variant[index] ?? []) : display.tags;
    return parts.length > 0 ? parts.join(" · ") : DEFAULT_OPTION_LABEL;
  });
  const withDetails = labels.map((label, index) => {
    const tied = displays.filter((_, position) => position !== index && labels[position] === label);
    if (tied.length === 0) return label;
    const own = displays[index]?.details ?? [];
    const differing = own.filter((detail) => tied.some((other) => !other.details.includes(detail)));
    return [label, ...differing].join(" · ");
  });
  return numberTies(withNameWords(withDetails, members));
}

/**
 * Opções empatadas ganham as palavras do nome da base que as outras não têm
 * ("Bumblebee", "Gravel Sand") ou têm menos vezes ("XC BLACK GAMING … Black"
 * contra "XC GAMING … Black"), na ordem do nome. Ficam de fora a marca do
 * começo e o que o rótulo já diz ("1TB" quando o rótulo é "1 TB").
 */
function withNameWords(labels: readonly string[], members: readonly DisplayableProduct[]): string[] {
  const words = members.map(nameWords);
  const counts = words.map(keyCounts);
  return labels.map((label, index) => {
    const tied = counts.filter((_, position) => labels[position] === label);
    if (tied.length < 2) return label;
    const inLabel = labelKeys(label);
    const own = counts[index] ?? new Map<string, number>();
    const shown = new Map<string, number>();
    const differing = (words[index] ?? []).filter((word) => {
      const key = keyWord(word);
      const fewest = Math.min(...tied.map((other) => other.get(key) ?? 0));
      // Palavra que falta em outra opção e o rótulo já diz é só outra grafia.
      if (key === "" || (fewest === 0 && inLabel.has(key))) return false;
      const used = shown.get(key) ?? 0;
      if (used >= (own.get(key) ?? 0) - fewest) return false;
      shown.set(key, used + 1);
      return true;
    });
    if (differing.length === 0) return label;
    const text = differing.map(trimWord).join(" ");
    // "Padrão" só quer dizer "nada a distinguir": com as palavras, ele sai.
    return label === DEFAULT_OPTION_LABEL ? text : `${label} · ${text}`;
  });
}

/** Sem parênteses, aspas nem vírgula nas pontas: "(2x16GB)" vira "2x16GB". */
function trimWord(word: string): string {
  return word.replace(/^[([{"'“]+|[)\]},;:"'”]+$/gu, "");
}

/** Quantas vezes cada palavra (pela chave) aparece no nome. */
function keyCounts(words: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const word of words) {
    const key = keyWord(word);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Chaves das palavras do rótulo, também de duas em duas ("1 TB" dá "1", "tb" e "1tb"). */
function labelKeys(label: string): Set<string> {
  const keys = label.split(/[\s·]+/u).map(keyWord).filter((key) => key !== "");
  return new Set([...keys, ...keys.slice(1).map((key, index) => `${keys[index] ?? ""}${key}`)]);
}

/** Opções que ainda empatam (a base repete a peça, até no nome) ganham "(1)", "(2)"… */
function numberTies(labels: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return labels.map((label, index) => {
    if (!isTied(labels, index)) return label;
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    return `${label} (${count})`;
  });
}

function isTied(labels: readonly string[], index: number): boolean {
  return labels.some((label, position) => position !== index && label === labels[index]);
}
