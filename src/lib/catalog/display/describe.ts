import { CATEGORIES, type CategoryId } from "../categories";
import type { SpecValue } from "../product";
import { shortSpecSlots, shortSpecs } from "@/lib/parts/specs";
import { colorLabel, foldWord, keyWord } from "./colors";
import { pickGroupName, registeredGroupName, setGroupNames } from "./names";
import { parseProductName } from "./parse";

/** O que a exibição precisa da peça (vale para `Product` e `PublicProduct`). */
export interface DisplayableProduct {
  id: string;
  categoria: CategoryId;
  nome: string;
  marca: string;
  specs: Readonly<Record<string, SpecValue>>;
  /** Nome do grupo que a API manda junto da peça (veja `names.ts`). */
  nome_grupo?: string | undefined;
}

export interface ProductDisplay {
  /**
   * Chave do grupo de variantes: categoria, marca, série e chip, sem
   * diferenciar maiúsculas nem pontuação. Peças com a mesma chave aparecem
   * como um item só, com opções.
   */
  groupKey: string;
  /**
   * Nome curto: marca + série + chip ("ASUS ROG Astral BTF RTX 5090"), o
   * mesmo em todas as peças do grupo (veja `names.ts`). Só é vazio se o nome
   * da base for vazio (o schema do catálogo não deixa).
   */
  name: string;
  /** Etiquetas da variante: "OC" e a cor normalizada ("Black / Silver"). */
  tags: string[];
  /** Até 3 specs que o nome não diz (comprimento, slots, tamanho, Hz…). */
  details: string[];
  /**
   * Atributos que podem distinguir as opções de um grupo, sempre na mesma
   * ordem para a categoria (`undefined` quando a peça não tem).
   */
  variant: (string | undefined)[];
}

const MANUAL_CATEGORIES: ReadonlySet<CategoryId> = new Set([
  "deskmat",
  "lamp",
  "plant",
  "poster",
  "monitor_arm",
  "led_strip",
  "monitor_light_bar",
  "wall_shelf",
  "hex_panel",
  "clock",
  "speaker",
  "mic_arm",
  "webcam",
  "headset_stand",
  "gamepad",
  "figure",
  "rug",
  "stool",
  "slat_panel",
  "dreamcatcher",
  "star_projector",
  "wrist_rest",
]);

/** Categorias cujo nome sem modelo só repete a linha de características. */
const DESCRIBED_BY_SPECS: ReadonlySet<CategoryId> = new Set(["monitor", "pc_case"]);

/**
 * Itens feitos à mão (tapete, luminária, planta, pôster, braço do monitor,
 * fita de LED, prateleira, painel hexagonal, os acessórios, o quarto
 * vestido e o apoio de pulso): o nome já é curto e descritivo.
 */
export function isHandmade(categoria: CategoryId): boolean {
  return MANUAL_CATEGORIES.has(categoria);
}

const cache = new WeakMap<DisplayableProduct, ProductDisplay>();

/**
 * Marca para exibir: a da base. Marca toda em minúsculas pode ser o jeito
 * dela ("be quiet!", "iiyama") ou descuido ("acer"): vale como o nome da
 * peça a escreve, quando ele começa por ela ("Acer Nitro…").
 */
function displayBrand(product: DisplayableProduct): string {
  const brand = product.marca.trim();
  if (brand !== brand.toLowerCase()) return brand;
  const brandWords = brand.split(/\s+/u).length;
  const prefix = product.nome.trim().split(/\s+/u).slice(0, brandWords).join(" ");
  return prefix.toLowerCase() === brand ? prefix : brand;
}

/**
 * Nome curto, etiquetas e segunda linha da peça: a busca, o painel, a lista
 * de peças, o card e a página pública mostram a mesma coisa. O nome é o do
 * grupo: o que veio da API em `nome_grupo` ou o que o catálogo carregado
 * registrou; sem nenhum dos dois, o da própria peça.
 */
export function describeProduct(product: DisplayableProduct): ProductDisplay {
  const display = ownDisplay(product);
  const name = product.nome_grupo ?? registeredGroupName(display.groupKey) ?? display.name;
  return name === display.name ? display : { ...display, name };
}

/** Lê o nome da peça sozinha (resultado guardado por objeto). */
function ownDisplay(product: DisplayableProduct): ProductDisplay {
  const cached = cache.get(product);
  if (cached) return cached;
  const display = isHandmade(product.categoria)
    ? describeManual(product)
    : describeImported(product);
  cache.set(product, display);
  return display;
}

/**
 * Registra o nome de cada grupo do catálogo carregado: a grafia mais comum
 * entre as peças dele. Chamado pelo repositório antes de agrupar.
 */
export function registerGroupNames(products: readonly DisplayableProduct[]): void {
  const spellings = new Map<string, string[]>();
  for (const product of products) {
    const { groupKey, name } = ownDisplay(product);
    const list = spellings.get(groupKey);
    if (list) list.push(name);
    else spellings.set(groupKey, [name]);
  }
  setGroupNames([...spellings].map(([groupKey, names]) => [groupKey, pickGroupName(names)] as const));
}

/** Só o nome curto. */
export function displayName(product: DisplayableProduct): string {
  return describeProduct(product).name;
}

/**
 * O nome oficial, como está no catálogo ("Acer ED270R Sbiipx 27\" 1080p
 * 165Hz VA Curved Monitor"), quando diz algo além do nome curto: os detalhes
 * da peça mostram embaixo dele, com o código do fabricante. `undefined` se
 * os dois são iguais (os itens feitos à mão).
 */
export function officialName(product: DisplayableProduct): string | undefined {
  const name = product.nome.trim();
  return name === "" || name === displayName(product) ? undefined : name;
}

/** A segunda linha da peça: etiquetas da variante e specs que o nome não diz. */
export function productLine(product: DisplayableProduct): string[] {
  const { tags, details } = describeProduct(product);
  return [...tags, ...details];
}

function describeManual(product: DisplayableProduct): ProductDisplay {
  const name = product.nome.trim();
  return {
    groupKey: `${product.categoria}|${product.id}`,
    name,
    tags: [],
    details: shortSpecs(product),
    variant: [],
  };
}

function describeImported(product: DisplayableProduct): ProductDisplay {
  // Sem nome não há o que mostrar: a marca sozinha não identifica a peça.
  if (product.nome.trim() === "") return { ...describeManual(product), name: "" };
  const parsed = parseProductName(product);
  const brand = displayBrand(product);
  const series = parsed.series.length > 0 || parsed.chip ? parsed.series : fallbackSeries(product);
  const name = [brand, ...series, parsed.chip ?? ""].filter((part) => part !== "").join(" ");
  const color = colorLabel(parsed.colors);
  const oc = parsed.oc ? "OC" : undefined;
  const details = shortSpecs(product);
  const keyParts = [product.categoria, brand, ...series, parsed.chip ?? ""].map(keyWord);
  return {
    groupKey: keyParts.filter((part) => part !== "").join("|") || `${product.categoria}|${product.id}`,
    name: name || product.nome.trim(),
    tags: [oc, color].filter((tag): tag is string => tag !== undefined),
    details,
    variant: variantOf(product, { oc, color, extras: parsed.extras.join(" ") || undefined }),
  };
}

/**
 * Quando as regras tiraram tudo (o nome era só descrição): o monitor e o
 * gabinete ficam com o nome da categoria ("KTC Monitor"), porque o resto do
 * nome só repete a linha de características, e as peças da marca sem modelo
 * viram opções de um grupo; as outras categorias ficam com o nome sem a marca.
 */
function fallbackSeries(product: DisplayableProduct): string[] {
  const withoutBrand = nameWithoutBrand(product);
  if (isDescriptionOnly(product, withoutBrand)) return [CATEGORIES[product.categoria].label];
  return withoutBrand.length > 0 ? withoutBrand : product.nome.trim().split(/\s+/u);
}

function nameWithoutBrand(product: DisplayableProduct): string[] {
  const words = product.nome.trim().split(/\s+/u);
  const brandWords = product.marca.trim().split(/\s+/u).length;
  return foldWord(words.slice(0, brandWords).join("")) === foldWord(product.marca)
    ? words.slice(brandWords)
    : words;
}

/** Só símbolos ("✨") não é descrição: fica como veio, e o card e a imagem do link o pulam. */
function isDescriptionOnly(product: DisplayableProduct, withoutBrand: readonly string[]): boolean {
  return DESCRIBED_BY_SPECS.has(product.categoria) && withoutBrand.some((word) => foldWord(word) !== "");
}

/**
 * Monitor ou gabinete sem modelo no nome, que ficou com o nome genérico da
 * categoria ("KTC Monitor"). O card acrescenta o tamanho do monitor, para
 * dois genéricos da mesma marca não saírem iguais.
 */
export function hasGenericName(product: DisplayableProduct): boolean {
  if (isHandmade(product.categoria) || product.nome.trim() === "") return false;
  const parsed = parseProductName(product);
  return (
    parsed.series.length === 0 && parsed.chip === undefined && isDescriptionOnly(product, nameWithoutBrand(product))
  );
}

interface ParsedVariant {
  oc: string | undefined;
  color: string | undefined;
  extras: string | undefined;
}

/**
 * Atributos de variante por categoria, na ordem em que entram no rótulo da
 * opção: placa de vídeo por OC e memória, monitor por tamanho, resolução,
 * taxa, painel e curvatura, memória RAM por capacidade e velocidade,
 * gabinete por cor e lateral. Cada spec fica no seu lugar mesmo quando
 * outro falta: um monitor sem tamanho não compara a resolução dele com o
 * tamanho de outro.
 */
function variantOf(product: DisplayableProduct, parsed: ParsedVariant): (string | undefined)[] {
  const [first, second, third, fourth, fifth] = shortSpecSlots(product).map((spec) => spec ?? undefined);
  switch (product.categoria) {
    case "gpu":
      return [parsed.oc, first, parsed.color, parsed.extras];
    case "monitor":
      return [first, second, third, fourth, fifth, parsed.color, parsed.extras];
    case "ram":
      return [first, second, third, parsed.color, parsed.extras];
    case "pc_case":
      return [parsed.color, second, first, parsed.extras];
    case "psu":
    case "storage":
      return [first, parsed.color, parsed.extras];
    default:
      return [parsed.color, parsed.extras];
  }
}
