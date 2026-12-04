import type { Product, SpecValue } from "./product";

/**
 * Tipo da cadeira, gravado em `specs.tipo`, que escolhe o modelo 3D: a gamer
 * (encosto alto de corrida) usa `chair_gaming`; a ergonômica ou de escritório
 * (encosto de malha), `chair_ergonomic`. A base não tem campo de tipo: só
 * nome, fabricante, série e variante, e a série e a variante repetem o nome.
 * Por isso o tipo sai do nome.
 */
export const CHAIR_TYPES = ["gamer", "ergonomica"] as const;
export type ChairType = (typeof CHAIR_TYPES)[number];

export type ChairModelId = "chair_gaming" | "chair_ergonomic";

const CHAIR_MODEL: Readonly<Record<ChairType, ChairModelId>> = {
  gamer: "chair_gaming",
  ergonomica: "chair_ergonomic",
};

/**
 * Quem ficou sem tipo usa o modelo gamer, como na rodada 1: a maioria das
 * cadeiras sem pista é de marca gamer (GTPLAYER) e nada muda para elas. Fica
 * sem `specs.tipo`, para a varredura achar e alguém corrigir.
 */
export const UNCLASSIFIED_CHAIR_TYPE: ChairType = "gamer";

type Rule = (text: string) => ChairType | undefined;

/** Tipo fixo quando o padrão aparece. */
function term(pattern: RegExp, type: ChairType): Rule {
  return (text) => (pattern.test(text) ? type : undefined);
}

/**
 * Regras pelo nome; vale a primeira que achar algo. O texto chega em
 * minúsculas. A gamer vem antes: "Mesh Gaming Chair" (ThunderX3 CORE Mesh) e
 * "Ergonomic Gaming Chair" são cadeiras de corrida.
 */
const NAME_RULES: readonly Rule[] = [
  // "Gaming Chair", "cadeira gamer", "Racing", "Racer", "e-Sports".
  term(/\bgam(?:ing|ers?)\b|\brac(?:ing|er)\b|\be-?sports?\b/, "gamer"),
  // "Ergonomic", "ergonômica", "Ergo12", "Office", "escritório", "Task chair".
  term(/\bergo(?:n[oô]mic|\d|\b)|\boffice\b|\bescrit[oó]rio\b|\btask\s+chair\b/, "ergonomica"),
];

/**
 * Linhas de produto conhecidas cujo nome não diz o tipo. Só valem para quem
 * as regras do nome deixaram sem tipo.
 */
const PRODUCT_LINE_RULES: readonly Rule[] = [
  // Razer Iskur (V2, V2 X, NewGen): o nome nem sempre traz "Gaming".
  term(/\biskur\b/, "gamer"),
  term(/\bblacklyte\s+kraken\b/, "gamer"),
  // Séries gamer da GTPLAYER: Ace, Footrest (com apoio para os pés), Music
  // (com caixas de som), Pro e a edição Wrath of the Lich King.
  term(/\bgtplayer\b.*\b(?:ace|footrest|music|pro)\s+series\b|\bgtplayer\b.*\blich\s+king\b/, "gamer"),
  // Fractal Refine: encosto de escritório também no tecido e no Alcantara.
  term(/\bfractal\s+refine\b/, "ergonomica"),
];

/**
 * As pistas mais fracas, depois da linha de produto: encosto de malha e
 * cadeira giratória ou de reunião costumam ser de escritório.
 */
const WEAK_RULES: readonly Rule[] = [term(/\bmesh\b|\bswivel\b|\bconference\b/, "ergonomica")];

function firstMatch(rules: readonly Rule[], text: string): ChairType | undefined {
  const lower = text.toLowerCase();
  for (const rule of rules) {
    const type = rule(lower);
    if (type) return type;
  }
  return undefined;
}

/** Tipo pelo nome, depois pela linha de produto e por fim pelas pistas fracas. Sem pista, `null`. */
export function inferChairType(name: string): ChairType | null {
  return (
    firstMatch(NAME_RULES, name) ??
    firstMatch(PRODUCT_LINE_RULES, name) ??
    firstMatch(WEAK_RULES, name) ??
    null
  );
}

export function isChairType(value: unknown): value is ChairType {
  return typeof value === "string" && (CHAIR_TYPES as readonly string[]).includes(value);
}

export function chairModelId(type: ChairType): ChairModelId {
  return CHAIR_MODEL[type];
}

/** Specs e modelo de um tipo; sem tipo, o modelo gamer sem `specs.tipo`. */
export function chairTypeFields(type: ChairType | null): {
  specs: { tipo?: ChairType };
  modelo_3d_id: ChairModelId;
} {
  if (type === null) return { specs: {}, modelo_3d_id: chairModelId(UNCLASSIFIED_CHAIR_TYPE) };
  return { specs: { tipo: type }, modelo_3d_id: chairModelId(type) };
}

/** Tipo gravado na peça, ou `null` se ela ficou sem tipo. */
export function chairTypeOf(specs: Readonly<Record<string, SpecValue>>): ChairType | null {
  const value = specs.tipo;
  return isChairType(value) ? value : null;
}

interface ChairTypeOverride {
  specs?: Readonly<Record<string, SpecValue | null>>;
  modelo_3d_id?: string | null;
}

/**
 * Correção de `specs.tipo` numa cadeira: o `modelo_3d_id` passa a seguir o
 * tipo novo, a não ser que a própria correção o traga. `tipo: null` deixa a
 * peça sem tipo (modelo gamer). Tipo fora da lista é erro.
 */
export function applyChairTypeOverride(product: Product, override: ChairTypeOverride): Product {
  const specs = override.specs;
  if (product.categoria !== "chair" || !specs || !Object.hasOwn(specs, "tipo")) return product;
  const type = specs.tipo;
  if (type !== null && !isChairType(type)) {
    throw new Error(`tipo de cadeira inválido "${String(type)}": use ${CHAIR_TYPES.join(", ")} ou null`);
  }
  const modelo_3d_id =
    override.modelo_3d_id === undefined
      ? chairModelId(type ?? UNCLASSIFIED_CHAIR_TYPE)
      : product.modelo_3d_id;
  return { ...product, modelo_3d_id };
}

export interface ChairTypeSurvey {
  porTipo: Record<ChairType, number>;
  semTipo: Array<Pick<Product, "id" | "nome">>;
}

/** Varredura das cadeiras: quantas por tipo e quais ficaram sem tipo. */
export function surveyChairTypes(products: readonly Product[]): ChairTypeSurvey {
  const survey: ChairTypeSurvey = { porTipo: { gamer: 0, ergonomica: 0 }, semTipo: [] };
  for (const product of products) {
    if (product.categoria !== "chair") continue;
    const type = chairTypeOf(product.specs);
    if (type) survey.porTipo[type] += 1;
    else survey.semTipo.push({ id: product.id, nome: product.nome });
  }
  return survey;
}

/** Uma linha para o log do seed: "gamer: 90, ergonomica: 60, sem tipo: 40". */
export function formatChairSurvey({ porTipo, semTipo }: ChairTypeSurvey): string {
  const counts = CHAIR_TYPES.map((type) => `${type}: ${porTipo[type]}`);
  return [...counts, `sem tipo: ${semTipo.length}`].join(", ");
}
