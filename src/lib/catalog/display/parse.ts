import type { CategoryId } from "../categories";
import {
  isLongCode, isModelCode, isShortSuffixCode, isSuffixCode, isVariantLetter, withoutColorSuffix,
  withoutPartNumbers,
} from "./codes";
import { colorWord, foldWord, isColorModifier } from "./colors";

/**
 * Lê o nome da peça da base e separa o que é série (fica no nome curto) do
 * que é variante (OC, cor) ou repetição de spec (memória, tamanho, Hz). Só
 * regras sobre o texto: o catálogo importado não guarda série nem variante.
 */
export interface ParsedName {
  /** Palavras da série, como escritas na base ("ROG", "Astral", "BTF"). */
  series: string[];
  /** Chip ou tipo que entra no nome curto ("RTX 5090", "DDR5"). */
  chip: string | undefined;
  oc: boolean;
  /** Palavras de cor do nome, na ordem. */
  colors: string[];
  /** Descrições tiradas do nome curto (ex.: "(Mesh)", "Wired Gaming Keyboard"). */
  extras: string[];
}

interface Token {
  text: string;
  fold: string;
}

type Kind = "series" | "drop" | "color" | "oc";

/** Classe da palavra e quantas palavras ela consome (número + unidade = 2). */
interface Step {
  kind: Kind;
  span: number;
}

type Classifier = (tokens: readonly Token[], index: number) => Step;

const one = (kind: Kind): Step => ({ kind, span: 1 });

function tokenize(text: string): Token[] {
  return text
    .split(/\s+/u)
    .filter((word) => word.length > 0)
    .map((word) => ({ text: word, fold: foldWord(word) }));
}

/** Só pontuação ("-", "/", "—"). O "+" sozinho faz parte do nome ("AULA V9 +"). */
function isPunctuation(token: Token): boolean {
  return token.fold === "" && !token.text.includes("+");
}

function isNumber(token: Token | undefined): boolean {
  return token !== undefined && /^\d+(?:[.,]\d+)?$/.test(token.text);
}

/** Número seguido da unidade ("32 GB", "165 Hz"): as duas palavras saem juntas. */
function numberWithUnit(tokens: readonly Token[], index: number, units: ReadonlySet<string>): boolean {
  const next = tokens[index + 1];
  return isNumber(tokens[index]) && next !== undefined && units.has(next.fold);
}

function colorStep(token: Token): Step | null {
  return colorWord(token.text) || isColorModifier(token.text) ? one("color") : null;
}

/** Texto entre parênteses sai do nome e vai para as descrições. */
function splitParentheses(name: string): { rest: string; inside: string[] } {
  const inside: string[] = [];
  const rest = name.replace(/\(([^()]*)\)/gu, (_, content: string) => {
    inside.push(content.trim());
    return " ";
  });
  return { rest, inside: inside.filter((text) => text.length > 0) };
}

/** Tira a marca do começo do nome: "Asus ROG..." com marca "ASUS", "PCCooler" com "PC Cooler". */
function stripBrand(tokens: readonly Token[], brand: string): Token[] {
  const brandWords = tokenize(brand).map((token) => token.fold);
  const brandFold = brandWords.join("");
  if (brandFold === "") return [...tokens];
  let joined = "";
  for (let count = 1; count <= Math.min(tokens.length, brandWords.length + 1); count += 1) {
    joined += tokens[count - 1]?.fold ?? "";
    if (joined === brandFold) return tokens.slice(count);
    if (!brandFold.startsWith(joined)) break;
  }
  // "Fractal Refine" com marca "Fractal Design": só a primeira palavra bate.
  if (brandWords.length > 1 && tokens[0]?.fold === brandWords[0]) return tokens.slice(1);
  return [...tokens];
}

/** Palavras do nome da base como escritas, sem a marca do começo. */
export function nameWords(product: { nome: string; marca: string }): string[] {
  return stripBrand(tokenize(product.nome), product.marca).map((token) => token.text);
}

// --- Placa de vídeo -------------------------------------------------------

const GPU_VENDORS = new Set(["nvidia", "amd", "intel", "geforce", "radeon"]);
const GPU_NOISE = new Set(["edition", "graphics", "card", "video", "gpu"]);
const MEMORY_UNITS = new Set(["gb", "g"]);

/** "GeForce RTX 3080 10 GB" vira "RTX 3080"; "Radeon RX 7900 XTX" vira "RX 7900 XTX". */
function gpuChipName(chipset: string): string {
  return chipset
    .replace(/^(?:nvidia|amd|intel)\s+/iu, "")
    .replace(/^(?:geforce|radeon)\s+/iu, "")
    .replace(/\s+\d+\s*GB$/iu, "")
    .trim();
}

/** Palavras do chip, também coladas ("RTX4070", "4070Ti"), para tirar do nome. */
function chipWords(chipset: string): Set<string> {
  const words = tokenize(chipset.replace(/\s+\d+\s*GB$/iu, "")).map((token) => token.fold);
  const all = new Set(words);
  for (let start = 0; start < words.length; start += 1) {
    let joined = words[start] ?? "";
    for (let end = start + 1; end < words.length; end += 1) {
      joined += words[end] ?? "";
      all.add(joined);
    }
  }
  return all;
}

function gpuClassifier(chipset: string): Classifier {
  const chip = chipWords(chipset);
  return (tokens, index) => {
    const token = tokens[index] as Token;
    const { fold } = token;
    if (isPunctuation(token) || chip.has(fold) || GPU_VENDORS.has(fold) || GPU_NOISE.has(fold)) {
      return one("drop");
    }
    if (/^\d+gb?$/.test(fold) || /^g?ddr\d+x?$/.test(fold) || /^hbm\d*e?$/.test(fold)) {
      return one("drop");
    }
    if (numberWithUnit(tokens, index, MEMORY_UNITS)) return { kind: "drop", span: 2 };
    if (fold === "oc" || fold === "1click") return one("oc");
    return colorStep(token) ?? one("series");
  };
}

// --- Memória RAM ----------------------------------------------------------

const RAM_NOISE = new Set(["memory", "desktop", "kit", "ram", "dimm", "udimm", "sdram", "module", "modules"]);
const RAM_UNITS = new Set(["gb", "mhz", "mts"]);

const ramClassifier: Classifier = (tokens, index) => {
  const token = tokens[index] as Token;
  const { fold } = token;
  if (isPunctuation(token) || RAM_NOISE.has(fold)) return one("drop");
  if (/^ddr\d/.test(fold) || /^cl\d+$/.test(fold) || /^\d+(?:gb|mhz|mts)$/.test(fold)) {
    return one("drop");
  }
  if (/^\d+x\d+(?:gb)?$/.test(fold)) return one("drop");
  // "DDR5 6000": a velocidade logo depois do tipo, sem unidade.
  if (isNumber(token) && /^ddr\d$/.test(tokens[index - 1]?.fold ?? "")) return one("drop");
  if (numberWithUnit(tokens, index, RAM_UNITS)) return { kind: "drop", span: 2 };
  // "2 x 8 GB" e "CL 30": o número com o "x" ou o "CL" com o número.
  if (isNumber(token) && tokens[index + 1]?.fold === "x") return { kind: "drop", span: 2 };
  if (fold === "cl" && isNumber(tokens[index + 1])) return { kind: "drop", span: 2 };
  return colorStep(token) ?? one("series");
};

// --- Monitor --------------------------------------------------------------

/**
 * O que a linha de características já diz (tamanho, resolução, taxa, painel,
 * curvatura) e descrição genérica ("Monitor", "Gaming"). OLED, QD-OLED e
 * WOLED antes do código são linha de produto ("Odyssey OLED G5" não é a
 * "Odyssey G5") e ficam; depois do código, saem (`cleanMonitorWords`).
 */
const MONITOR_NOISE = new Set([
  "monitor", "curved", "flat", "display", "led", "lcd", "ips", "va", "tn", "miniled", "fhd",
  "qhd", "uhd", "wqhd", "uwqhd", "dqhd", "wfhd", "uwfhd", "wuxga", "wqxga", "hd", "fullhd", "2k",
  "4k", "5k", "8k", "freesync", "gsync", "adaptivesync", "compatible", "hdr", "hdr10", "hdr400",
  "hdr600", "hdr1000", "gaming", "ultrawide",
]);
/** Duas palavras que repetem a linha: "Mini LED", "Nano IPS", "Full HD", "Dual QHD", "Adaptive Sync". */
const MONITOR_NOISE_PAIRS: Readonly<Record<string, ReadonlySet<string>>> = {
  mini: new Set(["led"]),
  nano: new Set(["ips"]),
  full: new Set(["hd"]),
  ultra: new Set(["hd", "wide", "fhd", "qhd", "wqhd", "uwqhd"]),
  quad: new Set(["hd"]),
  dual: new Set(["fhd", "qhd", "uhd"]),
  adaptive: new Set(["sync"]),
};
const MONITOR_UNITS = new Set(["hz", "inch", "in", "ms"]);
const SCREEN_SIZE = /^\d+(?:[.,]\d+)?(?:"|”|''|-?inch(?:es)?|-?in)$/iu;
/** Painéis que a linha de características já diz, quando vêm depois do código ("AW2725DF QD-OLED"). */
const MONITOR_PANELS = new Set([
  "oled", "qdoled", "woled", "amoled", "ips", "va", "tn", "ahva", "pls", "qdva", "qdips",
]);

const monitorClassifier: Classifier = (tokens, index) => {
  const token = tokens[index] as Token;
  const { fold } = token;
  if (isPunctuation(token) || MONITOR_NOISE.has(fold) || SCREEN_SIZE.test(token.text)) {
    return one("drop");
  }
  if (MONITOR_NOISE_PAIRS[fold]?.has(tokens[index + 1]?.fold ?? "")) return { kind: "drop", span: 2 };
  if (/^\d{3,4}p$/.test(fold) || /^\d{3,4}x\d{3,4}$/.test(fold) || /^\d+(?:hz|ms)$/.test(fold)) {
    return one("drop");
  }
  // O raio da curvatura ("1500R", "1000R") é da linha de características ("curvo").
  if (/^\d{3,4}r$/.test(fold) || /^\d+(?:[.,]\d+)?ms$/iu.test(token.text)) return one("drop");
  if (numberWithUnit(tokens, index, MONITOR_UNITS)) return { kind: "drop", span: 2 };
  if (isNumber(token) && tokens[index + 1]?.fold === "x" && isNumber(tokens[index + 2])) {
    return { kind: "drop", span: 3 };
  }
  return colorStep(token) ?? one("series");
};

/**
 * Do que sobrou do nome do monitor, tira os códigos de fábrica e deixa o
 * modelo central: sem o sufixo de recursos da Acer ("ED270R Sbiipx" vira
 * "ED270R"), sem cor ou região colada ("27GN950-B" vira "27GN950"), sem
 * palavra repetida, sem o painel no fim, sem a letra de variante ("ED270R
 * S3") e sem o part number quando há outro identificador. A letra e o
 * sufixo continuam no nome oficial e separam as opções do grupo quando as
 * características empatam (`groups.ts`). Se só sobra o painel, a série fica
 * vazia e o nome é o da categoria (`describe.ts`).
 */
function cleanMonitorWords(words: readonly string[], specs: SpecsLike, nome: string): string[] {
  const withoutSuffixes = words.filter(
    (word, index) => !isSuffixCode(word) && !isShortSuffixCode(word, words[index - 1]),
  );
  const codes = withoutRepeatedWords(withoutSuffixes.map(withoutColorSuffix));
  const kept = withoutTrailingPanels(withoutTrailingSize(codes, specs.tamanho_pol, nome));
  const withoutVariants = kept.filter((word, index) => !isVariantLetter(word, kept[index - 1]));
  return withoutPartNumbers(withoutVariants);
}

/**
 * O tamanho sem as aspas no fim do nome, logo depois do código ("VG27VQM 27",
 * "X28 27" de 26,5"). Se o nome também traz o tamanho com as aspas ("HP OMEN
 * X 27 27\""), o número solto é do modelo e fica (as aspas já saíram).
 */
function withoutTrailingSize(words: readonly string[], size: unknown, nome: string): string[] {
  const last = words.at(-1);
  if (typeof size !== "number" || last === undefined || !/^\d{2}$/.test(last)) return [...words];
  if (Number(last) !== Math.round(size) || !isModelCode(words.at(-2) ?? "")) return [...words];
  const withInches = new RegExp(`(?:^|\\s)${last}(?:[.,]\\d+)?(?:"|”|''|-?inch)`, "iu");
  return withInches.test(nome) ? [...words] : words.slice(0, -1);
}

function isPanelWord(word: string): boolean {
  return MONITOR_PANELS.has(foldWord(word));
}

/** "QD-OLED QD-OLED": a mesma palavra duas vezes fica uma. */
function withoutRepeatedWords(words: readonly string[]): string[] {
  const seen = new Set<string>();
  return words.filter((word) => {
    const key = foldWord(word);
    if (key !== "" && seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * O painel depois do último código sai ("27GR95QE OLED"); sem código, sai o
 * painel do fim ("XENEON FLEX OLED"). Antes do código ele é linha de produto
 * e fica ("Odyssey OLED G5"). Só painel não é nome: vira série vazia.
 */
function withoutTrailingPanels(words: readonly string[]): string[] {
  const lastCode = words.map((word) => isModelCode(word) || isLongCode(word)).lastIndexOf(true);
  if (lastCode >= 0) return words.filter((word, index) => index < lastCode || !isPanelWord(word));
  if (words.every(isPanelWord)) return [];
  const kept = [...words];
  while (kept.length > 1 && isPanelWord(kept.at(-1) ?? "")) kept.pop();
  return kept;
}

// --- Gabinete -------------------------------------------------------------

const CASE_FORMATS = new Set([
  "atx", "eatx", "matx", "microatx", "miniatx", "miniitx", "itx", "xlatx", "hptx", "ssiceb",
  "ssieeb", "minitower", "midtower", "fulltower",
]);
const CASE_SIZE_WORDS = new Set(["micro", "mini", "mid", "full", "super", "ultra"]);
const CASE_SIZE_NEXT = new Set(["atx", "itx", "tower"]);
const CASE_NOISE = new Set(["case", "cases", "chassis", "tempered", "glass", "side", "panel", "computer"]);
/** O que vem junto do "USB" nas portas: "USB 3.2 Gen 2 Type-C". */
const USB_DETAIL = /^(?:\d+(?:\.\d+)?|gen\d*|type[-‑]?[ac]?|[ac])$/iu;

/** Onde começa a descrição do gabinete: o formato ("ATX Mid Tower") ou a fonte inclusa ("w/300 W"). */
function isCaseDescriptionStart(tokens: readonly Token[], index: number): boolean {
  const token = tokens[index];
  const fold = token?.fold ?? "";
  const next = tokens[index + 1]?.fold ?? "";
  if (token !== undefined && /^w\//iu.test(token.text)) return true;
  return CASE_FORMATS.has(fold) || (CASE_SIZE_WORDS.has(fold) && CASE_SIZE_NEXT.has(next));
}

/** "USB" e o que vem com ele ("3.2", "Gen 2", "Type-C"), ou "Type-C" sozinho. */
function usbSpan(tokens: readonly Token[], index: number): number {
  const token = tokens[index] as Token;
  if (/^type[-‑]?c$/iu.test(token.text)) return 1;
  if (!token.fold.startsWith("usb")) return 0;
  let end = index + 1;
  while (end < tokens.length && USB_DETAIL.test(tokens[end]?.text ?? "")) end += 1;
  return end - index;
}

const caseClassifier: Classifier = (tokens, index) => {
  const token = tokens[index] as Token;
  if (isPunctuation(token) || CASE_NOISE.has(token.fold)) return one("drop");
  // "PC Case": o "PC" só descreve. "PC-O11" e "LanCool PC-K57" ficam (o código tem algarismo).
  if (token.fold === "pc" && CASE_NOISE.has(tokens[index + 1]?.fold ?? "")) return one("drop");
  const usb = usbSpan(tokens, index);
  if (usb > 0) return { kind: "drop", span: usb };
  return colorStep(token) ?? one("series");
};

// --- Demais categorias ----------------------------------------------------

/** Palavras descritivas que saem do fim do nome, por categoria. */
const TAIL_WORDS: Partial<Record<CategoryId, ReadonlySet<string>>> = {
  cpu: new Set(["processor", "cpu", "desktop", "boxed", "tray"]),
  psu: new Set([
    "full", "fully", "modular", "semimodular", "nonmodular", "power", "supply", "atx", "sfx", "sfxl",
    "psu", "certified", "80", "80plus", "plus",
  ]),
  storage: new Set([
    "ssd", "nvme", "m2", "m22280", "pcie", "sata", "internal", "solid", "state", "drive", "hdd",
    "hard",
  ]),
  keyboard: new Set([
    "keyboard", "gaming", "wired", "wireless", "bluetooth", "mechanical", "membrane", "standard",
    "optical", "hybrid",
  ]),
  mouse: new Set([
    "mouse", "gaming", "wired", "wireless", "bluetooth", "optical", "laser", "ergonomic",
    "ambidextrous",
  ]),
  headset: new Set([
    "headset", "headphones", "headphone", "gaming", "closed", "closedback", "open", "openback",
    "semiopen", "channel", "71", "71channel", "51", "51channel", "stereo", "surround", "wired",
    "wireless", "bluetooth", "earbuds", "overear", "onear", "inear", "virtual", "usb",
  ]),
  chair: new Set(["chair", "gaming", "office", "ergonomic", "fabric", "leather", "pu"]),
};

/** Onde o nome deixa de ser série: na potência da fonte, na capacidade do SSD. */
const CUT_UNITS: Partial<Record<CategoryId, { glued: RegExp; units: ReadonlySet<string> }>> = {
  psu: { glued: /^\d+w$/, units: new Set(["w", "watt", "watts"]) },
  storage: { glued: /^\d+(?:[.,]\d+)?(?:gb|tb)$/, units: new Set(["gb", "tb"]) },
};

/** Cor de switch ("MX Blue", "Outemu Red") não é a cor do teclado. */
const SWITCH_WORDS = new Set([
  "mx", "gateron", "kailh", "outemu", "box", "cherry", "razer", "speed", "silent", "akko", "ttc",
  "huano", "jwk", "hyperx", "optical",
]);

function cutIndex(category: CategoryId, tokens: readonly Token[]): number {
  const cut = CUT_UNITS[category];
  if (!cut) return tokens.length;
  const index = tokens.findIndex(
    (token, position) => cut.glued.test(token.fold) || numberWithUnit(tokens, position, cut.units),
  );
  return index > 0 ? index : tokens.length;
}

/** Cores depois do corte da fonte, sem confundir "80+ Gold" com a cor. */
function tailColors(tokens: readonly Token[]): string[] {
  return tokens
    .filter((token, index) => {
      const previous = tokens[index - 1]?.fold ?? "";
      return colorWord(token.text) !== undefined && !["80", "80plus", "plus"].includes(previous);
    })
    .map((token) => token.text);
}

function parseGeneric(category: CategoryId, tokens: readonly Token[]): Omit<ParsedName, "chip"> {
  const cut = cutIndex(category, tokens);
  const series = tokens.slice(0, cut);
  const colors = category === "psu" ? tailColors(tokens.slice(cut)) : [];
  const extras: string[] = [];
  const tail = TAIL_WORDS[category] ?? new Set<string>();
  for (let last = series.at(-1); last !== undefined; last = series.at(-1)) {
    const guarded = SWITCH_WORDS.has(series.at(-2)?.fold ?? "");
    if (isPunctuation(last) || tail.has(last.fold)) extras.unshift(last.text);
    else if (colorWord(last.text) && !guarded) colors.unshift(last.text);
    else if (isColorModifier(last.text) && colors.length > 0) colors.unshift(last.text);
    else break;
    series.pop();
  }
  return { series: series.map((token) => token.text), oc: false, colors, extras: cleanExtras(extras) };
}

function cleanExtras(words: readonly string[]): string[] {
  const text = words.filter((word) => foldWord(word) !== "").join(" ");
  return text.length > 0 ? [text] : [];
}

/** Aplica o classificador a cada palavra. */
function classifyAll(tokens: readonly Token[], classify: Classifier) {
  const result = { series: [] as string[], colors: [] as string[], oc: false };
  for (let index = 0; index < tokens.length; ) {
    const step = classify(tokens, index);
    const token = tokens[index] as Token;
    if (step.kind === "series") result.series.push(token.text);
    if (step.kind === "color") result.colors.push(token.text);
    if (step.kind === "oc") result.oc = true;
    index += Math.max(1, step.span);
  }
  return result;
}

function classifierFor(category: CategoryId, specs: SpecsLike): Classifier | null {
  switch (category) {
    case "gpu":
      return gpuClassifier(textSpec(specs.chipset) ?? "");
    case "ram":
      return ramClassifier;
    case "monitor":
      return monitorClassifier;
    case "pc_case":
      return caseClassifier;
    default:
      return null;
  }
}

function chipFor(category: CategoryId, specs: SpecsLike): string | undefined {
  if (category === "gpu") {
    const chipset = textSpec(specs.chipset);
    return chipset ? gpuChipName(chipset) || undefined : undefined;
  }
  return category === "ram" ? textSpec(specs.tipo) : undefined;
}

type SpecsLike = Readonly<Record<string, unknown>>;

function textSpec(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** Texto entre parênteses: cor e OC contam; o resto vira descrição. */
function parseInside(inside: readonly string[], classify: Classifier | null) {
  const result = { colors: [] as string[], oc: false, extras: [] as string[] };
  for (const text of inside) {
    const tokens = tokenize(text);
    const parsed = classify ? classifyAll(tokens, classify) : null;
    const colors = parsed?.colors ?? tokens.filter((token) => colorWord(token.text)).map((t) => t.text);
    result.colors.push(...colors);
    result.oc ||= parsed?.oc ?? false;
    const rest = parsed ? parsed.series : tokens.filter((token) => !colorWord(token.text)).map((t) => t.text);
    result.extras.push(...cleanExtras(rest));
  }
  return result;
}

/** Categorias em que o part number sai quando o nome tem outro identificador. */
const PART_NUMBER_CATEGORIES: ReadonlySet<CategoryId> = new Set(["pc_case", "ram", "storage", "psu"]);

/** Os códigos de fábrica que saem da série, depois das regras da categoria. */
function cleanCodes(
  category: CategoryId,
  words: readonly string[],
  product: { nome: string; specs: SpecsLike },
): string[] {
  if (category === "monitor") return cleanMonitorWords(words, product.specs, product.nome);
  return PART_NUMBER_CATEGORIES.has(category) ? withoutPartNumbers(words) : [...words];
}

/**
 * Separa o nome em série, chip e variante. Monitores perdem o que vem depois
 * da vírgula ("…, FreeSync Premium") e os códigos de fábrica; gabinetes, o
 * que vem a partir do formato ("ATX Mid Tower…") ou da fonte inclusa
 * ("w/300 W…"), exceto as cores. Gabinete, memória, armazenamento e fonte
 * perdem o part number quando têm outro identificador.
 */
export function parseProductName(product: {
  categoria: CategoryId;
  nome: string;
  marca: string;
  specs: SpecsLike;
}): ParsedName {
  const { categoria, specs } = product;
  const base = categoria === "monitor" ? product.nome.split(",")[0] ?? "" : product.nome;
  const { rest, inside } = splitParentheses(base);
  const tokens = stripBrand(tokenize(rest), product.marca);
  const classify = classifierFor(categoria, specs);
  const chip = chipFor(categoria, specs);
  const fromInside = parseInside(inside, classify);

  let parsed: Omit<ParsedName, "chip">;
  if (classify === null) {
    parsed = parseGeneric(categoria, tokens);
  } else if (categoria === "pc_case") {
    const index = tokens.findIndex((_, position) => position > 0 && isCaseDescriptionStart(tokens, position));
    const cut = index > 0 ? index : tokens.length;
    const head = classifyAll(tokens.slice(0, cut), classify);
    const tailColorWords = tokens.slice(cut).filter((token) => colorWord(token.text));
    parsed = {
      series: head.series,
      oc: false,
      colors: [...head.colors, ...tailColorWords.map((token) => token.text)],
      extras: [],
    };
  } else {
    parsed = { ...classifyAll(tokens, classify), extras: [] };
  }

  return {
    series: cleanCodes(categoria, parsed.series, product),
    chip,
    oc: parsed.oc || fromInside.oc,
    colors: [...parsed.colors, ...fromInside.colors],
    extras: [...parsed.extras, ...fromInside.extras],
  };
}
