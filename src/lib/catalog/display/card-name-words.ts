import type { CategoryId } from "../categories";
import { colorWord, foldWord } from "./colors";

/*
 * As palavras de `cardName` (card-name.ts): as listas e os testes de uma
 * palavra só. Só entra nas listas o que não separa uma peça da outra: cor,
 * material, embalagem, interface, descrição genérica. Uma conexão sozinha
 * ("Wireless"), "Vertical" e os sufixos de modelo ("MAX", "ULTRA", "X")
 * ficam no nome; "Mechanical" só sai do fim.
 */

/** Uma palavra do nome e a forma dela sem maiúsculas, acentos nem pontuação. */
export interface Word {
  text: string;
  fold: string;
}

export function toWord(text: string): Word {
  return { text, fold: foldWord(text) };
}

export function toWords(text: string): Word[] {
  return text
    .split(/\s+/u)
    .filter((part) => part.length > 0)
    .map(toWord);
}

export function hasDigit(word: Word | undefined): boolean {
  return word !== undefined && /\d/u.test(word.text);
}

/**
 * Largura aproximada do texto, em letras minúsculas: maiúscula e algarismo
 * são mais largos, espaço é mais estreito.
 */
export function visualLength(text: string): number {
  let total = 0;
  for (const char of text) {
    if (/\p{Lu}/u.test(char)) total += 1.25;
    else if (/\p{N}/u.test(char)) total += 1.1;
    else if (/\s/u.test(char)) total += 0.5;
    else total += 1;
  }
  return total;
}

// --- Listas -------------------------------------------------------------------

/** Nome da empresa depois da marca: "SilverStone Technology", "Co. Ltd.". */
export const COMPANY_WORDS: ReadonlySet<string> = new Set([
  "technology", "technologies", "co", "ltd", "inc", "international", "corp", "corporation",
]);

/**
 * Specs de interface, de processador e de pente de memória, que nunca
 * identificam a peça: "DLSS 3", "PCIe 4.0 x4", "M.2-2280", "2280", "80+",
 * "3.8 GHz", "8-Core", "AM4", "288 Pin". O "2280" só sozinho: "NE-2280" é o
 * modelo. "Dual Fan" e "Triple Fan" ficam (separam versões da mesma placa).
 */
export const SPEC_PHRASES: readonly RegExp[] = [
  /\bdlss\s*\d\b/giu,
  /\b(?:pci\s*express|pcie)(?:\s*gen)?\s*\d(?:\.\d)?(?:\s*x\d+)?/giu,
  /\bm\.2(?:-?\d{4})?\b/giu,
  /(?<![\w-])(?:2230|2242|2260|2280)(?![\w-])/gu,
  /\b80\s*\+/gu,
  /\b\d+(?:\.\d+)?\s*ghz\b/giu,
  /\b\d+-core\b/giu,
  /\b(?:am[45]|lga\s?\d{3,4})\b/giu,
  /\b288[- ]?pin\b/giu,
];

/** Começam acessório, versão ou plataforma: "with", "for", "bundle". */
const CLAUSE_WORDS: ReadonlySet<string> = new Set([
  "with", "for", "featuring", "feat", "incl", "including", "bundle",
]);

/** O nome da categoria, onde o nome para ("… Gaming Chair - Fabric"). */
const CATEGORY_NOUNS: Partial<Record<CategoryId, ReadonlySet<string>>> = {
  keyboard: new Set(["keyboard", "keyboards"]),
  mouse: new Set(["mouse", "mice"]),
  headset: new Set(["headset", "headphones", "headphone", "earbuds", "earphones"]),
  chair: new Set(["chair"]),
  monitor: new Set(["monitor"]),
  pc_case: new Set(["case", "chassis"]),
  storage: new Set(["ssd"]),
};

/** Medida logo depois do número: "chair 28 \"", "26 3/8", "Monitor 27\"", "7.1 Channel". */
const MEASURE_AFTER_NUMBER = /^(?:\d+\/\d+["\\″]?|["\\″]+|inch(?:es)?|in|cm|mm|channel)$/iu;

/** Fabricantes e linhas de switch: o que vem depois é o switch, não o teclado. */
const SWITCHES: ReadonlySet<string> = new Set([
  "cherry", "gateron", "kailh", "outemu", "ttc", "huano", "jwk", "leobog", "omnipoint", "romerg",
  "nx", "gl", "gx", "ktt",
]);

/** Materiais e acabamentos: dizem a variante, não a peça. "Steel" fica (Patriot Viper Steel). */
export const FINISH_WORDS: ReadonlySet<string> = new Set([
  "fabric", "leather", "leatherette", "pu", "velvet", "suede", "faux", "vegan", "matte", "glossy",
  "frosted", "tg", "tint", "tinted",
]);

/** Descrições que saem do fim do nome, além das cores e acabamentos. */
const COMMON_TAIL = [
  "gaming", "esports", "edition", "limited", "special", "version", "series", "certified",
];

/** Por categoria: o que sai do fim do nome. */
const TAIL_WORDS: Partial<Record<CategoryId, ReadonlySet<string>>> = {
  keyboard: new Set([
    ...COMMON_TAIL, "mechanical", "membrane", "optical", "hybrid", "backlit", "led", "low",
    "profile", "switch", "switches", "tactile", "linear", "clicky", "standard",
  ]),
  // "Vertical" fica: "Razer Pro Click V2" e "Pro Click V2 Vertical" são mouses diferentes.
  mouse: new Set([...COMMON_TAIL, "optical", "laser", "ergonomic", "ambidextrous", "pc"]),
  headset: new Set([
    ...COMMON_TAIL, "closed", "closedback", "open", "openback", "semiopen", "stereo", "surround",
    "usb", "multiplatform",
  ]),
  // "Mesh" e "Racing" ficam: muitas vezes são o modelo ("ThunderX3 CORE Mesh", ao lado do
  // CORE Racer). "Office" sai: na base é sempre "Office chair" ("IKEA FLINTAN Office chair 28").
  chair: new Set([...COMMON_TAIL, "office", "ergonomic", "recliner"]),
  monitor: new Set([...COMMON_TAIL, "curved", "flat", "ultrawide"]),
  pc_case: new Set([
    ...COMMON_TAIL, "glass", "tempered", "panel", "window", "light", "clear", "dark", "steel",
  ]),
  storage: new Set([...COMMON_TAIL, "nvme", "pcie", "m2", "sata", "internal", "heatsink"]),
  cpu: new Set([...COMMON_TAIL, "processor", "cpu", "desktop", "oem", "tray", "box", "boxed"]),
  // "TUF Gaming" e "ROG Strix Gaming" são a linha da peça: "Gaming" só sai do fim nas outras.
  gpu: new Set(["edition", "series", "card", "cards", "graphics", "video"]),
  ram: new Set(["edition", "series"]),
};

const DEFAULT_TAIL: ReadonlySet<string> = new Set(COMMON_TAIL);

/** Cores que a base escreve e `colors.ts` não lê como cor (lá elas não separam opções). */
const EXTRA_COLORS: ReadonlySet<string> = new Set([
  "copper", "graphite", "multicolor", "multicolour", "charcoal",
]);

/** Não terminam o nome. */
const DANGLING_WORDS: ReadonlySet<string> = new Set(["of", "the", "and", "by", "in", "on"]);

/** Descrições genéricas que saem de qualquer lugar do nome quando ele é longo demais. */
export const MIDDLE_WORDS: ReadonlySet<string> = new Set([
  "gaming", "esports", "overclocked", "series", "edition", "certified", "dram", "card", "cards",
  "nvme", "sata", "internal",
]);

/**
 * Recursos do teclado que saem do meio quando o nome é longo demais:
 * "Standard", "Hot-swappable", "QMK/VIA". "Mechanical" fica ("Logitech MX
 * Mechanical Mini").
 */
export const KEYBOARD_FEATURES: ReadonlySet<string> = new Set([
  "standard", "hotswap", "hotswappable", "qmk", "via",
]);

/** Tipos de conexão: juntos numa palavra ("Wired/Wireless/Bluetooth") só listam as conexões. */
const CONNECTIONS: ReadonlySet<string> = new Set(["wired", "wireless", "bluetooth"]);

/**
 * Specs que o card não precisa: polling ("8KHz"), velocidade e kit da
 * memória. A latência fica: quando ainda está no nome curto, é ela que
 * separa os grupos ("VENGEANCE RGB PRO DRAM C16" e "C18").
 */
export const SPEC_WORDS: Partial<Record<CategoryId, RegExp>> = {
  mouse: /^\d+k?hz$/u,
  keyboard: /^\d+k?hz$/u,
  ram: /^(?:\d+mhz.*|mt\/?s|\d+gx\d|\d+gb)$/u,
};

/**
 * Tamanho da peça, que separa modelos ("Pulsar ZywOo The Chosen Mouse Gen.2 -
 * Mini" e "- Medium"): volta ao nome mesmo depois do separador.
 */
const SIZE_WORDS: ReadonlySet<string> = new Set([
  "mini", "small", "medium", "large", "xs", "xl", "xxl",
]);

/**
 * Capacidade ou kit escritos no nome, já sem pontuação: "1TB", "32GB",
 * "16GX2", "32GB(16x2)", "64GB(32GBx2)", "2x16GB". Saem quando o card põe a
 * capacidade da peça no fim.
 */
const CAPACITY_FOLD = /^(?:\d+x)?\d+(?:gb?|tb)(?:\d*(?:gb?)?x\d+)?$/u;

// --- Testes de uma palavra ----------------------------------------------------

export function tailWords(category: CategoryId): ReadonlySet<string> {
  return TAIL_WORDS[category] ?? DEFAULT_TAIL;
}

export function isCategoryNoun(category: CategoryId, word: Word): boolean {
  return CATEGORY_NOUNS[category]?.has(word.fold) ?? false;
}

/** Todas as partes são cor: "Black/Grey", "Blue&White", "Black/Black". */
export function isColorWord(word: Word): boolean {
  const parts = word.text.split(/[/&]+/u).filter((part) => part !== "");
  return (
    parts.length > 0 &&
    parts.every((part) => colorWord(part) !== undefined || EXTRA_COLORS.has(foldWord(part)))
  );
}

/** A palavra, ou cada parte dela ("Wired/Wireless/Bluetooth", "Optical-Mechanical"), está em `set`. */
export function isListed(word: Word, set: ReadonlySet<string>): boolean {
  if (set.has(word.fold)) return true;
  const parts = word.text
    .split(/[/-]+/u)
    .map(foldWord)
    .filter((part) => part !== "");
  return parts.length > 1 && parts.every((part) => set.has(part));
}

/** Descrição genérica, cor ou acabamento: não é a série ("Gaming", "Black", "TG"). */
export function isDescription(category: CategoryId, word: Word): boolean {
  return (
    isListed(word, MIDDLE_WORDS) ||
    isListed(word, tailWords(category)) ||
    FINISH_WORDS.has(word.fold) ||
    isColorWord(word)
  );
}

/** Pontuação que não é parte do nome: "-", ":", "&". O "+" fica ("AULA V9 +"). */
export function isLoosePunctuation(word: Word): boolean {
  return word.fold === "" && !word.text.includes("+");
}

/** Não termina o nome: pontuação, "of", "the", "and" e o "x" minúsculo de parceria ("Massdrop x"). */
export function isDangling(word: Word): boolean {
  return isLoosePunctuation(word) || DANGLING_WORDS.has(word.fold) || word.text === "x";
}

/** Barra solta ("//", "/") entre partes do nome. */
export function isSlash(word: Word): boolean {
  return /^\/+$/u.test(word.text);
}

/** Só traço, travessão ou barra vertical. */
export function isSeparator(word: Word): boolean {
  return /^[-–—|]+$/u.test(word.text);
}

/** Duas conexões ou mais numa palavra: "Wired/Wireless/Bluetooth". Uma só fica ("Wireless"). */
export function isConnectionList(word: Word): boolean {
  const parts = word.text.split("/").map(foldWord);
  return parts.length > 1 && parts.every((part) => CONNECTIONS.has(part));
}

/** Partes só de letras, com três ou mais: "ROG", "STRIX", "GAMING". */
function wordParts(word: Word): number {
  return word.text.split("-").filter((part) => /^\p{L}{3,}$/u.test(part)).length;
}

/**
 * As partes de um código com palavras ("ROG-STRIX-850G-GUNDAM-EDITION");
 * null para "Spider-Man" e para códigos sem palavras ("GV-R67XT-12GD-B").
 */
export function codeParts(word: Word): Word[] | null {
  if ((word.text.match(/-/gu) ?? []).length < 2 || wordParts(word) < 2) return null;
  return word.text
    .split("-")
    .filter((part) => part !== "")
    .map(toWord);
}

/** Código de fábrica: palavra longa com letras e muitos números ("CC-9011098-WW", "VCG30508DFXPPB"). */
export function isCode(word: Word): boolean {
  const digits = (word.fold.match(/\d/gu) ?? []).length;
  const letters = (word.fold.match(/\p{L}/gu) ?? []).length;
  return word.fold.length >= 9 && digits >= 3 && letters >= 2 && wordParts(word) < 2;
}

/** "with Cherry MX Brown", "w/Heatsink", "w/o Controller", "for Mac", "+ Powerplay". */
export function isClauseStart(word: Word, next: Word | undefined): boolean {
  if (CLAUSE_WORDS.has(word.fold) || /^w\//iu.test(word.text)) return true;
  return word.text === "+" && next !== undefined;
}

/**
 * Número de modelo logo depois do nome da categoria: "Mouse 3", "Mouse
 * 4500", "Mouse Gen.2". Número de dois algarismos é medida em polegadas
 * ("Office chair 28"), como o que vem antes de fração ou unidade ("chair 26
 * 3/8", "7.1 Channel").
 */
export function isModelNumber(word: Word | undefined, next: Word | undefined): boolean {
  if (!word || !hasDigit(word)) return false;
  if (/\p{L}/u.test(word.text)) return true;
  if (!/^(?:\d|\d{3,})$/u.test(word.text)) return false;
  return !next || !MEASURE_AFTER_NUMBER.test(next.text);
}

export function isSizeWord(word: Word): boolean {
  return SIZE_WORDS.has(word.fold);
}

export function isCapacityWord(word: Word): boolean {
  return CAPACITY_FOLD.test(word.fold);
}

export function isSwitch(category: CategoryId, word: Word): boolean {
  return category === "keyboard" && SWITCHES.has(word.fold);
}

/**
 * Como a palavra conta para repetição: palavra curta pela grafia exata (o
 * "x" de parceria não é o "X" do modelo em "LAMZU x Fnatic MAYA X"), as
 * outras sem maiúsculas nem pontuação.
 */
export function repeatKey(word: Word): string {
  return word.text.length <= 2 ? word.text : word.fold;
}
