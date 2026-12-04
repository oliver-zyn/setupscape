import {
  KEYBOARD_LAYOUTS,
  type KeyboardLayout,
  type KeyboardModelId,
  isKeyboardLayout,
  keyboardModelId,
} from "../models/keyboard-layouts";
import type { Product, SpecValue } from "./product";

/**
 * Formato do teclado. O `layout` (60, 65, 75, tkl, full) escolhe o modelo 3D
 * `keyboard_<layout>`; o `formato` é o rótulo da lista. O 96% tem rótulo
 * próprio e usa o modelo completo, porque tem teclado numérico.
 */
export const KEYBOARD_FORMATS = ["full", "96", "tkl", "75", "65", "60"] as const;
export type KeyboardFormat = (typeof KEYBOARD_FORMATS)[number];

const FORMAT_LABEL: Readonly<Record<KeyboardFormat, string>> = {
  full: "Completo",
  "96": "96%",
  tkl: "TKL",
  "75": "75%",
  "65": "65%",
  "60": "60%",
};

const FORMAT_LAYOUT: Readonly<Record<KeyboardFormat, KeyboardLayout>> = {
  full: "full",
  "96": "full",
  tkl: "tkl",
  "75": "75",
  "65": "65",
  "60": "60",
};

export interface KeyboardScale {
  x: number;
}

/**
 * Escala gravada na peça. Só o 96% tem: usa o `keyboard_full` estreitado
 * (~0,39 m sobre os 0,44 m). Os outros formatos têm modelo próprio na
 * largura certa e ficam sem escala, para não estreitar duas vezes.
 */
const FORMAT_SCALE: Readonly<Partial<Record<KeyboardFormat, KeyboardScale>>> = {
  "96": { x: 0.88 },
};

/**
 * Quem ficou sem layout cai no completo, como na rodada 1: modelo e rótulo do
 * completo, mas sem `specs.layout`, para a varredura achar e alguém corrigir.
 */
export const UNCLASSIFIED_LAYOUT: KeyboardLayout = "full";

/** Campo `size` da base. Map: a chave vem da base ("constructor" não herda nada). */
const SIZE_FIELD: ReadonlyMap<string, KeyboardFormat> = new Map<string, KeyboardFormat>([
  ["full size", "full"],
  ["96%", "96"],
  ["tkl (80%)", "tkl"],
  ["75%", "75"],
  ["65%", "65"],
  ["60%", "60"],
]);

function withFormat(format: KeyboardFormat, keys: readonly string[]) {
  return keys.map((key) => [key, format] as const);
}

/**
 * Números que dizem o formato num nome: a porcentagem (60, 65, 75, 80 = TKL,
 * 96, 98, 100) ou o número de teclas (61, 68, 84, 87, 104, 108...).
 */
const LAYOUT_NUMBERS: ReadonlyMap<string, KeyboardFormat> = new Map<string, KeyboardFormat>([
  ...withFormat("60", ["60", "61"]),
  ...withFormat("65", ["65", "66", "67", "68"]),
  ...withFormat("75", ["75", "82", "83", "84"]),
  ...withFormat("tkl", ["80", "87", "88"]),
  ...withFormat("96", ["96", "98", "99", "1800"]),
  ...withFormat("full", ["100", "104", "105", "108"]),
]);

type Rule = (text: string) => KeyboardFormat | undefined;

/** Formato fixo quando o padrão aparece. */
function term(pattern: RegExp, format: KeyboardFormat): Rule {
  return (text) => (pattern.test(text) ? format : undefined);
}

/** Formato pelo número capturado (o primeiro grupo que casar) em `LAYOUT_NUMBERS`. */
function number(pattern: RegExp): Rule {
  return (text) => {
    for (const match of text.matchAll(pattern)) {
      const captured = match.slice(1).find((group) => group !== undefined);
      const format = captured === undefined ? undefined : LAYOUT_NUMBERS.get(captured);
      if (format) return format;
    }
    return undefined;
  };
}

/**
 * Regras pelo texto, da mais confiável para a mais vaga; vale a primeira que
 * achar algo. O texto chega em minúsculas.
 */
const NAME_RULES: readonly Rule[] = [
  // "60%", "65 %", "Compact (75%)", "80%" (TKL), "98%", "100%".
  number(/(?<![\d.])(\d{2,3})\s?%/g),
  // "MiniTKL" e "mini TKL" são o 75% com setas.
  term(/\bmini[\s-]?tkl\b/, "75"),
  // "TKL68" (Velocifire): número de teclas colado no "TKL".
  number(/\btkl(61|68|84|87)(?!\d)/g),
  // "TKL", "TKL01" (código da Velocifire), "tenkeyless", "ten-keyless".
  term(/\btkl(?![a-z])|\bten[\s-]?keyless\b/, "tkl"),
  term(/\bfull[\s-]?size\b/, "full"),
  // "87 keys", "87-Key", "61 key".
  number(/\b(\d{2,3})[\s-]?keys?\b/g),
  // Número solto: "Pro X 60", "Ace 75 HE", "Wooting 60HE+", "Apex 100", "G80-1800".
  // Não pega número colado em letra, como o switch "Linear60".
  number(/(?<![\w.])(\d{2,4})(?:\s?he)?(?![\w.%])/g),
  // Teclas no código do modelo: "RK61", "MADE68", "KC84", "CD87", "DK9087", "87U".
  // Exceção: "Corsair K68" é nome de modelo (completo), não 68 teclas.
  number(/(?<!\bcorsair\s+)[a-z](?:\d{2})?(61|68|84|87)(?!\d)|\b(61|68|84|87)(?=[a-z])/g),
  // Formato no código do modelo: "SK75", "ZX75", "Air96", "C98" e o "1800"
  // colado em letras ("G81-1800LPMUS").
  number(/[a-z](75|96|98)(?!\d)|\b(1800)(?=[a-z])/g),
];

/** Código do modelo Keychron (a palavra logo depois da marca) e o formato. */
const KEYCHRON_MODELS: ReadonlyMap<string, KeyboardFormat> = new Map<string, KeyboardFormat>([
  ...withFormat("75", ["k2", "k3", "q1", "v1"]),
  ...withFormat("65", ["k6", "k7", "q2", "v2"]),
  ...withFormat("tkl", ["k8", "q3", "v3", "c1", "c3"]),
  ...withFormat("60", ["k12", "q4", "v4"]),
]);

/**
 * Pela primeira palavra depois de "Keychron", inteira: "Q10" não é Q1, e o
 * "V2" de "C1 Pro V2" é revisão, não o modelo V2.
 */
function keychronModel(text: string): KeyboardFormat | undefined {
  const code = /\bkeychron\s+(\w+)/.exec(text)?.[1];
  return code === undefined ? undefined : KEYCHRON_MODELS.get(code);
}

/**
 * Linhas de produto conhecidas cujo nome não diz o formato. Só valem para
 * quem as regras do nome deixaram sem formato.
 */
const PRODUCT_LINE_RULES: readonly Rule[] = [
  keychronModel,
  term(/\bducky\s+one\d?\b.*\bsf\b/, "65"),
  term(/\bhyperx\s+alloy\s+origins\s+core\b/, "tkl"),
  term(/\brazer\s+huntsman\s+tournament\s+edition\b/, "tkl"),
  term(/\bcorsair\s+k63\b/, "tkl"),
  term(/\bcorsair\s+k65\s+plus\b/, "75"),
];

/**
 * A pista mais fraca, depois da linha de produto: "Mini" sozinho é quase
 * sempre 60% (K65 Mini, Huntsman Mini, Apex Pro Mini), mas o Keychron Q1 Mini
 * é 75%.
 */
const MINI_RULES: readonly Rule[] = [term(/\bmini\b/, "60")];

function firstMatch(rules: readonly Rule[], text: string): KeyboardFormat | undefined {
  const lower = text.toLowerCase();
  for (const rule of rules) {
    const format = rule(lower);
    if (format) return format;
  }
  return undefined;
}

/**
 * Formato pelo campo `size` da base; sem ele (ou com "Other"), pelo
 * `size_other`, depois pelo nome, pela linha de produto e por fim pelo
 * "mini". Sem pista nenhuma, `null`.
 */
export function inferKeyboardFormat(
  size: string | null | undefined,
  sizeOther: string | null | undefined,
  name: string,
): KeyboardFormat | null {
  const fromField = SIZE_FIELD.get(size?.trim().toLowerCase() ?? "");
  if (fromField) return fromField;
  return (
    firstMatch(NAME_RULES, sizeOther ?? "") ??
    firstMatch(NAME_RULES, name) ??
    firstMatch(PRODUCT_LINE_RULES, name) ??
    firstMatch(MINI_RULES, sizeOther ?? "") ??
    firstMatch(MINI_RULES, name) ??
    null
  );
}

export function layoutOf(format: KeyboardFormat): KeyboardLayout {
  return FORMAT_LAYOUT[format];
}

/** Specs, modelo e escala (só no 96%) de um formato; sem formato, os do completo sem `layout`. */
export function keyboardFormatFields(format: KeyboardFormat | null): {
  specs: { formato: string; layout?: KeyboardLayout };
  modelo_3d_id: KeyboardModelId;
  escala?: KeyboardScale;
} {
  if (format === null) {
    return {
      specs: { formato: FORMAT_LABEL[UNCLASSIFIED_LAYOUT] },
      modelo_3d_id: keyboardModelId(UNCLASSIFIED_LAYOUT),
    };
  }
  const layout = layoutOf(format);
  const fields = { specs: { formato: FORMAT_LABEL[format], layout }, modelo_3d_id: keyboardModelId(layout) };
  const escala = FORMAT_SCALE[format];
  return escala ? { ...fields, escala: { ...escala } } : fields;
}

/**
 * Formato de uma peça já corrigida: o layout, ou o 96% quando o layout é o
 * completo e o rótulo é "96%". Sem layout, `null`.
 */
function formatOfSpecs(layout: KeyboardLayout | null, formato: SpecValue | undefined): KeyboardFormat | null {
  if (layout === "full" && formato === FORMAT_LABEL["96"]) return "96";
  return layout;
}

/** Layout gravado na peça, ou `null` se ela ficou sem layout. */
export function keyboardLayoutOf(specs: Readonly<Record<string, SpecValue>>): KeyboardLayout | null {
  const value = specs.layout;
  return isKeyboardLayout(value) ? value : null;
}

interface LayoutOverride {
  specs?: Readonly<Record<string, SpecValue | null>>;
  modelo_3d_id?: string | null;
  params_3d?: unknown;
}

/** Parâmetros 3D com a escala do formato no lugar da que havia (ou sem escala). */
function withFormatScale(params: Product["params_3d"], format: KeyboardFormat | null): Product["params_3d"] {
  const next = { ...params };
  delete next.escala;
  const escala = format === null ? undefined : FORMAT_SCALE[format];
  if (escala) next.escala = { ...escala };
  return next;
}

/**
 * Correção de `specs.layout` num teclado: o `formato`, o `modelo_3d_id` e a
 * escala (só o 96% tem) passam a seguir o layout novo, a não ser que a
 * própria correção os traga. `layout: null` deixa a peça sem layout (rótulo e
 * modelo do completo). Layout fora da lista é erro.
 */
export function applyKeyboardLayoutOverride(product: Product, override: LayoutOverride): Product {
  const specs = override.specs;
  if (product.categoria !== "keyboard" || !specs || !Object.hasOwn(specs, "layout")) return product;
  const layout = specs.layout;
  if (layout !== null && !isKeyboardLayout(layout)) {
    throw new Error(`layout inválido "${String(layout)}": use ${KEYBOARD_LAYOUTS.join(", ")} ou null`);
  }
  const nextSpecs = { ...product.specs };
  if (!Object.hasOwn(specs, "formato")) {
    nextSpecs.formato = FORMAT_LABEL[layout ?? UNCLASSIFIED_LAYOUT];
  }
  const modelo_3d_id =
    override.modelo_3d_id === undefined
      ? keyboardModelId(layout ?? UNCLASSIFIED_LAYOUT)
      : product.modelo_3d_id;
  const params_3d =
    override.params_3d === undefined
      ? withFormatScale(product.params_3d, formatOfSpecs(layout, nextSpecs.formato))
      : product.params_3d;
  return { ...product, specs: nextSpecs, modelo_3d_id, params_3d };
}

export interface KeyboardLayoutSurvey {
  porLayout: Record<KeyboardLayout, number>;
  semLayout: Array<Pick<Product, "id" | "nome">>;
}

/** Varredura dos teclados: quantos por layout e quais ficaram sem layout. */
export function surveyKeyboardLayouts(products: readonly Product[]): KeyboardLayoutSurvey {
  const survey: KeyboardLayoutSurvey = {
    porLayout: { "60": 0, "65": 0, "75": 0, tkl: 0, full: 0 },
    semLayout: [],
  };
  for (const product of products) {
    if (product.categoria !== "keyboard") continue;
    const layout = keyboardLayoutOf(product.specs);
    if (layout) survey.porLayout[layout] += 1;
    else survey.semLayout.push({ id: product.id, nome: product.nome });
  }
  return survey;
}

/** Uma linha para o log do seed: "60: 12, 65: 3, ..., sem layout: 40". */
export function formatSurvey({ porLayout, semLayout }: KeyboardLayoutSurvey): string {
  const counts = KEYBOARD_LAYOUTS.map((layout) => `${layout}: ${porLayout[layout]}`);
  return [...counts, `sem layout: ${semLayout.length}`].join(", ");
}
