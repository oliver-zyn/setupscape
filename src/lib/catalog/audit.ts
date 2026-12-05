/**
 * Auditoria do catálogo (T93): funções puras que medem o que a
 * buildcores-open-db traz de fato para monitores e gabinetes (campos,
 * valores, pistas no nome) e acham os nomes confusos. Quem lê os arquivos e
 * escreve docs/CATALOGO_AUDITORIA.md é scripts/catalog-audit.ts.
 *
 * Os registros da base são dados de terceiros: aqui só são lidos como
 * valores (texto, número, lista), nunca interpretados.
 */

// --- Registros e campos ---------------------------------------------------------

export type RawRecord = Readonly<Record<string, unknown>>;

export function isRecord(value: unknown): value is RawRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Valor no caminho "a.b.c" do registro, ou `undefined`. */
export function valueAt(record: RawRecord, path: string): unknown {
  let current: unknown = record;
  for (const key of path.split(".")) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

/** Texto sem espaços nas pontas; texto vazio ou outro tipo dá `undefined`. */
export function textAt(record: RawRecord, path: string): string | undefined {
  const value = valueAt(record, path);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function numberAt(record: RawRecord, path: string): number | undefined {
  const value = valueAt(record, path);
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Os textos não vazios de uma lista; outro tipo dá lista vazia. */
export function textListAt(record: RawRecord, path: string): string[] {
  const value = valueAt(record, path);
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

/** Com valor: nem nulo, nem texto em branco, nem lista ou objeto vazios. Zero e `false` contam. */
export function isFilled(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.some(isFilled);
  if (isRecord(value)) return Object.keys(value).length > 0;
  return true;
}

/**
 * Campos que entram só como chave, sem descer: códigos de barras, anúncios de
 * lojas e link do fabricante. O catálogo não usa nenhum deles.
 */
export const OPAQUE_FIELDS: ReadonlySet<string> = new Set([
  "identifiers",
  "general_product_information",
]);

export interface FieldStat {
  /** Caminho com ponto: "metadata.series", "dimensions_mm.depth". */
  campo: string;
  /** Registros em que a chave aparece, com ou sem valor. */
  presentes: number;
  comValor: number;
  /** Registros com o número 0, que em alguns campos quer dizer "desconhecido". */
  zeros: number;
  tipos: string[];
}

interface FieldTally {
  presentes: number;
  comValor: number;
  zeros: number;
  tipos: Set<string>;
}

function typeName(value: unknown): string {
  if (value === null) return "nulo";
  if (Array.isArray(value)) return "lista";
  if (isRecord(value)) return "objeto";
  if (typeof value === "number") return "número";
  if (typeof value === "boolean") return "sim/não";
  if (typeof value === "string") return "texto";
  return typeof value;
}

function tallyFields(record: RawRecord, prefix: string, tallies: Map<string, FieldTally>): void {
  for (const [key, value] of Object.entries(record)) {
    const campo = `${prefix}${key}`;
    let tally = tallies.get(campo);
    if (!tally) {
      tally = { presentes: 0, comValor: 0, zeros: 0, tipos: new Set() };
      tallies.set(campo, tally);
    }
    tally.presentes += 1;
    if (isFilled(value)) tally.comValor += 1;
    if (value === 0) tally.zeros += 1;
    tally.tipos.add(typeName(value));
    if (isRecord(value) && !OPAQUE_FIELDS.has(campo)) tallyFields(value, `${campo}.`, tallies);
  }
}

/** Todas as chaves dos registros (descendo nos objetos), em ordem alfabética. */
export function surveyFields(records: Iterable<RawRecord>): FieldStat[] {
  const tallies = new Map<string, FieldTally>();
  for (const record of records) tallyFields(record, "", tallies);
  return [...tallies]
    .map(([campo, tally]) => ({
      campo,
      presentes: tally.presentes,
      comValor: tally.comValor,
      zeros: tally.zeros,
      tipos: [...tally.tipos].sort(compareText),
    }))
    .sort((a, b) => compareText(a.campo, b.campo));
}

// --- Contagens ------------------------------------------------------------------

/** Ordem pelo código de cada caractere: não depende do idioma da máquina. */
export function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

export function countValues(values: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/** Os valores mais comuns primeiro; empate em ordem alfabética. */
export function topCounts(
  counts: ReadonlyMap<string, number>,
  limit = Number.POSITIVE_INFINITY,
): Array<[string, number]> {
  return [...counts]
    .sort((a, b) => b[1] - a[1] || compareText(a[0], b[0]))
    .slice(0, limit);
}

/** Quantil pelo posto mais próximo, numa lista já ordenada; lista vazia dá `undefined`. */
export function quantile(sorted: readonly number[], q: number): number | undefined {
  if (sorted.length === 0) return undefined;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[index];
}

// --- Monitores: proporção e tamanho ---------------------------------------------

export const ASPECT_CLASSES = ["16:9", "16:10", "21:9", "32:9", "outra"] as const;
export type AspectClass = (typeof ASPECT_CLASSES)[number];

/**
 * Faixas da razão largura/altura. O 21:9 vai de 2,3 a 2,5 e inclui
 * 2560x1080 (2,37), 3440x1440 (2,39) e 3840x1600 (2,4, o "24:10"); o 16:10
 * (1,6) fica longe do 16:9 (1,78).
 */
const ASPECT_BANDS: ReadonlyArray<{ classe: AspectClass; min: number; max: number }> = [
  { classe: "16:10", min: 1.55, max: 1.65 },
  { classe: "16:9", min: 1.74, max: 1.82 },
  { classe: "21:9", min: 2.3, max: 2.5 },
  { classe: "32:9", min: 3.4, max: 3.7 },
];

export function aspectClassOfRatio(ratio: number): AspectClass {
  return ASPECT_BANDS.find((band) => ratio >= band.min && ratio <= band.max)?.classe ?? "outra";
}

/** Proporção pela resolução; tela em pé conta como deitada. */
export function aspectClass(width: number, height: number): AspectClass {
  return aspectClassOfRatio(Math.max(width, height) / Math.min(width, height));
}

/** "16:9", "64:27" ou "12:5" viram a razão; texto sem os dois números dá `undefined`. */
export function parseDeclaredRatio(text: string): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/i.exec(text);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width <= 0 || height <= 0) return undefined;
  return Math.max(width, height) / Math.min(width, height);
}

/** Faixas de polegada, do menor ao maior; `ate` é exclusivo. */
export const SIZE_BANDS: ReadonlyArray<{ rotulo: string; ate: number }> = [
  { rotulo: 'até 23,9"', ate: 24 },
  { rotulo: '24 a 25,9"', ate: 26 },
  { rotulo: '26 a 29,9"', ate: 30 },
  { rotulo: '30 a 33,9"', ate: 34 },
  { rotulo: '34 a 36,9"', ate: 37 },
  { rotulo: '37 a 41,9"', ate: 42 },
  { rotulo: '42 a 46,9"', ate: 47 },
  { rotulo: '47" ou mais', ate: Number.POSITIVE_INFINITY },
];

export function sizeBand(inches: number): string {
  const band = SIZE_BANDS.find(({ ate }) => inches < ate) ?? SIZE_BANDS[SIZE_BANDS.length - 1];
  return band?.rotulo ?? "";
}

// --- Monitores: curvatura -------------------------------------------------------

export const CURVED_HINTS = ["nome", "raio", "codigo_cur", "serie_raio"] as const;
export type CurvedHint = (typeof CURVED_HINTS)[number];

/** "Curved", "Curve", "Curvo", "Curvature". */
const CURVE_WORD = /\bcurv(?:e|ed|o|a|ature)\b/i;

/** Raio em milímetros solto no nome ("1500R"), sem letra, ponto ou hífen colados antes. */
const RADIUS_TOKEN = /(?<![\w.-])(\d{3,4})R(?![\w-])/gi;

/** Raio colado a um código ("U275W-4000R", "EX3415R"): parece raio, mas é o modelo. */
const GLUED_RADIUS = /[A-Za-z-](\d{3,4})R$/i;

/** Raios que existem em monitor: de 700R a 4000R. */
const RADIUS_RANGE = { min: 700, max: 4000 } as const;

/** Código de modelo com "CUR" (Acer 34HC5CUR, CB382CUR): maiúsculas e algum algarismo. */
const CUR_CODE = /^(?=[A-Z0-9-]*\d)[A-Z0-9-]*CUR[A-Z0-9-]*$/;

export const ULTRAWIDE_WORD =
  /\bultra[\s-]?wide\b|\buw(?:q|f)hd\b|\bwfhd\b|\bdqhd\b|\bdual\s+(?:q|f)hd\b|\b(?:21|32):9\b/i;

export const FLAT_WORD = /\bflat\b/i;

function isRadius(value: number): boolean {
  return value >= RADIUS_RANGE.min && value <= RADIUS_RANGE.max;
}

/** O nome dividido em palavras, sem a pontuação das pontas: "(Black)," vira "Black". */
export function nameTokens(name: string): string[] {
  return name
    .split(/\s+/u)
    .map((token) => token.replace(/^[("'[{,;:—–-]+|[)"'\]},;:.!?—–-]+$/gu, ""))
    .filter((token) => token !== "");
}

function hasRadiusToken(text: string): boolean {
  return [...text.matchAll(RADIUS_TOKEN)].some((match) => isRadius(Number(match[1])));
}

/** Pistas de tela curva no nome e na série (`metadata.series`), sem repetição. */
export function curvedHints(name: string, series?: string): CurvedHint[] {
  const hints: CurvedHint[] = [];
  if (CURVE_WORD.test(name)) hints.push("nome");
  if (hasRadiusToken(name)) hints.push("raio");
  if (nameTokens(name).some((token) => CUR_CODE.test(token))) hints.push("codigo_cur");
  const seriesRadius = /^(\d{3,4})R$/i.exec(series?.trim() ?? "");
  if (seriesRadius && isRadius(Number(seriesRadius[1]))) hints.push("serie_raio");
  return hints;
}

/** Palavras com "cur" que não contam como pista ("Secure", "Mercury"). */
export function curLookalikes(name: string): string[] {
  return nameTokens(name).filter(
    (token) => /cur/i.test(token) && !CURVE_WORD.test(token) && !CUR_CODE.test(token),
  );
}

/** Códigos que terminam como um raio, mas colados ao modelo ("U275W-4000R", "EX3415R"). */
export function radiusLookalikes(name: string): string[] {
  return nameTokens(name).filter((token) => {
    const match = GLUED_RADIUS.exec(token);
    return match !== null && isRadius(Number(match[1]));
  });
}

// --- Gabinetes ------------------------------------------------------------------

export interface NameHint {
  id: string;
  rotulo: string;
  grupo: string;
  padrao: RegExp;
}

function hint(id: string, rotulo: string, grupo: string, padrao: RegExp): NameHint {
  return { id, rotulo, grupo, padrao };
}

/** Pistas de tipo de gabinete no nome, por grupo. Nenhum padrão usa a flag `g`. */
export const CASE_NAME_HINTS: readonly NameHint[] = [
  hint("mesh", "Mesh", "malha", /\bmesh\b/i),
  hint("airflow", "Airflow / Air Flow", "malha", /\bair\s?flow\b/i),
  hint("flow", "Flow (sem Air antes)", "malha", /(?<!\bair\s?)\bflow\b/i),
  hint("air", "Air (sozinho)", "malha", /\bair\b(?!\s?flow)/i),
  hint("panoramic", "Panoramic", "panorâmico", /\bpanoramic\b/i),
  hint("aquarium", "Aquarium", "panorâmico", /\baquarium\b/i),
  hint("dual_chamber", "Dual Chamber", "panorâmico", /\bdual[\s-]chamber\b/i),
  hint("fishtank", "Fishtank / Fish Tank", "panorâmico", /\bfish\s?tank\b/i),
  hint("n360", "360 sozinho", "panorâmico", /(?<![\w.])360(?![\w.])/),
  hint("mini_itx", "Mini-ITX / Mini ITX", "compacto", /\bmini[\s-]?itx\b/i),
  hint("itx", "ITX (qualquer)", "compacto", /\bitx\b/i),
  hint("sff", "SFF", "compacto", /\bsff\b/i),
  hint("small_form_factor", "Small Form Factor", "compacto", /\bsmall\s+form\s+factor\b/i),
  hint("wood", "Wood / Wooden", "madeira", /\bwood(?:en)?\b/i),
  hint("walnut", "Walnut", "madeira", /\bwalnut\b/i),
  hint("rgb", "RGB / ARGB / D-RGB", "iluminação", /\b(?:a|d-?)?rgb\b/i),
];

/**
 * Linhas de produto vendidas como panorâmicas (vidro na frente e na lateral,
 * sem coluna no canto), candidatas para a tabela fechada da T96. O
 * "O11 Air" fica de fora: é frente de malha.
 */
export const PANORAMIC_LINES: readonly NameHint[] = [
  hint("o11", "Lian Li O11 Dynamic / O11D / O11 Vision", "panorâmico", /\bO11\s?(?:Dynamic|Vision|DEX\b|D\b|D-)/i),
  hint("hyte_y", "HYTE Y40 / Y60 / Y70", "panorâmico", /\bhyte\b.*\bY[467]0\b/i),
  hint("nzxt_h9", "NZXT H9", "panorâmico", /\bnzxt\b.*\bH9\b/i),
  hint("nzxt_h6", "NZXT H6 Flow", "panorâmico", /\bnzxt\b.*\bH6\s+flow\b/i),
  hint("corsair_x500", "Corsair 2500X / 6500X", "panorâmico", /\b[26]500X\b/i),
  hint("phanteks_nv", "Phanteks NV5 / NV7 / NV9", "panorâmico", /\bNV[579]\b/i),
  hint("montech_king", "Montech King 95", "panorâmico", /\bking\s+95\b/i),
  hint("tt_view380", "Thermaltake View 380", "panorâmico", /\bview\s+380\b/i),
];

/** Ids das pistas encontradas no nome, na ordem da lista. */
export function matchingHints(name: string, hints: readonly NameHint[]): string[] {
  return hints.filter((item) => item.padrao.test(name)).map((item) => item.id);
}

/** Alguma pista do grupo ("malha", "panorâmico"...) no nome. */
export function hasHintGroup(name: string, grupo: string): boolean {
  return CASE_NAME_HINTS.some((item) => item.grupo === grupo && item.padrao.test(name));
}

/** O "360" sozinho quase sempre é radiador (Cooler Master Elite 360, HAVN BF 360 Flow). */
const STRONG_PANORAMIC_HINTS: readonly NameHint[] = [
  ...CASE_NAME_HINTS.filter((item) => item.grupo === "panorâmico" && item.id !== "n360"),
  ...PANORAMIC_LINES,
];

/** Pista panorâmica forte: no nome ("Panoramic", "Dual Chamber") ou linha de produto conhecida. */
export function hasPanoramicHint(name: string): boolean {
  return STRONG_PANORAMIC_HINTS.some((item) => item.padrao.test(name));
}

export type FanMention =
  | { tipo: "numero"; quantidade: number }
  | { tipo: "sem_numero" }
  | { tipo: "nenhuma" };

const NO_FANS = /\bfanless\b|\bfans?\s+(?:are\s+)?not\s+included\b|\bwithout\s+fans?\b|\bno\s+fans?\b/i;
const FAN_WORD = /\bfans?\b/i;
/** "3 x 120mm", "2x140mm": soma todas (o nome pode ter dois tamanhos). */
const SIZED_FANS = /(?<![\w.])(\d{1,2})\s*[x×]\s*\d{2,3}\s?mm\b/gi;
/** "3 ARGB PWM Fans", "4x ARGB Fans", "Four Rainbow LED Fans", "(3 Fan)": vale o maior. */
const COUNTED_FANS =
  /(?<![\w.])(\d{1,2}|one|two|three|four|five|six|seven|eight)\s*(?:[x×]\s*)?(?:\d{2,3}\s?mm\s+)?(?:pre-?installed\s+)?(?:[a-z-]+\s+){0,3}fans?\b/gi;
const FAN_WORDS: Readonly<Record<string, number>> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
};
/** Mais que isso no nome é medida ("Prizm 120 ARGB Fan"), não quantidade. */
const MAX_FANS = 12;

function fanNumber(text: string | undefined): number {
  if (text === undefined) return 0;
  const value = FAN_WORDS[text.toLowerCase()] ?? Number(text);
  return value <= MAX_FANS ? value : 0;
}

/**
 * Ventoinhas citadas no nome do gabinete. A base não tem campo de
 * ventoinha: a quantidade, quando existe, só aparece no nome.
 */
export function fanMention(name: string): FanMention {
  if (NO_FANS.test(name)) return { tipo: "numero", quantidade: 0 };
  const sized = [...name.matchAll(SIZED_FANS)].reduce((sum, match) => sum + fanNumber(match[1]), 0);
  const counted = Math.max(0, ...[...name.matchAll(COUNTED_FANS)].map((match) => fanNumber(match[1])));
  const quantidade = Math.max(sized, counted);
  if (quantidade > 0) return { tipo: "numero", quantidade };
  return FAN_WORD.test(name) ? { tipo: "sem_numero" } : { tipo: "nenhuma" };
}

/** Formatos de placa-mãe do menor ao maior. */
export const MOTHERBOARD_SIZES = [
  "Mini-ITX", "Mini DTX", "DTX", "Flex ATX", "Micro ATX", "ATX", "EATX", "XL ATX", "SSI CEB", "SSI EEB",
] as const;

/** O maior formato de placa-mãe que o gabinete aceita; nenhum conhecido dá `undefined`. */
export function largestMotherboard(formats: readonly string[]): string | undefined {
  let largest = -1;
  for (const format of formats) {
    largest = Math.max(largest, (MOTHERBOARD_SIZES as readonly string[]).indexOf(format.trim()));
  }
  return MOTHERBOARD_SIZES[largest];
}

export const SIDE_PANEL_GROUPS = ["vidro", "acrílico", "malha", "sólida", "outra", "sem dado"] as const;
export type SidePanelGroup = (typeof SIDE_PANEL_GROUPS)[number];

/** Lateral agrupada: vidro (com ou sem fumê), acrílico, malha, sólida (chapa, alumínio, aço). */
export function sidePanelGroup(sidePanel: string | undefined): SidePanelGroup {
  if (sidePanel === undefined || sidePanel.trim() === "") return "sem dado";
  if (/glass/i.test(sidePanel)) return "vidro";
  if (/acrylic/i.test(sidePanel)) return "acrílico";
  if (/mesh/i.test(sidePanel)) return "malha";
  if (/solid|steel|alumin/i.test(sidePanel)) return "sólida";
  return "outra";
}

// --- Nomes confusos -------------------------------------------------------------

export const AUDITED_NAME_CATEGORIES = ["monitor", "pc_case", "ram", "storage", "psu"] as const;
export type AuditedNameCategory = (typeof AUDITED_NAME_CATEGORIES)[number];

export type NameIssueKind =
  | "sufixo_codigo"
  | "codigo_longo"
  | "variante_curta"
  | "varios_codigos"
  | "repete_spec"
  | "nome_longo"
  | "sem_marca";

/** Peso de cada motivo na pontuação: código de fabricante pesa mais que nome comprido. */
export const ISSUE_WEIGHTS: Readonly<Record<NameIssueKind, number>> = {
  sufixo_codigo: 3,
  codigo_longo: 3,
  variante_curta: 2,
  varios_codigos: 1,
  repete_spec: 1,
  nome_longo: 1,
  sem_marca: 1,
};

export interface NameIssue {
  tipo: NameIssueKind;
  /** O pedaço do nome que causou o motivo. */
  trecho: string;
}

/**
 * Sufixo de recursos da Acer e da AOPEN ("Sbiipx", "PBIIPX", "Fbmiiprx",
 * "M3biiph", "bmjdpr"): até duas letras (a segunda, consoante) e um algarismo
 * de prefixo, depois um código que começa com b, só com as letras dos
 * recursos (HDMI, DisplayPort, caixa de som...) e termina em x, z, p, h ou r.
 * A consoante tira linhas como "MOBIUZ" (BenQ).
 */
const SUFFIX_CODE = /^([A-Z][b-df-hj-np-tv-z]?\d?)?(b[bdfhijmprsuxz]{2,}[xzphr])$/i;
/** Pares que só aparecem nesses códigos: tiram palavras como "Bump". */
const SUFFIX_MARKERS = /ii|mi|bi|dp|jd|px|hx|rx|zx/i;

export function isSuffixCode(token: string): boolean {
  const core = SUFFIX_CODE.exec(token)?.[2];
  if (core === undefined || !SUFFIX_MARKERS.test(core)) return false;
  const tail = core.slice(1);
  return tail === tail.toLowerCase() || tail === tail.toUpperCase();
}

/** Medidas e interfaces que misturam letra e algarismo sem ser código: "27-inch", "DDR5-6000", "3x120mm". */
const SPEC_TOKENS: readonly RegExp[] = [
  /^\d+(?:[.,]\d+)?(?:gb|tb|mb|w|hz|khz|mhz|ghz|mm|cm|ms|l|p|k|r|v|a|in|inch|nits|rpm|cfm|kg|lbs?|mt\/s)$/i,
  /^\d+(?:[.,]\d+)?-(?:inch|in)$/i,
  /^\d+(?:[.,]\d+)?[x×]\d+(?:[.,]\d+)?(?:gb|tb|mm)?$/i,
  /^[x×]\d+$/i,
  /^\d+k\d+k$/i,
  /^(?:lp)?g?ddr\d[a-z]?(?:-\d+)?$/i,
  /^cl\d+$/i,
  /^pci-?e?\d/i,
  /^gen\d(?:x\d)?$/i,
  /^usb[-\d.]*[a-z]?$/i,
  /^m\.2(?:-\d+)?$/i,
  /^\d+\+$/,
  /^v\d+(?:\.\d+)*$/i,
  /^rev\.?\d*$/i,
  /^\d+(?:st|nd|rd|th)$/i,
  /^(?:atx|sfx)\d(?:\.\d)?$/i,
  /^hdr\d+$/i,
  // "w/300 W Power Supply": "with" abreviado, nunca é código.
  /^w\//i,
];

export function isSpecToken(token: string): boolean {
  return SPEC_TOKENS.some((pattern) => pattern.test(token));
}

const CODE_CHARS = /^[A-Za-z0-9][A-Za-z0-9./_-]*$/;
const LONG_CODE_LENGTH = 10;

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

/** Quantas vezes o código troca de letra para algarismo ou o contrário ("LS27D36" troca 3). */
function letterDigitSwitches(token: string): number {
  let switches = 0;
  let last: "letra" | "algarismo" | undefined;
  for (const char of token) {
    const kind = /\d/.test(char) ? "algarismo" : /[A-Za-z]/.test(char) ? "letra" : undefined;
    if (kind === undefined) continue;
    if (last !== undefined && kind !== last) switches += 1;
    last = kind;
  }
  return switches;
}

/**
 * Part number ou código longo ("LS27D36CGANXZA", "CA-1Y4-00S1WN-00",
 * "CT2K16G56C46U5"): letras e algarismos que se alternam num texto longo, ou
 * em três ou mais pedaços separados por hífen, ponto ou barra.
 */
export function isLongCode(token: string): boolean {
  if (!CODE_CHARS.test(token) || isSpecToken(token)) return false;
  if (countMatches(token, /[A-Za-z]/g) < 2 || countMatches(token, /\d/g) < 2) return false;
  const separators = countMatches(token, /[./_-]/g);
  return (token.length >= LONG_CODE_LENGTH && letterDigitSwitches(token) >= 3) || separators >= 2;
}

/** Código de modelo curto, que costuma ser o modelo central ("ED270R", "25XV2Q", "G9"). */
export function isModelCode(token: string): boolean {
  return (
    /[A-Za-z]/.test(token) &&
    /\d/.test(token) &&
    CODE_CHARS.test(token) &&
    !isSpecToken(token) &&
    !isLongCode(token) &&
    !isSuffixCode(token)
  );
}

/** Letra de variante colada ao código: "ED270U P", "ED270R S3", "VG272U W2", "S181HL Gb". */
const SHORT_VARIANT = /^(?:[A-Z]\d?|[A-Z][a-z])$/;

interface SpecPattern {
  rotulo: string;
  padrao: RegExp;
}

/**
 * Specs que o catálogo já guarda e descrições que não ajudam a escolher
 * (portas, fonte inclusa), repetidas no nome. RAM, SSD e fonte só são
 * medidos pelos códigos.
 */
const SPEC_PATTERNS: Readonly<Record<AuditedNameCategory, readonly SpecPattern[]>> = {
  monitor: [
    { rotulo: "tamanho", padrao: /\b\d{2}(?:\.\d+)?\s?(?:"|”|''|-?\s?inch(?:es)?\b)/i },
    {
      rotulo: "resolução",
      padrao: /\b\d{3,4}\s?[x×]\s?\d{3,4}\b|\b\d{3,4}p\b|\b[2458]K\b|\b(?:F|Q|U|WQ|UWQ|DQ|WF)HD\+?(?!\w)/i,
    },
    { rotulo: "taxa", padrao: /\b\d{2,3}\s?hz\b/i },
    { rotulo: "painel", padrao: /\b(?:IPS|VA|TN|PLS|AHVA|(?:QD-|W)?OLED|Mini[\s-]?LED)\b/ },
    { rotulo: "tempo de resposta", padrao: /\b\d+(?:\.\d+)?\s?ms\b/i },
  ],
  pc_case: [
    {
      rotulo: "formato",
      padrao: /\b(?:e-?atx|micro[\s-]?atx|m-?atx|mini[\s-]?itx|atx|(?:mid|full|mini|super|big)[\s-]?tower)\b/i,
    },
    { rotulo: "painel lateral", padrao: /\btempered\s+glass\b|\bside\s+panel\b|\bacrylic\b/i },
    { rotulo: "portas", padrao: /\busb\b|\btype-?c\b/i },
    { rotulo: "fonte inclusa", padrao: /\bw\/\s?\d+\s?W\b|\bpower\s+supply\b|\bpsu\b/i },
  ],
  ram: [],
  storage: [],
  psu: [],
};

/** Acima disto o nome não cabe numa linha da lista do seletor. */
export const LONG_NAME_CHARS = 60;

function alnum(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** A marca (ou a primeira palavra dela, se tiver 3 letras ou mais) aparece no nome. */
export function brandInName(name: string, brand: string): boolean {
  const folded = alnum(name);
  const first = alnum(brand.split(/\s+/)[0] ?? "");
  return folded.includes(alnum(brand)) || (first.length >= 3 && folded.includes(first));
}

/** Palavras que não dizem a linha de produto: medidas por extenso, tipo de painel, "Gaming". */
const NOT_A_LINE =
  /^(?:\d+(?:\.\d+)?|(?:F|Q|U|WQ|UWQ|DQ|WF)HD\+?|inch(?:es)?|in|curved?|gaming|monitor|ultra-?wide|computer|pc|led|oled|ips|va|tn|new)$/i;

/**
 * A primeira palavra do nome depois da marca, das medidas e das palavras
 * genéricas ("Samsung 27-inch Odyssey G5" dá "Odyssey"), que costuma ser a
 * linha de produto. Se essa palavra for um código de modelo, `undefined`.
 */
export function leadingLineWord(name: string, brand: string): string | undefined {
  const brandWords = new Set(brand.split(/\s+/).map(alnum));
  for (const token of nameTokens(name)) {
    if (brandWords.has(alnum(token)) || isSpecToken(token) || NOT_A_LINE.test(token)) continue;
    return /\d/.test(token) ? undefined : token;
  }
  return undefined;
}

function codeIssues(tokens: readonly string[]): NameIssue[] {
  const issues: NameIssue[] = [];
  const models: string[] = [];
  tokens.forEach((token, index) => {
    const previous = tokens[index - 1];
    if (isSuffixCode(token)) issues.push({ tipo: "sufixo_codigo", trecho: token });
    else if (isLongCode(token)) issues.push({ tipo: "codigo_longo", trecho: token });
    else if (SHORT_VARIANT.test(token) && previous !== undefined && isModelCode(previous)) {
      issues.push({ tipo: "variante_curta", trecho: token });
    } else if (isModelCode(token)) models.push(token);
  });
  if (models.length >= 2) issues.push({ tipo: "varios_codigos", trecho: models.join(", ") });
  return issues;
}

/** Por que o nome é difícil de ler, na ordem: códigos, specs repetidas, tamanho e marca. */
export function nameIssues(name: string, brand: string, category: AuditedNameCategory): NameIssue[] {
  const issues = codeIssues(nameTokens(name));
  for (const { rotulo, padrao } of SPEC_PATTERNS[category]) {
    const match = padrao.exec(name);
    if (match) issues.push({ tipo: "repete_spec", trecho: `${rotulo}: ${match[0].trim()}` });
  }
  if (name.length > LONG_NAME_CHARS) issues.push({ tipo: "nome_longo", trecho: `${name.length} caracteres` });
  if (!brandInName(name, brand)) issues.push({ tipo: "sem_marca", trecho: brand });
  return issues;
}

export function confusionScore(issues: readonly NameIssue[]): number {
  return issues.reduce((sum, issue) => sum + ISSUE_WEIGHTS[issue.tipo], 0);
}

/** Sufixo de recursos ou código longo: o que a T94 precisa tirar do nome principal. */
export function hasCodeToken(issues: readonly NameIssue[]): boolean {
  return issues.some((issue) => issue.tipo === "sufixo_codigo" || issue.tipo === "codigo_longo");
}

export interface ScoredName {
  nome: string;
  marca: string;
  pontos: number;
  motivos: NameIssue[];
}

export function scoreName(nome: string, marca: string, category: AuditedNameCategory): ScoredName {
  const motivos = nameIssues(nome, marca, category);
  return { nome, marca, pontos: confusionScore(motivos), motivos };
}

/**
 * Os nomes de maior pontuação (empate em ordem alfabética), com no máximo
 * `perBrand` por marca, para a amostra mostrar padrões diferentes.
 */
export function rankConfusingNames(
  scored: readonly ScoredName[],
  limit: number,
  perBrand: number,
): ScoredName[] {
  const sorted = [...scored]
    .filter((item) => item.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || compareText(a.nome, b.nome) || compareText(a.marca, b.marca));
  const perBrandCount = new Map<string, number>();
  const ranked: ScoredName[] = [];
  for (const item of sorted) {
    if (ranked.length >= limit) break;
    const used = perBrandCount.get(item.marca) ?? 0;
    if (used >= perBrand) continue;
    perBrandCount.set(item.marca, used + 1);
    ranked.push(item);
  }
  return ranked;
}

const ISSUE_LABELS: Readonly<Record<NameIssueKind, string>> = {
  sufixo_codigo: "sufixo de código",
  codigo_longo: "código longo",
  variante_curta: "letra de variante depois do código",
  varios_codigos: "dois ou mais códigos de modelo",
  repete_spec: "repete spec ou descrição",
  nome_longo: "nome longo",
  sem_marca: "sem a marca no nome",
};

export function issueLabel(kind: NameIssueKind): string {
  return ISSUE_LABELS[kind];
}

/**
 * Os motivos em uma linha, com os pontos de cada tipo:
 * "+3 sufixo de código (Sbiipx); +2 repete spec ou descrição (tamanho: 27", taxa: 165Hz)".
 */
export function describeIssues(issues: readonly NameIssue[]): string {
  const kinds = [...new Set(issues.map((issue) => issue.tipo))];
  return kinds
    .map((kind) => {
      const parts = issues.filter((issue) => issue.tipo === kind).map((issue) => issue.trecho);
      return `+${ISSUE_WEIGHTS[kind] * parts.length} ${ISSUE_LABELS[kind]} (${parts.join(", ")})`;
    })
    .join("; ");
}
