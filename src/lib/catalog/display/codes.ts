/**
 * Códigos no nome da peça: o que identifica o modelo ("ED270R", "25XV2Q") e
 * o que é só código de fábrica (sufixo de recursos, part number, cor ou
 * região colada, letra de variante). As regras são as da auditoria do
 * catálogo (`catalog/audit.ts`, T93), reescritas aqui para a exibição não
 * depender do script de auditoria.
 */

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

/** Sufixo curto, todo em minúsculas, com as mesmas letras de recursos: "bid", "bprz". */
const SHORT_SUFFIX_CODE = /^b[bdfhijmprsuxz]{2,5}$/;

/**
 * Sufixo de recursos curto ("XB270HU bprz", "GN276HL bid"): os marcadores de
 * `isSuffixCode` não pegam, então só vale logo depois de um código de modelo.
 */
export function isShortSuffixCode(token: string, previous: string | undefined): boolean {
  return previous !== undefined && SHORT_SUFFIX_CODE.test(token) && isModelCode(previous);
}

/**
 * Medidas e interfaces que misturam letra e algarismo sem ser código:
 * "27-inch", "DDR5-6000", "3x120mm", as linhas do PCIe ("x4", "x16"). Na
 * auditoria, qualquer "x" com número é spec; aqui só as linhas do PCIe, para
 * "Predator X32" continuar sendo modelo.
 */
const SPEC_TOKENS: readonly RegExp[] = [
  /^\d+(?:[.,]\d+)?(?:gb|tb|mb|w|hz|khz|mhz|ghz|mm|cm|ms|l|p|k|r|v|a|in|inch|nits|rpm|cfm|kg|lbs?|mt\/s)$/i,
  /^\d+(?:[.,]\d+)?-(?:inch|in)$/i,
  /^\d+(?:[.,]\d+)?[x×]\d+(?:[.,]\d+)?(?:gb|tb|mm)?$/i,
  /^[x×](?:1|2|4|8|16)$/i,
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
  /^w\//i,
];

function isSpecToken(token: string): boolean {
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
 * Part number ou código longo ("LS27FG500SNXZA", "90LM03HE-B01KB0",
 * "CC-9011098-WW"): letras e algarismos que se alternam num texto longo, ou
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

/**
 * O que identifica a peça além do part number: um código de modelo curto ou
 * um número de modelo ("Prime Ultra 650", "Corsair 5000").
 */
export function isIdentifier(token: string): boolean {
  return isModelCode(token) || /^\d{3,}$/.test(token);
}

/** Letra de variante logo depois do código: "ED270U P", "ED270R S3", "VG272U W2", "S181HL Gb". */
const VARIANT_LETTER = /^(?:[A-Z]\d?|[A-Z][a-z])$/;

export function isVariantLetter(token: string, previous: string | undefined): boolean {
  return previous !== undefined && VARIANT_LETTER.test(token) && isModelCode(previous);
}

/**
 * Cor ou região colada ao código do monitor: LG "-B" e "-W", AOC "/BK" e
 * "/EU", iiyama "-B1" e "-GB1", Philips "/75", SANSUI "-US". Só sai se o que
 * sobra ainda é um código com letra e algarismo ("27GN950-B" vira "27GN950";
 * "XL-W" fica). Número depois de hífen é geração e fica ("Y27gq-25").
 */
const COLOR_OR_REGION = /^(.{4,}?)(?:[-/](?:B|W|BK|WH|EU|US|UK|G?B\d|W\d)|\/\d{2})$/i;

export function withoutColorSuffix(token: string): string {
  const head = COLOR_OR_REGION.exec(token)?.[1];
  return head !== undefined && /[A-Za-z]/.test(head) && /\d/.test(head) ? head : token;
}

/**
 * Tira os part numbers quando o nome ainda tem outro identificador ("Odyssey
 * OLED G5 G50SF LS27FG500SNXZA", "Ripjaws S5 F5-5600J2834F16GX2-RS5K"). Se o
 * part number é o único identificador, ele é o modelo e fica ("Lenovo
 * 65D9GAC4EU").
 */
export function withoutPartNumbers(words: readonly string[]): string[] {
  if (!words.some(isIdentifier)) return [...words];
  return words.filter((word) => !isLongCode(word));
}
