import { BASE_MONITOR_MODEL, type MonitorModelId } from "../models/monitor-models";
import { monitorScale, scaleOrUndefined } from "./models3d";
import { nameTokens } from "./name-tokens";
import type { Product, SpecValue } from "./product";

/*
 * Classe do monitor (T99): proporção pela resolução, curvo pelo nome ou pela
 * linha de produto, e o modelo 3D da família (`models/monitor-models.ts`) que
 * segue as duas. A base não tem campo de curvatura (docs/CATALOGO_AUDITORIA.md).
 * A auditoria (audit.ts e scripts/catalog-audit.ts) usa as mesmas regras.
 */

// --- Proporção ------------------------------------------------------------------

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

export interface Resolution {
  width: number;
  height: number;
}

/** "2560x1440" (o `specs.resolucao` do catálogo); outro texto dá `undefined`. */
export function parseResolution(text: string): Resolution | undefined {
  const match = /^\s*(\d+)\s*x\s*(\d+)\s*$/i.exec(text);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return width > 0 && height > 0 ? { width, height } : undefined;
}

/**
 * `specs.proporcao`: a classe pela resolução. Fora das faixas, o valor
 * declarado pela base, que pode ser nenhum: o declarado só diverge da
 * resolução em 4 registros da base inteira e serve de conferência.
 */
export function monitorProportion(resolution: Resolution, declared: string | undefined): string | undefined {
  const classe = aspectClass(resolution.width, resolution.height);
  return classe === "outra" ? declared : classe;
}

// --- Curvatura pelo nome ----------------------------------------------------------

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

/** "Flat" no nome: pista de tela plana. */
export const FLAT_WORD = /\bflat\b/i;

function isRadius(value: number): boolean {
  return value >= RADIUS_RANGE.min && value <= RADIUS_RANGE.max;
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

// --- Curvatura pela linha de produto ----------------------------------------------

/**
 * Linhas de ultrawide (21:9 e 32:9) cujo nome não diz se a tela é curva
 * (lista em docs/CATALOGO_AUDITORIA.md, "Monitores curvos"). Só entram as
 * linhas de que se tem certeza; o resto fica plano e aparece na lista do
 * scripts/monitor-classes.ts. Valem só para ultrawide: o LG 27GS95QE, da
 * mesma família do 34GS95QE, é 16:9 e plano.
 */
const CURVED_LINES: readonly RegExp[] = [
  // Samsung Odyssey G9 (Neo e OLED também): 1000R ou 1800R.
  /\bodyssey\s+(?:neo\s+|oled\s+)?g9\b/i,
  // Samsung CJ89 de 49": o "C" da Samsung é de curvo.
  /\bc49j89\d/i,
  /\baw3821dw\b/i,
  // LG UltraGear 38GN950 e 38GN95B (2300R) e os OLED 34, 39 e 45GS95QE (800R).
  /\b38gn95[0b]\b/i,
  /\b(?:34|39|45)gs95qe\b/i,
  // LG UltraWide "UC" (curvo); o plano é "UM" ou "WP".
  /\b\d{2}uc\d{2}/i,
  /\bpg34wcd[mn]\b/i,
  /\bxr3501\b/i,
  // Cooler Master GM34-CW e GM34-CWQ2: o "C" depois do hífen é de curvo.
  /\bgm34-cw/i,
  /\b34wqhd240-c\b/i,
  // MSI: o "C" depois do tamanho é de curvo (MAG 346CQ, MPG 341CQR).
  /\bmag\s?346cq\b/i,
  /\bmpg\s?341cq/i,
];

/** Ultrawides planos de linhas conhecidas: saem da lista dos decididos só pelo padrão. */
const FLAT_LINES: readonly RegExp[] = [
  /\bm34wq\b/i,
  /\bmag\s?401qr\b/i,
  /\bmag\s?301rf\b/i,
  /\bxg309cm\b/i,
  /\bxv340ck\b/i,
  /\bu34g3xm\b/i,
  /\bag344uxm\b/i,
  /\bgb3461wqsu\b/i,
];

/** De onde veio a decisão: pista no nome, linha de produto ou padrão (plano). */
export type CurvedSource = "nome" | "linha" | "padrao";

export interface CurvedGuess {
  curvo: boolean;
  fonte: CurvedSource;
}

export function isUltrawideClass(classe: AspectClass): boolean {
  return classe === "21:9" || classe === "32:9";
}

/**
 * Curvo pelo nome ("Curved", raio solto como "1500R", código com "CUR");
 * "Flat" no nome é plano. Sem pista, no ultrawide, pela tabela de linhas de
 * produto. Sem nada, plano.
 */
export function inferMonitorCurved(name: string, classe: AspectClass): CurvedGuess {
  if (curvedHints(name).length > 0) return { curvo: true, fonte: "nome" };
  if (FLAT_WORD.test(name)) return { curvo: false, fonte: "nome" };
  if (isUltrawideClass(classe)) {
    if (CURVED_LINES.some((line) => line.test(name))) return { curvo: true, fonte: "linha" };
    if (FLAT_LINES.some((line) => line.test(name))) return { curvo: false, fonte: "linha" };
  }
  return { curvo: false, fonte: "padrao" };
}

// --- Modelo 3D --------------------------------------------------------------------

/**
 * O modelo da classe. Não há 32:9 plano: todo 32:9 usa o superwide curvo.
 * 16:10 e as outras proporções usam o 16:9, esticado pela escala.
 */
export function monitorModelId(classe: AspectClass, curvo: boolean): MonitorModelId {
  if (classe === "32:9") return "monitor_superwide_curved";
  if (classe === "21:9") return curvo ? "monitor_ultrawide_curved" : "monitor_ultrawide_flat";
  return curvo ? "monitor_27_curved" : "monitor_27_flat";
}

type Specs = Readonly<Record<string, SpecValue | null | undefined>>;

type Scale = ReturnType<typeof scaleOrUndefined>;

function numberSpec(specs: Specs, key: string): number | undefined {
  const value = specs[key];
  return typeof value === "number" ? value : undefined;
}

function textSpec(specs: Specs, key: string): string | undefined {
  const value = specs[key];
  return typeof value === "string" ? value : undefined;
}

/** Classe pela `specs.proporcao` gravada; sem ela legível, pela resolução. */
function classOfSpecs(proportion: number | undefined, resolution: Resolution | undefined): AspectClass {
  if (proportion !== undefined) return aspectClassOfRatio(proportion);
  return resolution ? aspectClass(resolution.width, resolution.height) : "16:9";
}

/**
 * Proporção que estica a tela: a da resolução, se ela é da mesma classe da
 * peça; senão a proporção gravada (uma correção que mudou a classe sem mudar
 * a resolução).
 */
function screenAspect(
  classe: AspectClass,
  proportion: number | undefined,
  resolution: Resolution | undefined,
): Resolution | undefined {
  if (resolution && aspectClass(resolution.width, resolution.height) === classe) return resolution;
  return proportion === undefined ? resolution : { width: proportion, height: 1 };
}

/**
 * Modelo e escala a partir das specs da peça (`tamanho_pol`, `resolucao`,
 * `proporcao` e `curvo`): a escala é a razão da tela sobre a tela nominal do
 * modelo escolhido. Um 16:9 plano sai como antes da família: `monitor_27_flat`
 * com a escala sobre 27".
 */
export function monitorModelFields(specs: Specs): { modelo_3d_id: MonitorModelId; escala: Scale } {
  const proportionText = textSpec(specs, "proporcao");
  const proportion = proportionText === undefined ? undefined : parseDeclaredRatio(proportionText);
  const resolutionText = textSpec(specs, "resolucao");
  const resolution = resolutionText === undefined ? undefined : parseResolution(resolutionText);
  const classe = classOfSpecs(proportion, resolution);
  const modelo_3d_id = monitorModelId(classe, specs.curvo === true);
  const diagonal = numberSpec(specs, "tamanho_pol");
  const aspect = screenAspect(classe, proportion, resolution);
  const escala =
    diagonal === undefined || aspect === undefined
      ? undefined
      : scaleOrUndefined(monitorScale(diagonal, aspect, modelo_3d_id));
  return { modelo_3d_id, escala };
}

/** Proporção e curvatura de um monitor da base, como `mapMonitor` as grava nas specs. */
export function classifyMonitor(input: {
  name: string;
  resolution: Resolution;
  declaredProportion: string | undefined;
}): { proporcao: string | undefined; curvo: boolean } {
  const { name, resolution, declaredProportion } = input;
  const classe = aspectClass(resolution.width, resolution.height);
  return {
    proporcao: monitorProportion(resolution, declaredProportion),
    curvo: inferMonitorCurved(name, classe).curvo,
  };
}

// --- Correção manual --------------------------------------------------------------

type ClassSpec = "curvo" | "proporcao" | "resolucao" | "tamanho_pol";

/** Specs que decidem o modelo e a escala: corrigir uma delas recalcula os dois. */
const CLASS_SPECS: Readonly<Record<ClassSpec, { valid: (value: unknown) => boolean; expected: string }>> = {
  curvo: { valid: (value) => typeof value === "boolean", expected: "true ou false" },
  proporcao: {
    valid: (value) => typeof value === "string" && parseDeclaredRatio(value) !== undefined,
    expected: 'uma proporção como "21:9"',
  },
  resolucao: {
    valid: (value) => typeof value === "string" && parseResolution(value) !== undefined,
    expected: 'uma resolução como "3440x1440"',
  },
  tamanho_pol: {
    valid: (value) => typeof value === "number" && value > 0,
    expected: "polegadas maiores que 0",
  },
};

interface MonitorClassOverride {
  specs?: Readonly<Record<string, SpecValue | null>>;
  modelo_3d_id?: string | null;
  params_3d?: unknown;
}

function withScale(params: Product["params_3d"], escala: Scale): Product["params_3d"] {
  const next = { ...params };
  delete next.escala;
  if (escala) next.escala = escala;
  return next;
}

/**
 * Correção de `specs.curvo`, `specs.proporcao`, `specs.resolucao` ou
 * `specs.tamanho_pol` num monitor (as specs já mescladas na peça): o
 * `modelo_3d_id` e a escala passam a seguir a classe nova, a não ser que a
 * própria correção os traga. A proporção é a gravada: ao corrigir a
 * resolução para outra proporção, corrija `specs.proporcao` junto. Valor
 * inválido (ou `null`, que tiraria a spec) é erro.
 */
export function applyMonitorClassOverride(product: Product, override: MonitorClassOverride): Product {
  const specs = override.specs;
  if (product.categoria !== "monitor" || !specs) return product;
  const corrected = (Object.keys(CLASS_SPECS) as ClassSpec[]).filter((key) => Object.hasOwn(specs, key));
  if (corrected.length === 0) return product;
  for (const key of corrected) {
    const { valid, expected } = CLASS_SPECS[key];
    if (!valid(specs[key])) throw new Error(`${key} de monitor inválido "${String(specs[key])}": use ${expected}`);
  }
  const fields = monitorModelFields(product.specs);
  return {
    ...product,
    modelo_3d_id: override.modelo_3d_id === undefined ? fields.modelo_3d_id : product.modelo_3d_id,
    params_3d: override.params_3d === undefined ? withScale(product.params_3d, fields.escala) : product.params_3d,
  };
}

// --- Varredura ----------------------------------------------------------------------

export interface MonitorClassRow {
  proporcao: string;
  curvo: boolean;
  modelo: string;
  monitores: number;
}

type Listed = Pick<Product, "id" | "nome">;

export interface MonitorClassSurvey {
  /** Contagem por proporção, curvo e modelo, da maior para a menor. */
  classes: MonitorClassRow[];
  /** Ultrawides (21:9 e 32:9) planos só porque nada disse o contrário. */
  ultrawidesPeloPadrao: Listed[];
  /** Monitores fora do modelo único de antes da família (`monitor_27_flat`). */
  mudaramDeModelo: Array<Listed & { modelo: string }>;
}

const NO_PROPORTION = "(sem proporção)";

/**
 * Varredura dos monitores: classes, os ultrawides decididos só pelo padrão
 * (sem pista no nome, fora da tabela de linhas e sem `specs.curvo` em
 * `overrides.json`: passe os ids corrigidos) e os que trocaram de modelo.
 */
export function surveyMonitorClasses(
  products: readonly Product[],
  curvoCorrigido: ReadonlySet<string> = new Set(),
): MonitorClassSurvey {
  const counts = new Map<string, MonitorClassRow>();
  const survey: MonitorClassSurvey = { classes: [], ultrawidesPeloPadrao: [], mudaramDeModelo: [] };
  for (const product of products) {
    if (product.categoria !== "monitor") continue;
    const proporcao = textSpec(product.specs, "proporcao") ?? NO_PROPORTION;
    const curvo = product.specs.curvo === true;
    const modelo = product.modelo_3d_id ?? "(sem modelo)";
    const key = `${proporcao}|${String(curvo)}|${modelo}`;
    const row = counts.get(key) ?? { proporcao, curvo, modelo, monitores: 0 };
    row.monitores += 1;
    counts.set(key, row);

    const ratio = parseDeclaredRatio(proporcao);
    const classe = ratio === undefined ? "outra" : aspectClassOfRatio(ratio);
    const byDefault = inferMonitorCurved(product.nome, classe).fonte === "padrao";
    if (isUltrawideClass(classe) && byDefault && !curvoCorrigido.has(product.id)) {
      survey.ultrawidesPeloPadrao.push({ id: product.id, nome: product.nome });
    }
    if (modelo !== BASE_MONITOR_MODEL) {
      survey.mudaramDeModelo.push({ id: product.id, nome: product.nome, modelo });
    }
  }
  survey.classes = [...counts.values()].sort((a, b) => b.monitores - a.monitores);
  return survey;
}

/** Uma linha para o log do seed: "16:9 plano: 997, 16:9 curvo: 339, ...". */
export function formatMonitorSurvey({ classes }: MonitorClassSurvey): string {
  const byClass = new Map<string, number>();
  for (const { proporcao, curvo, monitores } of classes) {
    const label = `${proporcao} ${curvo ? "curvo" : "plano"}`;
    byClass.set(label, (byClass.get(label) ?? 0) + monitores);
  }
  return [...byClass].map(([label, total]) => `${label}: ${total}`).join(", ");
}
