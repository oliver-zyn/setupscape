import type { CategoryId } from "./categories";
import { colorFromNames } from "./colors";
import type { Params3d, SpecValue } from "./product";

type Specs = Readonly<Record<string, SpecValue>>;

/*
 * Filtros por característica do seletor de peças (T95): os chips de cada
 * categoria e a leitura da busca, que transforma palavras como "27", "4k" ou
 * "curvo" em filtros e deixa o resto como busca de texto. Módulo puro: o
 * servidor filtra e conta com ele; o navegador só lê os nomes dos chips.
 */

/** O que os filtros leem de uma peça: os campos públicos bastam. */
export interface FacetTarget {
  specs: Specs;
  params_3d: Params3d;
}

export interface FacetDefinition {
  /** Id na API (`filtros=ultrawide,curvo`): letras minúsculas, números e `_`. */
  id: string;
  /** Texto do chip. */
  label: string;
  matches(product: FacetTarget): boolean;
}

interface FacetSet {
  /** Nome do grupo de chips para o leitor de tela. */
  groupLabel: string;
  facets: readonly FacetDefinition[];
  /** Spec numérica da ordem "Tamanho" (maior primeiro); sem ela, só "Relevância". */
  sizeSpec?: string;
}

// --- Leitura dos specs -------------------------------------------------------------

function numberSpec(specs: Specs, key: string): number | undefined {
  const value = specs[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function textSpec(specs: Specs, key: string): string | undefined {
  const value = specs[key];
  return typeof value === "string" ? value : undefined;
}

interface Resolution {
  width: number;
  height: number;
}

/** `specs.resolucao` ("3440x1440"); outro texto dá `undefined`. */
function resolutionOf(specs: Specs): Resolution | undefined {
  const match = /^\s*(\d+)\s*x\s*(\d+)\s*$/i.exec(textSpec(specs, "resolucao") ?? "");
  return match ? { width: Number(match[1]), height: Number(match[2]) } : undefined;
}

/** Folga da comparação de medidas decimais (27.9 + 0.9 não dá 28.8 exato). */
const EPSILON = 1e-6;

function inRange(value: number | undefined, min: number, max: number): boolean {
  return value !== undefined && value >= min - EPSILON && value <= max + EPSILON;
}

// --- Monitores ---------------------------------------------------------------------

/**
 * A classe de tamanho de uma tela: "27" vai de 26,5 a 27,9 (os 26,5" vendidos
 * como 27"), "32" de 31,5 a 32,9 e "24" de 23,5 a 24,9. Uma medida com
 * decimal ("23.8") é a própria medida.
 */
export function screenSizeRange(inches: number): { min: number; max: number } {
  if (!Number.isInteger(inches)) return { min: inches - 0.05, max: inches + 0.05 };
  return { min: inches - 0.5, max: inches + 0.9 };
}

const ULTRAWIDE_PROPORTIONS: ReadonlySet<string> = new Set(["21:9", "32:9"]);

function hasResolution(width: number, height: number) {
  return ({ specs }: FacetTarget) => {
    const resolution = resolutionOf(specs);
    return resolution?.width === width && resolution.height === height;
  };
}

const MONITOR_FACETS: readonly FacetDefinition[] = [
  {
    id: "ultrawide",
    label: "Ultrawide",
    matches: ({ specs }) => ULTRAWIDE_PROPORTIONS.has(textSpec(specs, "proporcao") ?? ""),
  },
  { id: "curvo", label: "Curvo", matches: ({ specs }) => specs.curvo === true },
  // Os mesmos nomes da linha de características: só 3840x2160 aparece como "4K".
  { id: "4k", label: "4K", matches: hasResolution(3840, 2160) },
  { id: "qhd", label: "QHD", matches: hasResolution(2560, 1440) },
  // Todo monitor do catálogo tem 144 Hz ou mais (filtro do importador).
  {
    id: "240hz",
    label: "240 Hz ou mais",
    matches: ({ specs }) => (numberSpec(specs, "taxa_hz") ?? 0) >= 240,
  },
  {
    id: "27pol",
    label: "27\" ou mais",
    matches: ({ specs }) =>
      (numberSpec(specs, "tamanho_pol") ?? 0) >= screenSizeRange(27).min - EPSILON,
  },
];

// --- Gabinetes ---------------------------------------------------------------------

/** Cor da paleta do STYLE_KIT pelo nome em inglês (a mesma do importador). */
function paletteColor(name: string): string {
  const hex = colorFromNames([name]);
  if (!hex) throw new Error(`cor fora da paleta: ${name}`);
  return hex;
}

function caseType(product: FacetTarget): string | undefined {
  return textSpec(product.specs, "tipo");
}

function hasCaseType(...types: string[]) {
  return (product: FacetTarget) => types.includes(caseType(product) ?? "");
}

function hasColor(name: string) {
  const hex = paletteColor(name);
  return ({ params_3d }: FacetTarget) => params_3d.cor?.toLowerCase() === hex;
}

/** `specs.tipo` e `specs.frente` da classificação de gabinetes (T96). */
const CASE_FACETS: readonly FacetDefinition[] = [
  { id: "panoramico", label: "Panorâmico", matches: hasCaseType("panoramico") },
  {
    id: "malha",
    label: "Malha",
    matches: (product) =>
      textSpec(product.specs, "frente") === "malha" || caseType(product) === "torre_media_malha",
  },
  { id: "compacto", label: "Compacto", matches: hasCaseType("compacto") },
  { id: "mini_torre", label: "Mini torre", matches: hasCaseType("mini_torre") },
  {
    id: "torre_media",
    label: "Torre média",
    matches: hasCaseType("torre_media", "torre_media_malha", "torre_media_vidro"),
  },
  { id: "torre_completa", label: "Torre completa", matches: hasCaseType("torre_completa") },
  { id: "branco", label: "Branco", matches: hasColor("white") },
  { id: "preto", label: "Preto", matches: hasColor("black") },
];

const FACET_SETS: Partial<Record<CategoryId, FacetSet>> = {
  monitor: { groupLabel: "Filtrar monitores", facets: MONITOR_FACETS, sizeSpec: "tamanho_pol" },
  pc_case: { groupLabel: "Filtrar gabinetes", facets: CASE_FACETS },
};

/** Os chips da categoria, na ordem da tela; categoria sem chips devolve lista vazia. */
export function facetsFor(categoria: CategoryId): readonly FacetDefinition[] {
  return FACET_SETS[categoria]?.facets ?? [];
}

/** Nome do grupo de chips ("Filtrar monitores"); `undefined` se a categoria não tem chips. */
export function facetGroupLabel(categoria: CategoryId): string | undefined {
  return FACET_SETS[categoria]?.groupLabel;
}

export function findFacet(categoria: CategoryId, id: string): FacetDefinition | undefined {
  return facetsFor(categoria).find((facet) => facet.id === id);
}

/** Ids na ordem dos chips, sem repetidos e sem os que a categoria não tem. */
export function orderFacetIds(categoria: CategoryId, ids: Iterable<string>): string[] {
  const wanted = new Set(ids);
  return facetsFor(categoria)
    .filter((facet) => wanted.has(facet.id))
    .map((facet) => facet.id);
}

// --- Ordem -------------------------------------------------------------------------

/** "relevancia" é a ordem de sempre (nome do grupo); "tamanho" põe o maior primeiro. */
export const SEARCH_ORDERS = ["relevancia", "tamanho"] as const;
export type SearchOrder = (typeof SEARCH_ORDERS)[number];
export const DEFAULT_SEARCH_ORDER: SearchOrder = "relevancia";

/** As ordens da categoria: "tamanho" só onde há uma medida (monitores). */
export function ordersFor(categoria: CategoryId): readonly SearchOrder[] {
  return FACET_SETS[categoria]?.sizeSpec === undefined ? ["relevancia"] : SEARCH_ORDERS;
}

/** A medida que a ordem "tamanho" compara; sem medida, `undefined` (vai para o fim). */
export function productSize(categoria: CategoryId, product: FacetTarget): number | undefined {
  const key = FACET_SETS[categoria]?.sizeSpec;
  return key === undefined ? undefined : numberSpec(product.specs, key);
}

// --- Busca que entende características ---------------------------------------------

export type PanelFamily = "oled" | "ips" | "va" | "tn";

/** Um filtro lido do texto da busca. */
export type QueryFilter =
  | { tipo: "faceta"; id: string }
  | { tipo: "tamanho"; min: number; max: number }
  | { tipo: "resolucao"; altura: number; largura?: number }
  | { tipo: "taxa"; hz: number }
  | { tipo: "painel"; familia: PanelFamily };

/**
 * Uma característica lida da busca e as palavras de onde veio ("240 hz").
 * A peça casa se passa no filtro ou se o nome tem essas palavras inteiras:
 * "mesh" acha os gabinetes de frente de malha e também o "Black Mesh Side
 * Panel" de frente de vidro.
 */
export interface SearchTerm {
  filtro: QueryFilter;
  palavras: string;
}

export interface ParsedSearchText {
  /** As palavras que não viraram filtro, na ordem digitada: seguem como busca de texto. */
  texto: string;
  termos: SearchTerm[];
}

/** Palavras do painel que contam para cada família ("QD-OLED" tem "oled"). */
const PANEL_WORDS: Readonly<Record<PanelFamily, readonly string[]>> = {
  oled: ["oled", "woled", "qdoled"],
  ips: ["ips", "ahva"],
  va: ["va", "pva"],
  tn: ["tn"],
};

function panelFamilyMatches(painel: string | undefined, familia: PanelFamily): boolean {
  const words = fold(painel ?? "").split(/[^\p{L}\p{N}]+/u);
  return PANEL_WORDS[familia].some((word) => words.includes(word));
}

/** Se a peça passa no filtro lido da busca. */
export function matchesQueryFilter(
  categoria: CategoryId,
  filter: QueryFilter,
  product: FacetTarget,
): boolean {
  const { specs } = product;
  switch (filter.tipo) {
    case "faceta":
      return findFacet(categoria, filter.id)?.matches(product) ?? false;
    case "tamanho":
      return inRange(numberSpec(specs, "tamanho_pol"), filter.min, filter.max);
    case "resolucao": {
      const resolution = resolutionOf(specs);
      return (
        resolution?.height === filter.altura &&
        (filter.largura === undefined || resolution.width === filter.largura)
      );
    }
    case "taxa":
      return numberSpec(specs, "taxa_hz") === filter.hz;
    case "painel":
      return panelFamilyMatches(textSpec(specs, "painel"), filter.familia);
  }
}

/** Minúsculas e sem acentos (a mesma dobra da busca de texto). */
function fold(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
}

/** A palavra dobrada só com letras e números ("Ultra-Wide" vira "ultrawide"). */
function keyword(word: string): string {
  return fold(word).replace(/[^\p{L}\p{N}]+/gu, "");
}

const faceta = (id: string): QueryFilter => ({ tipo: "faceta", id });

/** Uma regra lê a palavra em `index` (e talvez a seguinte) e diz quantas consumiu. */
type WordRule = (words: readonly string[], index: number) => { filtro: QueryFilter; consumed: number } | null;

/** Palavras soltas e pares de palavras que viram um filtro, já dobrados. */
function keywordRule(single: ReadonlyMap<string, QueryFilter>, pairs: ReadonlyMap<string, QueryFilter>): WordRule {
  return (words, index) => {
    const current = keyword(words[index] ?? "");
    const next = words[index + 1];
    const pair = next === undefined ? undefined : pairs.get(`${current} ${keyword(next)}`);
    if (pair) return { filtro: pair, consumed: 2 };
    const filtro = single.get(current);
    return filtro ? { filtro, consumed: 1 } : null;
  };
}

/** Taxas plausíveis de um monitor, para "165hz" e "240 hz". */
const REFRESH_DIGITS = /^(\d{2,3})$/;
const REFRESH_WORD = /^(\d{2,3})hz$/;

const refreshRule: WordRule = (words, index) => {
  const current = keyword(words[index] ?? "");
  const glued = REFRESH_WORD.exec(current);
  if (glued) return { filtro: { tipo: "taxa", hz: Number(glued[1]) }, consumed: 1 };
  const digits = REFRESH_DIGITS.exec(current);
  if (digits && keyword(words[index + 1] ?? "") === "hz") {
    return { filtro: { tipo: "taxa", hz: Number(digits[1]) }, consumed: 2 };
  }
  return null;
};

/** Marca de polegada colada ou solta: 27", 27'', 27pol, 27 polegadas, 27in. */
const INCH_UNIT = String.raw`(?:"|pol|polegadas?|in|inch|inches)`;
const SIZE_WORD = new RegExp(String.raw`^(\d{2}(?:[.,]\d{1,2})?)(${INCH_UNIT})?$`, "u");
const INCH_WORD = new RegExp(`^${INCH_UNIT}$`, "u");

/** A palavra dobrada, com as aspas tipográficas e o duplo apóstrofo como `"`. */
function inchText(word: string): string {
  return fold(word).replace(/''|′′|[“”″]/gu, '"');
}

/** Telas de monitor vão de 10" a 65": "144" ou "2024" não são tamanho. */
const SIZE_MIN = 10;
const SIZE_MAX = 65;

const sizeRule: WordRule = (words, index) => {
  const match = SIZE_WORD.exec(inchText(words[index] ?? ""));
  if (!match?.[1]) return null;
  const inches = Number(match[1].replace(",", "."));
  if (inches < SIZE_MIN || inches > SIZE_MAX) return null;
  const unitApart = !match[2] && INCH_WORD.test(inchText(words[index + 1] ?? ""));
  return { filtro: { tipo: "tamanho", ...screenSizeRange(inches) }, consumed: unitApart ? 2 : 1 };
};

const fullHd: QueryFilter = { tipo: "resolucao", altura: 1080, largura: 1920 };

const MONITOR_RULES: readonly WordRule[] = [
  refreshRule,
  sizeRule,
  keywordRule(
    new Map<string, QueryFilter>([
      ["4k", faceta("4k")],
      ["uhd", faceta("4k")],
      ["qhd", faceta("qhd")],
      ["wqhd", faceta("qhd")],
      ["uwqhd", { tipo: "resolucao", altura: 1440, largura: 3440 }],
      ["2160p", { tipo: "resolucao", altura: 2160 }],
      ["1440p", { tipo: "resolucao", altura: 1440 }],
      ["1080p", { tipo: "resolucao", altura: 1080 }],
      ["fhd", fullHd],
      ["fullhd", fullHd],
      ["curvo", faceta("curvo")],
      ["curva", faceta("curvo")],
      ["curved", faceta("curvo")],
      ["ultrawide", faceta("ultrawide")],
      ["oled", { tipo: "painel", familia: "oled" }],
      ["ips", { tipo: "painel", familia: "ips" }],
      ["va", { tipo: "painel", familia: "va" }],
      ["tn", { tipo: "painel", familia: "tn" }],
    ]),
    new Map([["full hd", fullHd]]),
  ),
];

const CASE_RULES: readonly WordRule[] = [
  keywordRule(
    new Map([
      ["panoramico", faceta("panoramico")],
      ["panoramica", faceta("panoramico")],
      ["panoramic", faceta("panoramico")],
      ["malha", faceta("malha")],
      ["mesh", faceta("malha")],
      ["compacto", faceta("compacto")],
      ["compacta", faceta("compacto")],
      ["itx", faceta("compacto")],
      ["minitorre", faceta("mini_torre")],
      ["branco", faceta("branco")],
      ["branca", faceta("branco")],
      ["preto", faceta("preto")],
      ["preta", faceta("preto")],
    ]),
    new Map([
      ["mini itx", faceta("compacto")],
      ["mini torre", faceta("mini_torre")],
      ["torre media", faceta("torre_media")],
      ["torre completa", faceta("torre_completa")],
    ]),
  ),
];

const QUERY_RULES: Partial<Record<CategoryId, readonly WordRule[]>> = {
  monitor: MONITOR_RULES,
  pc_case: CASE_RULES,
};

/** Termo repetido ("4k 4K") conta uma vez. */
function termKey(term: SearchTerm): string {
  return `${JSON.stringify(term.filtro)} ${keyword(term.palavras)}`;
}

/**
 * Lê a busca palavra por palavra: o que é característica da categoria vira
 * termo (filtro ou as mesmas palavras no nome) e o resto continua como
 * texto. Só palavras inteiras contam:
 * "XG27AQM" e "27GN950" seguem como texto; "27", "27\"" e "34 pol" são
 * tamanho; "165hz" e "240 hz", taxa. Categoria sem regras devolve o texto todo.
 */
export function parseSearchText(categoria: CategoryId, text: string): ParsedSearchText {
  const rules = QUERY_RULES[categoria];
  if (!rules) return { texto: text, termos: [] };
  const words = text.split(/\s+/u).filter((word) => word.length > 0);
  const rest: string[] = [];
  const termos = new Map<string, SearchTerm>();
  let index = 0;
  while (index < words.length) {
    const read = rules.reduce<ReturnType<WordRule>>(
      (found, rule) => found ?? rule(words, index),
      null,
    );
    if (read) {
      const term = { filtro: read.filtro, palavras: words.slice(index, index + read.consumed).join(" ") };
      if (!termos.has(termKey(term))) termos.set(termKey(term), term);
      index += read.consumed;
    } else {
      rest.push(words[index] ?? "");
      index += 1;
    }
  }
  return { texto: rest.join(" "), termos: [...termos.values()] };
}
