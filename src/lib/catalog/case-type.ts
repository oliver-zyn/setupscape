import { BASE_CASE_MODEL, type CaseModelId } from "../models/case-models";
import type { Product, SpecValue } from "./product";

/*
 * Família do gabinete (T96): tipo, frente e ventoinhas frontais, e o modelo 3D
 * que segue os três. A base não tem campo de frente, de ventoinha nem de
 * panorâmico (docs/CATALOGO_AUDITORIA.md, "Gabinetes"): o tamanho sai do
 * `form_factor` e das placas-mãe aceitas, o resto do nome cru do registro
 * (`metadata.name`), porque o nome do catálogo perde o que vem depois de
 * "with". `bancada` não existe aqui: o importador só aceita torres.
 */

export const CASE_TYPES = [
  "panoramico",
  "compacto",
  "mini_torre",
  "torre_completa",
  "torre_media_malha",
  "torre_media_vidro",
  "torre_media",
] as const;
export type CaseType = (typeof CASE_TYPES)[number];

export const CASE_FRONTS = ["malha", "vidro", "solida", "madeira"] as const;
export type CaseFront = (typeof CASE_FRONTS)[number];

/**
 * Specs que saem só do nome cru. Dois registros com o mesmo nome no catálogo
 * podem diferir nelas porque um descreve mais depois do "with"; por isso não
 * contam na escolha entre repetidos (importer.ts), e o id que fica não muda.
 */
export const CASE_NAME_HINT_SPECS: ReadonlySet<string> = new Set(["frente", "ventoinhas_frontais"]);

/** Mais que isso no nome é o total do gabinete, não só a frente: fica em 4. */
export const MAX_FRONT_FANS = 4;

/** O modelo de cada tipo (STYLE_KIT.md, "Rodada 3c: gabinetes por tipo"). */
const CASE_MODEL: Readonly<Record<CaseType, CaseModelId>> = {
  panoramico: "case_panoramic",
  compacto: "case_compact",
  mini_torre: "case_mini",
  torre_completa: "case_full",
  torre_media_malha: "case_mid_mesh",
  torre_media_vidro: "case_mid_glass",
  torre_media: "pc_case_mid",
};

/** Modelos com `part_fan_1` a `part_fan_3`: o site mostra as N primeiras. */
const FAN_MODELS: ReadonlySet<string> = new Set<CaseModelId>(["case_mid_glass", "case_panoramic", "case_full"]);
const FAN_PARTS = ["part_fan_1", "part_fan_2", "part_fan_3"] as const;

/** Só o `case_mid_mesh` tem as ripas de madeira (`part_front_wood`) sobre a malha. */
const WOOD_MODEL: CaseModelId = "case_mid_mesh";

// --- Pistas no nome -----------------------------------------------------------------

/**
 * Panorâmico (vidro na frente e na lateral, sem coluna no canto) pelo nome ou
 * pela linha de produto. Lista em docs/CATALOGO_AUDITORIA.md, "Panorâmicos".
 * O "360" sozinho não entra: é radiador (Cooler Master Elite 360). O Lian Li
 * O11 Air tem frente de malha e fica de fora. Corsair FRAME 4500X, TRYX Luca
 * e Gigabyte C500 PANORAMIC já trazem "Panoramic" no nome; a Luca entra também
 * como linha.
 */
const PANORAMIC_WORDS = /\bpanoramic\b|\bdual[\s-]chamber\b/i;
const PANORAMIC_LINES: readonly RegExp[] = [
  // Lian Li O11 Dynamic (EVO, XL, Mini), O11D, O11 EVO e O11 Vision.
  /\bO11\s?(?:Dynamic|Vision|EVO|D)\b/i,
  /\bhyte\b.*\bY[467]0\b/i,
  /\bnzxt\b.*\bH9\b/i,
  /\bnzxt\b.*\bH6\s+flow\b/i,
  // Corsair 2500X, 6500X e FRAME 4500X.
  /\b[26]500X\b/i,
  /\bframe\s+4500X\b/i,
  /\bphanteks\b.*\bNV[579]\b/i,
  /\bking\s+95\b/i,
  /\bview\s+380\b/i,
  /\btryx\s+luca\b/i,
];

/**
 * Malha dita no nome: Mesh (mas não "Mesh Side Panel", que é a lateral) e
 * Meshify. Vence até a madeira: "ProArt PA401 Wood Edition ... Mesh".
 */
const MESH_WORDS = /\bmesh(?:ed)?\b(?!\s+side\b)|\bmeshify\b/i;

/** Madeira na frente: Wood, Walnut, Oak, e as linhas da Fractal com frente de madeira. */
const WOOD_FRONT: readonly RegExp[] = [
  /\bwood(?:en)?\b|\bwalnut\b|\boak\b/i,
  /\bfractal\b.*\b(?:north|terra)\b/i,
];

/**
 * Malha pela linha de produto: a Phanteks Eclipse com "A" de Airflow no
 * código (P400A, G360A) e os Lian Li Lancool 207, 216 e III, que nem sempre
 * dizem "Mesh".
 */
const MESH_LINES: readonly RegExp[] = [
  /\bphanteks\b.*\b[PG]\d{3}A\b/i,
  /\blancool\s+(?:207|216|III)\b/i,
];

/**
 * Airflow, Flow e Air como palavra sugerem malha, mas "Solid" no nome desfaz
 * a pista (Fractal Pop Air Solid).
 */
const AIRFLOW_WORDS = /\b(?:air\s?)?flow\b|\bair\b/i;
const SOLID_WORD = /\bsolid\b/i;

/**
 * Vidro na frente, com as ventoinhas à mostra: pelo nome ("Glass Front",
 * "Front Tempered Glass", "Double Tempered Glass" sem "Side" depois) ou por
 * linhas de produto de frente de vidro. Quem tem pista de malha já saiu antes
 * (Corsair 220T RGB Airflow, Deepcool Matrexx 55 Mesh).
 */
const GLASS_FRONT_WORDS =
  /\bglass\s+front\b|\bfront\s+(?:panel\s+)?(?:tempered\s+)?glass\b(?!\s+side\b)|\b(?:dual|double)\s+(?:tempered\s+)?glass\b(?!\s+side\b)/i;
const GLASS_FRONT_LINES: readonly RegExp[] = [
  // Corsair Crystal (280X, 460X, 570X, 680X), 465X, 4000X, 5000X, 7000X e 220T.
  /\bcrystal\s+(?:series\s+)?\d{3}X\b/i,
  /\b(?:465|[457]000)X\b/i,
  /\bcorsair\b.*\b220T\b/i,
  /\bnzxt\b.*\bH(?:510|5|7)\s+elite\b/i,
  /\bmontech\b.*\bX3\s+glass\b/i,
  /\bmatrexx\s+5[05]\b/i,
  /\bdefine\s+s2\s+vision\b/i,
  /\bMB520\b/i,
];

const NO_FANS = /\bfanless\b|\bfans?\s+(?:are\s+)?not\s+included\b|\bwithout\s+fans?\b|\bno\s+fans?\b/i;
/**
 * "3 x 120mm Fans", "4x ARGB Fans", "Four Rainbow LED Fans", "(3 Fan)",
 * "3 ARGB PWM Fans Pre-Installed". Sem "fan" depois, o número é outra coisa
 * ("2 x 420mm radiators", medidas).
 */
const COUNTED_FANS =
  /(?<![\w.])(\d{1,2}|one|two|three|four|five|six|seven|eight)\s*(?:[x×]\s*)?(?:\d{2,3}\s?mm\s+)?(?:pre-?installed\s+)?(?:[a-z+-]+\s+){0,3}fans?\b/gi;
/** A Deepcool escreve as ventoinhas como "3F", "4F" ou "4FS" (Matrexx 55 A-RGB 3F). */
const DEEPCOOL_FANS = /\bdeepcool\b.*\b([1-4])FS?\b/i;
const FAN_WORDS: Readonly<Record<string, number>> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
};

function anyMatch(patterns: readonly RegExp[], text: string): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function hasPanoramicHint(name: string): boolean {
  return PANORAMIC_WORDS.test(name) || anyMatch(PANORAMIC_LINES, name);
}

/**
 * Frente pelo nome: Mesh dito no nome, madeira, malha pela linha ou pelo
 * Airflow, e por fim vidro. Os panorâmicos têm sempre frente de vidro (a
 * madeira do Corsair 2500X Walnut e do View 380 Wood Edition é acabamento).
 * Sem pista, `undefined`: "sólida" seria chute.
 */
export function inferCaseFront(name: string, panoramic = hasPanoramicHint(name)): CaseFront | undefined {
  if (panoramic) return "vidro";
  if (MESH_WORDS.test(name)) return "malha";
  if (anyMatch(WOOD_FRONT, name)) return "madeira";
  if (anyMatch(MESH_LINES, name)) return "malha";
  if (AIRFLOW_WORDS.test(name) && !SOLID_WORD.test(name)) return "malha";
  if (GLASS_FRONT_WORDS.test(name) || anyMatch(GLASS_FRONT_LINES, name)) return "vidro";
  return undefined;
}

function fanNumber(text: string): number {
  return FAN_WORDS[text.toLowerCase()] ?? Number(text);
}

/**
 * Ventoinhas citadas no nome, até 4 (a base não separa frente de trás; vale
 * a maior quantidade citada). "Fanless" e "Fans not included" dão 0; a
 * ventoinha traseira ("120mm Rear Fan") não conta. Sem pista, `undefined`.
 */
export function inferFrontFans(name: string): number | undefined {
  if (NO_FANS.test(name)) return 0;
  const counts = [...name.matchAll(COUNTED_FANS)]
    .filter((match) => !/\brear\b/i.test(match[0]))
    .map((match) => fanNumber(match[1] ?? ""));
  const deepcool = DEEPCOOL_FANS.exec(name)?.[1];
  if (deepcool) counts.push(Number(deepcool));
  const valid = counts.filter((count) => Number.isInteger(count) && count > 0);
  return valid.length > 0 ? Math.min(Math.max(...valid), MAX_FRONT_FANS) : undefined;
}

// --- Tamanho --------------------------------------------------------------------

/** Formatos de placa-mãe do menor ao maior. */
const MOTHERBOARD_SIZES = [
  "Mini-ITX", "Mini DTX", "DTX", "Flex ATX", "Micro ATX", "ATX", "EATX", "XL ATX", "SSI CEB", "SSI EEB",
] as const;
const LARGEST_COMPACT_BOARD = MOTHERBOARD_SIZES.indexOf("DTX");
const LARGEST_MINI_BOARD = MOTHERBOARD_SIZES.indexOf("Micro ATX");

/** Posição do maior formato aceito na lista; nenhum conhecido dá -1. */
function largestBoard(boards: readonly string[]): number {
  return Math.max(-1, ...boards.map((board) => (MOTHERBOARD_SIZES as readonly string[]).indexOf(board.trim())));
}

type SizeType = "compacto" | "mini_torre" | "torre_completa" | "torre_media";

/**
 * Compacto: `Mini ITX Tower` ou placa até Mini-ITX (ou DTX); mini torre: placa
 * até Micro ATX; torre completa: `Full Tower`. Sem placas conhecidas, o
 * começo do `form_factor` decide. "Mini-ITX" no nome não prova nada: muitos
 * nomes listam os formatos aceitos.
 */
function sizeType(formFactor: string, boards: readonly string[]): SizeType {
  if (/\bmini[\s-]?itx\b/i.test(formFactor)) return "compacto";
  const largest = largestBoard(boards);
  if (largest >= 0 && largest <= LARGEST_COMPACT_BOARD) return "compacto";
  if (largest >= 0 && largest <= LARGEST_MINI_BOARD) return "mini_torre";
  if (largest < 0 && /^micro\s?atx\b/i.test(formFactor)) return "mini_torre";
  if (/\bfull\s?tower\b/i.test(formFactor)) return "torre_completa";
  return "torre_media";
}

/** A torre média segue a frente; a de madeira fica `torre_media` (o modelo mostra as ripas). */
function midTowerType(frente: CaseFront | undefined): CaseType {
  if (frente === "malha") return "torre_media_malha";
  if (frente === "vidro") return "torre_media_vidro";
  return "torre_media";
}

export interface CaseClass {
  tipo: CaseType;
  frente?: CaseFront;
  ventoinhas_frontais?: number;
}

/**
 * Tipo, frente e ventoinhas de um gabinete. Ordem: panorâmico pelo nome
 * (antes do tamanho: há panorâmicos Micro ATX e Full Tower), compacto, mini
 * torre, torre completa e, por fim, a torre média pela frente.
 */
export function classifyCase(input: {
  name: string;
  formFactor: string;
  motherboards?: readonly string[];
}): CaseClass {
  const panoramic = hasPanoramicHint(input.name);
  const frente = inferCaseFront(input.name, panoramic);
  const size = sizeType(input.formFactor, input.motherboards ?? []);
  const tipo: CaseType = panoramic ? "panoramico" : size === "torre_media" ? midTowerType(frente) : size;
  const fans = inferFrontFans(input.name);
  const result: CaseClass = { tipo };
  if (frente) result.frente = frente;
  if (fans !== undefined) result.ventoinhas_frontais = fans;
  return result;
}

// --- Modelo 3D e partes ------------------------------------------------------------

/**
 * O modelo do tipo. Uma torre média de madeira sem outra pista usa o
 * `case_mid_mesh`, o único com as ripas de madeira.
 */
export function caseModelId(tipo: CaseType, frente?: CaseFront): CaseModelId {
  return tipo === "torre_media" && frente === "madeira" ? WOOD_MODEL : CASE_MODEL[tipo];
}

type Parts = Record<string, boolean>;

/**
 * Partes visíveis: a lateral de vidro como antes; nos modelos com ventoinhas,
 * as N primeiras (até 3; sem quantidade, as 3); no de malha, a madeira só na
 * frente de madeira (parte sem valor aparece no site, então vai `false`).
 */
export function caseParts(
  modelId: string | null,
  options: { glass?: boolean; frente?: CaseFront; ventoinhas?: number },
): Parts {
  const parts: Parts = {};
  if (options.glass !== undefined) parts.part_glass_panel = options.glass;
  if (modelId === WOOD_MODEL) parts.part_front_wood = options.frente === "madeira";
  if (modelId !== null && FAN_MODELS.has(modelId)) {
    const visible = Math.min(options.ventoinhas ?? FAN_PARTS.length, FAN_PARTS.length);
    FAN_PARTS.forEach((part, index) => {
      parts[part] = index < visible;
    });
  }
  return parts;
}

export function caseModelFields(fields: CaseClass & { glass: boolean }): {
  modelo_3d_id: CaseModelId;
  partes: Parts;
} {
  const modelo_3d_id = caseModelId(fields.tipo, fields.frente);
  const partes = caseParts(modelo_3d_id, {
    glass: fields.glass,
    frente: fields.frente,
    ventoinhas: fields.ventoinhas_frontais,
  });
  return { modelo_3d_id, partes };
}

// --- Leitura das specs e correção --------------------------------------------------

type Specs = Readonly<Record<string, SpecValue | null>>;

export function isCaseType(value: unknown): value is CaseType {
  return typeof value === "string" && (CASE_TYPES as readonly string[]).includes(value);
}

export function isCaseFront(value: unknown): value is CaseFront {
  return typeof value === "string" && (CASE_FRONTS as readonly string[]).includes(value);
}

function isFanCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_FRONT_FANS;
}

/** Tipo, frente e ventoinhas gravados na peça; tipo ausente ou inválido é `torre_media`. */
export function caseClassOf(specs: Specs): CaseClass {
  const result: CaseClass = { tipo: isCaseType(specs.tipo) ? specs.tipo : "torre_media" };
  if (isCaseFront(specs.frente)) result.frente = specs.frente;
  if (isFanCount(specs.ventoinhas_frontais)) result.ventoinhas_frontais = specs.ventoinhas_frontais;
  return result;
}

const CLASS_SPECS = {
  tipo: { valid: isCaseType, expected: CASE_TYPES.join(", ") },
  frente: { valid: (value: unknown) => value === null || isCaseFront(value), expected: `${CASE_FRONTS.join(", ")} ou null` },
  ventoinhas_frontais: {
    valid: (value: unknown) => value === null || isFanCount(value),
    expected: `um inteiro de 0 a ${MAX_FRONT_FANS} ou null`,
  },
} as const;

type ClassSpec = keyof typeof CLASS_SPECS;

interface CaseTypeOverride {
  specs?: Specs;
  modelo_3d_id?: string | null;
  params_3d?: unknown;
}

/**
 * Correção de `specs.tipo`, `specs.frente` ou `specs.ventoinhas_frontais`
 * num gabinete (as specs já mescladas na peça): o `modelo_3d_id` e as partes
 * passam a seguir a classe nova, a não ser que a própria correção os traga.
 * A lateral de vidro continua a da peça. `tipo` precisa ser da lista;
 * `frente` e `ventoinhas_frontais` aceitam `null`, que tira a spec.
 */
export function applyCaseTypeOverride(product: Product, override: CaseTypeOverride): Product {
  const specs = override.specs;
  if (product.categoria !== "pc_case" || !specs) return product;
  const corrected = (Object.keys(CLASS_SPECS) as ClassSpec[]).filter((key) => Object.hasOwn(specs, key));
  if (corrected.length === 0) return product;
  for (const key of corrected) {
    const { valid, expected } = CLASS_SPECS[key];
    if (!valid(specs[key])) {
      throw new Error(`${key} de gabinete inválido "${String(specs[key])}": use ${expected}`);
    }
  }
  const fields = caseClassOf(product.specs);
  const modelo_3d_id =
    override.modelo_3d_id === undefined ? caseModelId(fields.tipo, fields.frente) : product.modelo_3d_id;
  if (override.params_3d !== undefined) return { ...product, modelo_3d_id };
  const partes = caseParts(modelo_3d_id, {
    glass: product.params_3d.partes?.part_glass_panel,
    frente: fields.frente,
    ventoinhas: fields.ventoinhas_frontais,
  });
  return { ...product, modelo_3d_id, params_3d: { ...product.params_3d, partes } };
}

// --- Varredura ----------------------------------------------------------------------

type Listed = Pick<Product, "id" | "nome">;

export interface CaseTypeRow {
  tipo: string;
  frente: string;
  modelo: string;
  gabinetes: number;
}

export interface CaseTypeSurvey {
  /** Contagem por tipo, frente e modelo, da maior para a menor. */
  classes: CaseTypeRow[];
  /** Quantos gabinetes por número de ventoinhas no nome ("sem dado" sem pista). */
  ventoinhas: Record<string, number>;
  /** Torres médias sem nenhuma pista de frente: ficaram no `pc_case_mid` (`BASE_CASE_MODEL`). */
  semPista: Listed[];
  /** Gabinetes fora do modelo único de antes (`pc_case_mid`). */
  mudaramDeModelo: Array<Listed & { modelo: string }>;
}

const NO_DATA = "(sem dado)";

/** Varredura dos gabinetes: classes, ventoinhas, os que ficaram sem pista e os que trocaram de modelo. */
export function surveyCaseTypes(products: readonly Product[]): CaseTypeSurvey {
  const counts = new Map<string, CaseTypeRow>();
  const survey: CaseTypeSurvey = { classes: [], ventoinhas: {}, semPista: [], mudaramDeModelo: [] };
  for (const product of products) {
    if (product.categoria !== "pc_case") continue;
    const tipo = isCaseType(product.specs.tipo) ? product.specs.tipo : NO_DATA;
    const frente = isCaseFront(product.specs.frente) ? product.specs.frente : NO_DATA;
    const modelo = product.modelo_3d_id ?? "(sem modelo)";
    const key = `${tipo}|${frente}|${modelo}`;
    const row = counts.get(key) ?? { tipo, frente, modelo, gabinetes: 0 };
    row.gabinetes += 1;
    counts.set(key, row);

    const fans = isFanCount(product.specs.ventoinhas_frontais) ? String(product.specs.ventoinhas_frontais) : NO_DATA;
    survey.ventoinhas[fans] = (survey.ventoinhas[fans] ?? 0) + 1;
    if (tipo === "torre_media" && frente === NO_DATA) survey.semPista.push({ id: product.id, nome: product.nome });
    if (modelo !== BASE_CASE_MODEL) {
      survey.mudaramDeModelo.push({ id: product.id, nome: product.nome, modelo });
    }
  }
  survey.classes = [...counts.values()].sort((a, b) => b.gabinetes - a.gabinetes);
  return survey;
}

/** Uma linha para o log do seed: "panoramico: 113, compacto: 303, ...". */
export function formatCaseSurvey({ classes }: CaseTypeSurvey): string {
  const byType = new Map<string, number>();
  for (const { tipo, gabinetes } of classes) byType.set(tipo, (byType.get(tipo) ?? 0) + gabinetes);
  const ordered = [...CASE_TYPES, NO_DATA].filter((tipo) => byType.has(tipo));
  return ordered.map((tipo) => `${tipo}: ${byType.get(tipo)}`).join(", ");
}
