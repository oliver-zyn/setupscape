import * as z from "zod";
import { CASE_NAME_HINT_SPECS } from "./case-type";
import { IMPORTED_CATEGORY_IDS, type ImportedCategoryId } from "./categories";
import { mapRecord } from "./mappers";
import { OPENDB_COMMIT_SHORT, OPENDB_LICENSE } from "./opendb";
import type { OverridesResult } from "./overrides";
import type { CatalogFile, Product } from "./product";
import { labelVariants, nameKey } from "./variants";

/**
 * Um arquivo da base: o conteúdo em texto ou, se passou do limite de tamanho,
 * só o aviso (o arquivo nem é lido).
 */
export type RawSource = { name: string; text: string } | { name: string; oversized: true };

export interface CategoryReport {
  lidos: number;
  importados: number;
  filtrados: Record<string, number>;
  invalidos: Record<string, number>;
}

export const DUPLICATE_NAME_REASON = "nome repetido";
const INVALID_JSON_REASON = "JSON inválido";
export const OVERSIZED_REASON = "arquivo acima do limite de tamanho";

export const GENERATED_FILE_NOTE =
  `Gerado por npm run seed:catalog a partir da buildcores-open-db (commit ${OPENDB_COMMIT_SHORT}), ` +
  `sob a licença ${OPENDB_LICENSE.name} (${OPENDB_LICENSE.url}). ` +
  "Não edite à mão: o seed sobrescreve este arquivo. " +
  "Correções vão em overrides.json e peças novas em manual.json.";

function count(counter: Record<string, number>, reason: string): void {
  counter[reason] = (counter[reason] ?? 0) + 1;
}

export function total(counter: Readonly<Record<string, number>>): number {
  return Object.values(counter).reduce((sum, value) => sum + value, 0);
}

/** Um valor por categoria importada, na ordem de IMPORTED_CATEGORY_IDS. */
export function byCategory<T>(build: (category: ImportedCategoryId) => T): Record<ImportedCategoryId, T> {
  return Object.fromEntries(
    IMPORTED_CATEGORY_IDS.map((category) => [category, build(category)]),
  ) as Record<ImportedCategoryId, T>;
}

/** Specs que contam na escolha entre repetidos: as pistas do nome cru do gabinete não contam. */
function specCount(product: Product): number {
  return Object.keys(product.specs).filter((key) => !CASE_NAME_HINT_SPECS.has(key)).length;
}

function preferred(a: Product, b: Product): Product {
  const specsA = specCount(a);
  const specsB = specCount(b);
  if (specsA !== specsB) return specsA > specsB ? a : b;
  return a.id < b.id ? a : b;
}

/**
 * Mantém uma peça por nome (sem diferenciar maiúsculas): a com mais specs
 * (sem contar as pistas do nome cru do gabinete) e, no empate, a de menor id.
 * Assim o resultado não depende da ordem de leitura.
 */
export function dedupeByName(products: readonly Product[]): {
  products: Product[];
  removed: number;
} {
  const byName = new Map<string, Product>();
  for (const product of products) {
    const current = byName.get(nameKey(product));
    byName.set(nameKey(product), current ? preferred(current, product) : product);
  }
  return { products: [...byName.values()], removed: products.length - byName.size };
}

function parseSource(source: RawSource): { data: unknown } | { reason: string } {
  if ("oversized" in source) return { reason: OVERSIZED_REASON };
  try {
    return { data: JSON.parse(source.text) };
  } catch {
    return { reason: INVALID_JSON_REASON };
  }
}

/**
 * Lê, valida, filtra e converte os registros de uma categoria. Variantes com o
 * mesmo nome ganham o diferencial no nome antes de juntar os repetidos.
 */
export function importCategory(
  category: ImportedCategoryId,
  sources: Iterable<RawSource>,
): { products: Product[]; report: CategoryReport } {
  const report: CategoryReport = { lidos: 0, importados: 0, filtrados: {}, invalidos: {} };
  const mapped: Product[] = [];

  for (const source of sources) {
    report.lidos += 1;
    const parsed = parseSource(source);
    if ("reason" in parsed) {
      count(report.invalidos, parsed.reason);
      continue;
    }
    const result = mapRecord(category, parsed.data);
    if (result.kind === "ok") mapped.push(result.product);
    else count(result.kind === "filtered" ? report.filtrados : report.invalidos, result.reason);
  }

  const { products, removed } = dedupeByName(labelVariants(category, mapped));
  if (removed > 0) report.filtrados[DUPLICATE_NAME_REASON] = removed;
  report.importados = products.length;
  return { products: sortProducts(products), report };
}

const nameCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Ordem estável por nome e, no empate, por id. */
export function sortProducts(products: readonly Product[]): Product[] {
  return [...products].sort(
    (a, b) => nameCollator.compare(a.nome, b.nome) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * Serializa um arquivo do catálogo com uma peça por linha: fica menor que o
 * JSON indentado e cada correção vira uma linha no diff.
 */
export function serializeCatalogFile(file: CatalogFile): string {
  const lines = file.produtos.map((product) => `    ${JSON.stringify(product)}`);
  const header = file._leia_me === undefined ? "" : `  "_leia_me": ${JSON.stringify(file._leia_me)},\n`;
  const body = lines.length > 0 ? `[\n${lines.join(",\n")}\n  ]` : "[]";
  return `{\n${header}  "produtos": ${body}\n}\n`;
}

const CountsSchema = z.strictObject({
  lidos: z.number().int().nonnegative(),
  importados: z.number().int().nonnegative(),
  filtrados: z.number().int().nonnegative(),
  invalidos: z.number().int().nonnegative(),
  corrigidos: z.number().int().nonnegative(),
  excluidos: z.number().int().nonnegative(),
  motivos_filtro: z.record(z.string(), z.number().int().positive()),
  motivos_invalido: z.record(z.string(), z.number().int().positive()),
});

type CategoryCounts = z.infer<typeof CountsSchema>;

/**
 * Contagens de source.json. `imported` são as peças antes dos overrides; as
 * excluídas por override saem de `importados`, então em cada categoria
 * lidos = importados + filtrados + inválidos + excluídos.
 */
export function buildCounts(
  reports: Readonly<Record<ImportedCategoryId, CategoryReport>>,
  imported: readonly Product[],
  overrides: Pick<OverridesResult, "applied" | "excluded">,
): Record<ImportedCategoryId, CategoryCounts> {
  return byCategory((category) => {
    const report = reports[category];
    const ids = new Set(imported.filter((p) => p.categoria === category).map((p) => p.id));
    const excluidos = overrides.excluded.filter((id) => ids.has(id)).length;
    return {
      lidos: report.lidos,
      importados: report.importados - excluidos,
      filtrados: total(report.filtrados),
      invalidos: total(report.invalidos),
      corrigidos: overrides.applied.filter((id) => ids.has(id)).length,
      excluidos,
      motivos_filtro: report.filtrados,
      motivos_invalido: report.invalidos,
    };
  });
}

/** Formato de `data/catalog/source.json`, a ficha da importação. */
export const CatalogSourceSchema = z.strictObject({
  repositorio: z.url(),
  commit: z.string().regex(/^[0-9a-f]{40}$/),
  data_commit: z.iso.date(),
  licenca: z.strictObject({ nome: z.string(), url: z.url() }),
  atribuicao: z.string(),
  importado_em: z.iso.date(),
  mudancas: z.array(z.string()),
  filtros: z.record(z.enum(IMPORTED_CATEGORY_IDS), z.string()),
  contagens: z.record(z.enum(IMPORTED_CATEGORY_IDS), CountsSchema),
});

export type CatalogSource = z.infer<typeof CatalogSourceSchema>;
