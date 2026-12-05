/**
 * Auditoria do catálogo de monitores e gabinetes (T93): lê a base crua em
 * .data/opendb (commit fixo) e o catálogo importado em data/catalog e
 * escreve docs/CATALOGO_AUDITORIA.md. Só lê: não muda a base, o catálogo
 * nem o importador. A saída é determinística (ordem estável, sem data além
 * da do commit da base).
 *
 * Uso: npx tsx scripts/catalog-audit.ts
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  type AuditedNameCategory,
  CASE_NAME_HINTS,
  type FieldStat,
  type NameHint,
  type NameIssueKind,
  PANORAMIC_LINES,
  type RawRecord,
  SIDE_PANEL_GROUPS,
  SIZE_BANDS,
  type ScoredName,
  ULTRAWIDE_WORD,
  compareText,
  countValues,
  describeIssues,
  fanMention,
  hasCodeToken,
  hasHintGroup,
  hasPanoramicHint,
  isRecord,
  issueLabel,
  largestMotherboard,
  leadingLineWord,
  numberAt,
  quantile,
  rankConfusingNames,
  scoreName,
  sidePanelGroup,
  sizeBand,
  surveyFields,
  textAt,
  textListAt,
  topCounts,
  valueAt,
} from "../src/lib/catalog/audit";
import type { ImportedCategoryId } from "../src/lib/catalog/categories";
import { CATALOG_DIR, MAX_RECORD_BYTES, importedFileName } from "../src/lib/catalog/files";
import {
  ASPECT_CLASSES,
  type AspectClass,
  CURVED_HINTS,
  type CurvedHint,
  FLAT_WORD,
  aspectClass,
  aspectClassOfRatio,
  curLookalikes,
  curvedHints,
  parseDeclaredRatio,
  radiusLookalikes,
} from "../src/lib/catalog/monitor-class";
import { nameTokens } from "../src/lib/catalog/name-tokens";
import {
  OPENDB_COMMIT,
  OPENDB_COMMIT_DATE,
  OPENDB_COMMIT_SHORT,
  OPENDB_FOLDER_BY_CATEGORY,
} from "../src/lib/catalog/opendb";
import { CatalogFileSchema, type Product, UUID_PATTERN } from "../src/lib/catalog/product";
import { checkoutProblem } from "./opendb-checkout";
import { PROJECT_ROOT, opendbDir } from "./paths";

const OUTPUT = path.join(PROJECT_ROOT, "docs", "CATALOGO_AUDITORIA.md");
const SAMPLE_SIZE = 30;
const SAMPLE_PER_BRAND = 6;
const TOP_SERIES = 40;
const TOP_VALUES = 15;
const MISSING = "(sem dado)";
const NO_RESOLUTION = "(sem resolução)";
const ULTRAWIDE: readonly string[] = ["21:9", "32:9"];

// --- Leitura --------------------------------------------------------------------

interface Joined {
  produto: Product;
  registro: RawRecord;
}

interface CategoryData {
  base: RawRecord[];
  catalogo: Joined[];
  ilegiveis: number;
  semRegistro: number;
}

function isRecordFileName(name: string): boolean {
  return name.endsWith(".json") && UUID_PATTERN.test(name.slice(0, -".json".length));
}

/** Registro da base como dado: JSON.parse e nada mais; arquivo grande ou ilegível fica de fora. */
function parseRecord(file: string): RawRecord | undefined {
  if (statSync(file).size > MAX_RECORD_BYTES) return undefined;
  try {
    const data: unknown = JSON.parse(readFileSync(file, "utf8"));
    return isRecord(data) ? data : undefined;
  } catch {
    return undefined;
  }
}

function readBase(category: ImportedCategoryId): { registros: RawRecord[]; ilegiveis: number } {
  const dir = path.join(opendbDir(PROJECT_ROOT), "open-db", OPENDB_FOLDER_BY_CATEGORY[category]);
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && isRecordFileName(entry.name))
    .map((entry) => entry.name)
    .sort(compareText);
  const registros: RawRecord[] = [];
  let ilegiveis = 0;
  for (const name of names) {
    const record = parseRecord(path.join(dir, name));
    if (record) registros.push(record);
    else ilegiveis += 1;
  }
  return { registros, ilegiveis };
}

function readCatalog(category: ImportedCategoryId): Product[] {
  const file = path.join(PROJECT_ROOT, CATALOG_DIR, importedFileName(category));
  return CatalogFileSchema.parse(JSON.parse(readFileSync(file, "utf8"))).produtos;
}

function loadCategory(category: ImportedCategoryId): CategoryData {
  const { registros, ilegiveis } = readBase(category);
  const byId = new Map<string, RawRecord>();
  for (const record of registros) {
    const id = textAt(record, "opendb_id")?.toLowerCase();
    if (id) byId.set(id, record);
  }
  const catalogo: Joined[] = [];
  let semRegistro = 0;
  for (const produto of readCatalog(category)) {
    const registro = byId.get(produto.id);
    if (registro) catalogo.push({ produto, registro });
    else semRegistro += 1;
  }
  return { base: registros, catalogo, ilegiveis, semRegistro };
}

// --- Markdown -------------------------------------------------------------------

function formatInt(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatDecimal(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function percent(part: number, total: number): string {
  return total === 0 ? "—" : `${formatDecimal((100 * part) / total)}%`;
}

function countCell(part: number, total: number): string {
  return `${formatInt(part)} (${percent(part, total)})`;
}

/** Texto de terceiros numa célula: sem quebra de linha e sem caracteres de marcação. */
function cell(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[\\|*_`<>[\]]/g, "\\$&");
}

/** Nome de campo em código: dentro de crase a barra invertida não escapa nada. */
function code(text: string): string {
  return `\`${text.replace(/[`|\s]/g, "")}\``;
}

function table(header: readonly string[], rows: ReadonlyArray<readonly string[]>): string[] {
  return [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
    "",
  ];
}

function list(items: readonly string[]): string[] {
  return [...items.map((item) => `- ${item}`), ""];
}

function counted(entries: ReadonlyArray<[string, number]>): string {
  return entries.length > 0
    ? entries.map(([value, n]) => `${cell(value)} (${formatInt(n)})`).join(", ")
    : "nenhum";
}

// --- Populações e distribuições -------------------------------------------------

interface Populations<T> {
  base: readonly T[];
  catalogo: readonly T[];
}

function recordsOf(data: CategoryData): Populations<RawRecord> {
  return { base: data.base, catalogo: data.catalogo.map(({ registro }) => registro) };
}

function hiddenNote(hidden: number): string[] {
  if (hidden <= 0) return [];
  const text = hidden === 1 ? "1 valor menos comum não aparece" : `${formatInt(hidden)} valores menos comuns não aparecem`;
  return [`(${text}.)`, ""];
}

/** Tabela "valor | base | catálogo", do mais comum na base para o menos comum. */
function distribution(
  header: string,
  pops: Populations<RawRecord>,
  values: (record: RawRecord) => readonly string[],
  limit = Number.POSITIVE_INFINITY,
): string[] {
  const base = countValues(pops.base.flatMap(values));
  const catalogo = countValues(pops.catalogo.flatMap(values));
  const keys = topCounts(base).map(([key]) => key);
  for (const [key] of topCounts(catalogo)) if (!base.has(key)) keys.push(key);
  const shown = keys.slice(0, limit);
  const rows = shown.map((key) => [
    cell(key),
    countCell(base.get(key) ?? 0, pops.base.length),
    countCell(catalogo.get(key) ?? 0, pops.catalogo.length),
  ]);
  return [...table([header, "Base", "Catálogo"], rows), ...hiddenNote(keys.length - shown.length)];
}

function textOrMissing(record: RawRecord, field: string): string[] {
  return [textAt(record, field) ?? MISSING];
}

function listOrMissing(record: RawRecord, field: string): string[] {
  const values = textListAt(record, field);
  return values.length > 0 ? values : [MISSING];
}

/** Linhas × colunas de contagem, linhas da mais comum para a menos comum. */
function crossTable(
  rowHeader: string,
  pairs: ReadonlyArray<readonly [string, string]>,
  columns: readonly string[],
): string[] {
  const rowTotals = countValues(pairs.map(([row]) => row));
  const cells = countValues(pairs.map(([row, column]) => `${row}\u0000${column}`));
  const rows = topCounts(rowTotals).map(([row, total]) => [
    cell(row),
    formatInt(total),
    ...columns.map((column) => formatInt(cells.get(`${row}\u0000${column}`) ?? 0)),
  ]);
  return table([rowHeader, "Total", ...columns.map(cell)], rows);
}

function countWhere<T>(items: readonly T[], test: (item: T) => boolean): number {
  return items.filter(test).length;
}

// --- Campos ---------------------------------------------------------------------

interface Highlight {
  pista: string;
  campos: readonly string[];
  /** Procura chaves pelo nome quando a pista não tem campo conhecido. */
  busca?: { padrao: RegExp; descricao: string };
}

function fieldMap(stats: readonly FieldStat[]): Map<string, FieldStat> {
  return new Map(stats.map((stat) => [stat.campo, stat]));
}

function highlightRows(
  highlights: readonly Highlight[],
  base: Map<string, FieldStat>,
  catalogo: Map<string, FieldStat>,
  totals: { base: number; catalogo: number },
): string[][] {
  return highlights.flatMap(({ pista, campos, busca }) => {
    const found = busca ? [...base.keys()].filter((campo) => busca.padrao.test(campo)) : [];
    const fields = [...campos, ...found];
    if (fields.length === 0) {
      const searched = busca?.descricao ?? "o nome da pista";
      return [[pista, `nenhum campo (procurei chaves com ${searched})`, "—", "—"]];
    }
    return fields.map((campo, index) => [
      index === 0 ? pista : "",
      code(campo),
      countCell(base.get(campo)?.comValor ?? 0, totals.base),
      countCell(catalogo.get(campo)?.comValor ?? 0, totals.catalogo),
    ]);
  });
}

function catalogSpecsLine(data: CategoryData): string[] {
  const total = data.catalogo.length;
  const keys = countValues(data.catalogo.flatMap(({ produto }) => Object.keys(produto.specs)));
  const parts = [...keys]
    .sort((a, b) => compareText(a[0], b[0]))
    .map(([key, n]) => `${code(key)} ${percent(n, total)}`);
  return [`O que o catálogo guarda em \`specs\` hoje: ${parts.join(", ")}.`, ""];
}

function fieldSection(title: string, highlights: readonly Highlight[], data: CategoryData): string[] {
  const pops = recordsOf(data);
  const totals = { base: pops.base.length, catalogo: pops.catalogo.length };
  const base = fieldMap(surveyFields(pops.base));
  const catalogo = fieldMap(surveyFields(pops.catalogo));
  const allFields = [...new Set([...base.keys(), ...catalogo.keys()])].sort(compareText);
  const allRows = allFields.map((campo) => {
    const zeros = base.get(campo)?.zeros ?? 0;
    return [
      code(campo),
      (base.get(campo) ?? catalogo.get(campo))?.tipos.join(", ") ?? "",
      countCell(base.get(campo)?.comValor ?? 0, totals.base),
      countCell(catalogo.get(campo)?.comValor ?? 0, totals.catalogo),
      zeros > 0 ? formatInt(zeros) : "",
    ];
  });
  return [
    `### ${title}: campos em destaque`,
    "",
    ...table(
      ["Pista", "Campo", "Base: com valor", "Catálogo: com valor"],
      highlightRows(highlights, base, catalogo, totals),
    ),
    `### ${title}: todos os campos`,
    "",
    ...table(["Campo", "Tipos", "Base: com valor", "Catálogo: com valor", "Zeros (base)"], allRows),
    ...catalogSpecsLine(data),
  ];
}

// --- Gabinetes ------------------------------------------------------------------

const CASE_HIGHLIGHTS: readonly Highlight[] = [
  { pista: "Tipo", campos: ["form_factor"] },
  { pista: "Formatos de placa-mãe", campos: ["supported_motherboard_form_factors"] },
  { pista: "Lateral", campos: ["side_panel", "has_transparent_side_panel"] },
  { pista: "Cor", campos: ["color", "metadata.manufacturer_color", "metadata.variant"] },
  { pista: "Iluminação", campos: ["lighting"] },
  { pista: "Ventoinhas", campos: [], busca: { padrao: /fan|vent|blower/i, descricao: "fan, vent ou blower" } },
  {
    pista: "Frente",
    campos: [],
    busca: { padrao: /front(?!_panel_usb|_usb)/i, descricao: "front, fora as portas USB da frente" },
  },
  {
    pista: "Dimensões",
    campos: ["dimensions", "dimensions_mm.height", "max_video_card_length", "max_cpu_cooler_height"],
  },
  { pista: "Volume", campos: ["volume"] },
  { pista: "Série", campos: ["metadata.series"] },
];

function formFactor(record: RawRecord): string {
  return textAt(record, "form_factor") ?? MISSING;
}

function rawName(record: RawRecord): string {
  return textAt(record, "metadata.name") ?? "";
}

function largestBoard(record: RawRecord): string {
  return largestMotherboard(textListAt(record, "supported_motherboard_form_factors")) ?? MISSING;
}

function casePanelSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  const transparent = (record: RawRecord): string[] => {
    const value = valueAt(record, "has_transparent_side_panel");
    return [typeof value === "boolean" ? (value ? "sim" : "não") : MISSING];
  };
  const pairs = pops.catalogo.map(
    (record) => [formFactor(record), sidePanelGroup(textAt(record, "side_panel"))] as const,
  );
  return [
    "### Gabinetes por tipo (`form_factor`)",
    "",
    "O importador só aceita torres (`Tower` no formato, sem `Slim`): HTPC, desktop e bancada ficam fora do catálogo.",
    "",
    ...distribution("form_factor", pops, (record) => [formFactor(record)]),
    "### Gabinetes por lateral",
    "",
    ...distribution("side_panel", pops, (record) => textOrMissing(record, "side_panel")),
    ...distribution("has_transparent_side_panel", pops, transparent),
    "Catálogo: tipo × lateral agrupada.",
    "",
    ...crossTable("form_factor", pairs, SIDE_PANEL_GROUPS),
  ];
}

function motherboardSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  const pairs = pops.catalogo.map((record) => [formFactor(record), largestBoard(record)] as const);
  return [
    "### Formatos de placa-mãe",
    "",
    "Cada gabinete conta uma vez em cada formato que aceita.",
    "",
    ...distribution("Formato aceito", pops, (record) =>
      listOrMissing(record, "supported_motherboard_form_factors"),
    ),
    "Maior formato aceito (o que separa compacto, mini torre e torre):",
    "",
    ...distribution("Maior formato", pops, (record) => [largestBoard(record)]),
    "Catálogo: tipo × maior formato aceito.",
    "",
    ...crossTable("form_factor", pairs, ["Mini-ITX", "Micro ATX", "ATX", "EATX", "SSI EEB"]),
  ];
}

function colorSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  return [
    "### Cor e iluminação",
    "",
    ...distribution("color", pops, (record) => listOrMissing(record, "color")),
    ...distribution(
      "metadata.manufacturer_color",
      pops,
      (record) => textOrMissing(record, "metadata.manufacturer_color"),
      TOP_VALUES,
    ),
    ...distribution("lighting", pops, (record) => listOrMissing(record, "lighting")),
  ];
}

function sortedNumbers(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

function median(values: readonly number[]): string {
  const value = quantile(sortedNumbers(values), 0.5);
  return value === undefined ? "—" : formatDecimal(value, 0);
}

function volumeRange(values: readonly number[]): string {
  const sorted = sortedNumbers(values);
  const [p10, p50, p90] = [0.1, 0.5, 0.9].map((q) => quantile(sorted, q));
  if (p10 === undefined || p50 === undefined || p90 === undefined) return "—";
  return `${formatDecimal(p10)} / ${formatDecimal(p50)} / ${formatDecimal(p90)}`;
}

function positiveNumber(record: RawRecord, field: string): number | undefined {
  const value = numberAt(record, field);
  return value !== undefined && value > 0 ? value : undefined;
}

function dimensionRow(formato: string, records: readonly RawRecord[]): string[] {
  const volumes = records.flatMap((record) => positiveNumber(record, "volume") ?? []);
  const sized = records.filter((record) => positiveNumber(record, "dimensions_mm.height") !== undefined);
  const axis = (name: string) =>
    median(sized.flatMap((record) => positiveNumber(record, `dimensions_mm.${name}`) ?? []));
  return [
    cell(formato),
    formatInt(records.length),
    formatInt(volumes.length),
    volumeRange(volumes),
    formatInt(sized.length),
    sized.length > 0 ? `${axis("height")} × ${axis("width")} × ${axis("depth")}` : "—",
  ];
}

function dimensionSection(data: CategoryData): string[] {
  const byForm = new Map<string, RawRecord[]>();
  for (const record of recordsOf(data).catalogo) {
    const key = formFactor(record);
    byForm.set(key, [...(byForm.get(key) ?? []), record]);
  }
  const sizes = new Map([...byForm].map(([key, group]) => [key, group.length]));
  const rows = topCounts(sizes).map(([key]) => dimensionRow(key, byForm.get(key) ?? []));
  return [
    "### Dimensões e volume (catálogo, por tipo)",
    "",
    "`volume` em litros; `dimensions_mm` (altura × largura × profundidade) só existe em parte dos registros; `dimensions` é o mesmo dado em texto.",
    "",
    ...table(
      [
        "form_factor",
        "Peças",
        "Com volume",
        "Volume p10 / mediana / p90 (L)",
        "Com dimensions_mm",
        "Mediana A × L × P (mm)",
      ],
      rows,
    ),
  ];
}

function seriesSection(title: string, pops: Populations<RawRecord>): string[] {
  return [
    `### ${title}: séries mais comuns (\`metadata.series\`)`,
    "",
    ...distribution(
      "Série",
      pops,
      (record) => [textAt(record, "metadata.series") ?? "(sem série)"],
      TOP_SERIES,
    ),
  ];
}

interface NamePopulations {
  baseCru: readonly string[];
  catalogoCru: readonly string[];
  catalogoMostrado: readonly string[];
}

function namePopulations(data: CategoryData): NamePopulations {
  return {
    baseCru: data.base.map(rawName),
    catalogoCru: data.catalogo.map(({ registro }) => rawName(registro)),
    catalogoMostrado: data.catalogo.map(({ produto }) => produto.nome),
  };
}

const NAME_POP_HEADER = ["Pista", "Base (nome cru)", "Catálogo (nome cru)", "Catálogo (nome mostrado)"];

function nameCountRow(label: string, names: NamePopulations, test: (name: string) => boolean): string[] {
  const count = (values: readonly string[]) => countCell(countWhere(values, test), values.length);
  return [label, count(names.baseCru), count(names.catalogoCru), count(names.catalogoMostrado)];
}

function hintRows(names: NamePopulations, hints: readonly NameHint[]): string[][] {
  const groups = [...new Set(hints.map((item) => item.grupo))];
  return groups.flatMap((grupo) => {
    const members = hints.filter((item) => item.grupo === grupo);
    return [
      ...members.map((item) => nameCountRow(cell(item.rotulo), names, (name) => item.padrao.test(name))),
      nameCountRow(`**${grupo}: alguma**`, names, (name) => members.some((item) => item.padrao.test(name))),
    ];
  });
}

function hintGroupsOf(name: string): string[] {
  const groups = [...new Set(CASE_NAME_HINTS.map((item) => item.grupo))].filter((grupo) =>
    hasHintGroup(name, grupo),
  );
  return groups.length > 0 ? groups : ["(nenhuma)"];
}

function caseHintSection(data: CategoryData): string[] {
  const names = namePopulations(data);
  const forms = topCounts(countValues(data.catalogo.map(({ registro }) => formFactor(registro))), 6);
  const pairs = data.catalogo.flatMap(({ registro }) =>
    hintGroupsOf(rawName(registro)).map((grupo) => [grupo, formFactor(registro)] as const),
  );
  return [
    "### Pistas de tipo no nome",
    "",
    'O importador corta o nome do gabinete antes de "with", então a pista pode estar só no nome cru. As três colunas medem a base inteira, o nome cru das peças do catálogo e o nome que o site mostra.',
    "",
    ...table(NAME_POP_HEADER, hintRows(names, CASE_NAME_HINTS)),
    "Linhas de produto vendidas como panorâmicas (candidatas para a tabela fechada da T96):",
    "",
    ...table(NAME_POP_HEADER, hintRows(names, PANORAMIC_LINES)),
    "Catálogo (nome cru): grupo de pista × tipo, nos tipos mais comuns. Um gabinete com pistas de dois grupos conta nos dois.",
    "",
    ...crossTable("Grupo", pairs, forms.map(([key]) => key)),
  ];
}

function panoramicSection(data: CategoryData): string[] {
  const matched = data.catalogo.filter(({ registro }) => hasPanoramicHint(rawName(registro)));
  const pairs = matched.map(({ registro }) => [formFactor(registro), largestBoard(registro)] as const);
  const names = matched
    .map(({ produto, registro }) => `${cell(produto.nome)} (lateral: ${cell(textAt(registro, "side_panel") ?? MISSING)})`)
    .sort(compareText);
  return [
    "### Panorâmicos",
    "",
    `Peças do catálogo com pista panorâmica forte (no nome cru, sem o "360" sozinho, que quase sempre é radiador, ou numa linha da tabela acima): ${formatInt(matched.length)}. Por tipo e maior placa-mãe:`,
    "",
    ...crossTable("form_factor", pairs, ["Mini-ITX", "Micro ATX", "ATX", "EATX"]),
    ...list(names),
  ];
}

function fanLabel(name: string): string {
  const mention = fanMention(name);
  if (mention.tipo === "numero") return `${mention.quantidade} ventoinha(s)`;
  return mention.tipo === "sem_numero" ? "cita ventoinha sem número" : "não cita ventoinha";
}

function fanSection(data: CategoryData): string[] {
  const names = namePopulations(data);
  const labels = [...countValues(names.baseCru.map(fanLabel)).keys()].sort(compareText);
  const rows = labels.map((label) => nameCountRow(cell(label), names, (name) => fanLabel(name) === label));
  return [
    "### Ventoinhas",
    "",
    'A base não tem campo de ventoinha (nem incluída, nem suportada). A única fonte é o nome: "3 x 120mm", "4x ARGB Fans", "Four Rainbow LED Fans", "(3 Fan)", "Fanless".',
    "",
    ...table(["No nome", ...NAME_POP_HEADER.slice(1)], rows),
  ];
}

// --- Monitores ------------------------------------------------------------------

const MONITOR_HIGHLIGHTS: readonly Highlight[] = [
  { pista: "Tamanho", campos: ["screen_size"] },
  { pista: "Resolução", campos: ["resolution.horizontalRes", "resolution.verticalRes"] },
  { pista: "Taxa", campos: ["refresh_rate"] },
  { pista: "Painel", campos: ["panel_type"] },
  { pista: "Curvatura", campos: [], busca: { padrao: /curv|radius|raio/i, descricao: "curv, radius ou raio" } },
  { pista: "Proporção declarada", campos: ["aspect_ratio"] },
  { pista: "HDR", campos: ["hdr"] },
  { pista: "Brilho", campos: ["max_brightness"] },
  { pista: "Tempo de resposta", campos: ["response_time"] },
  { pista: "Série", campos: ["metadata.series"] },
];

function computedAspect(record: RawRecord): AspectClass | typeof NO_RESOLUTION {
  const width = numberAt(record, "resolution.horizontalRes");
  const height = numberAt(record, "resolution.verticalRes");
  if (!width || !height || width <= 0 || height <= 0) return NO_RESOLUTION;
  return aspectClass(width, height);
}

function declaredAspect(record: RawRecord): AspectClass | "(sem declarada)" {
  const declared = textAt(record, "aspect_ratio");
  const ratio = declared === undefined ? undefined : parseDeclaredRatio(declared);
  return ratio === undefined ? "(sem declarada)" : aspectClassOfRatio(ratio);
}

function resolutionText(record: RawRecord): string {
  const width = numberAt(record, "resolution.horizontalRes");
  const height = numberAt(record, "resolution.verticalRes");
  return width && height ? `${width}x${height}` : NO_RESOLUTION;
}

function isUltrawide(record: RawRecord): boolean {
  return ULTRAWIDE.includes(computedAspect(record));
}

const ASPECT_ROWS: readonly string[] = [...ASPECT_CLASSES, NO_RESOLUTION];

function aspectCountRows(pops: Populations<RawRecord>): string[][] {
  const base = countValues(pops.base.map(computedAspect));
  const catalogo = countValues(pops.catalogo.map(computedAspect));
  return ASPECT_ROWS.map((row) => [
    row,
    countCell(base.get(row) ?? 0, pops.base.length),
    countCell(catalogo.get(row) ?? 0, pops.catalogo.length),
  ]);
}

function isDiverging(record: RawRecord): boolean {
  const computed = computedAspect(record);
  const declared = declaredAspect(record);
  return computed !== NO_RESOLUTION && declared !== "(sem declarada)" && computed !== declared;
}

function divergenceLines(records: readonly RawRecord[]): string[] {
  const key = (record: RawRecord) =>
    `${resolutionText(record)} declarado ${textAt(record, "aspect_ratio") ?? ""} (calculado ${computedAspect(record)})`;
  return topCounts(countValues(records.filter(isDiverging).map(key))).map(
    ([text, n]) => `${cell(text)}: ${formatInt(n)}`,
  );
}

function aspectSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  const declaredColumns = [...ASPECT_CLASSES, "(sem declarada)"];
  const crossPairs = (records: readonly RawRecord[]) =>
    records.map((record) => [computedAspect(record), declaredAspect(record)] as const);
  return [
    "### Monitores por proporção",
    "",
    'Calculada pela resolução (largura/altura): 16:9 de 1,74 a 1,82; 16:10 de 1,55 a 1,65; 21:9 de 2,3 a 2,5 (2560x1080, 3440x1440, 3840x1600, 5120x2160); 32:9 de 3,4 a 3,7 (3840x1080, 5120x1440); o resto é "outra" (5:4, 4:3, 3:2, 17:9...).',
    "",
    ...table(["Proporção calculada", "Base", "Catálogo"], aspectCountRows(pops)),
    "Calculada × declarada (`aspect_ratio` passado pelas mesmas faixas), no catálogo:",
    "",
    ...crossTable("Calculada", crossPairs(pops.catalogo), declaredColumns),
    "O mesmo na base:",
    "",
    ...crossTable("Calculada", crossPairs(pops.base), declaredColumns),
    "Onde divergem (base inteira):",
    "",
    ...list(divergenceLines(pops.base)),
  ];
}

function sizeTable(records: readonly RawRecord[]): string[] {
  const pairs = records.map((record) => {
    const size = positiveNumber(record, "screen_size");
    return [computedAspect(record), size === undefined ? "(sem tamanho)" : sizeBand(size)] as const;
  });
  return crossTable("Proporção", pairs, [...SIZE_BANDS.map(({ rotulo }) => rotulo), "(sem tamanho)"]);
}

function monitorSizeSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  const resolutions = (record: RawRecord) => {
    const aspect = computedAspect(record);
    return [aspect === NO_RESOLUTION ? NO_RESOLUTION : `${resolutionText(record)} (${aspect})`];
  };
  return [
    "### Tamanho por proporção",
    "",
    "Catálogo (o filtro do importador deixa só de 23 a 49 polegadas e 144 Hz ou mais):",
    "",
    ...sizeTable(pops.catalogo),
    "Base:",
    "",
    ...sizeTable(pops.base),
    "### Resoluções mais comuns",
    "",
    ...distribution("Resolução (proporção)", pops, resolutions, 25),
  ];
}

function monitorValueSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  const brightness = (record: RawRecord): string[] => {
    const value = numberAt(record, "max_brightness");
    return [value === undefined ? MISSING : `${value} nits`];
  };
  return [
    "### Painel, proporção declarada, HDR e brilho",
    "",
    ...distribution("panel_type", pops, (record) => textOrMissing(record, "panel_type")),
    ...distribution("aspect_ratio (declarado)", pops, (record) => textOrMissing(record, "aspect_ratio")),
    ...distribution("hdr", pops, (record) => textOrMissing(record, "hdr"), TOP_VALUES),
    ...distribution("max_brightness", pops, brightness, TOP_VALUES),
  ];
}

const CURVED_HINT_LABELS: Readonly<Record<CurvedHint, string>> = {
  nome: '"Curved"/"Curve" no nome',
  raio: "Raio solto no nome (1500R)",
  codigo_cur: "CUR no código (34HC5CUR)",
  serie_raio: "Raio na série",
};

function monitorHints(record: RawRecord): CurvedHint[] {
  return curvedHints(rawName(record), textAt(record, "metadata.series"));
}

function isCurvedByHint(record: RawRecord): boolean {
  return monitorHints(record).length > 0;
}

function curvedRows(records: readonly RawRecord[]): string[][] {
  return ASPECT_ROWS.map((row) => {
    const group = records.filter((record) => computedAspect(record) === row);
    const has = (hint: CurvedHint) => countWhere(group, (record) => monitorHints(record).includes(hint));
    return [
      row,
      formatInt(group.length),
      ...CURVED_HINTS.map((hint) => formatInt(has(hint))),
      countCell(countWhere(group, isCurvedByHint), group.length),
      formatInt(countWhere(group, (record) => FLAT_WORD.test(rawName(record)))),
      formatInt(countWhere(group, (record) => ULTRAWIDE_WORD.test(rawName(record)))),
    ];
  });
}

function tokenCounts(records: readonly RawRecord[], pick: (name: string) => readonly string[]) {
  return topCounts(countValues(records.flatMap((record) => pick(rawName(record)))));
}

function radiusTokens(name: string): string[] {
  return nameTokens(name).filter((token) => /^\d{3,4}R$/i.test(token) && curvedHints(token).includes("raio"));
}

function curTokens(name: string): string[] {
  return nameTokens(name).filter((token) => curvedHints(token).includes("codigo_cur"));
}

function seriesWithRadius(records: readonly RawRecord[]): Array<[string, number]> {
  const series = records.flatMap((record) =>
    monitorHints(record).includes("serie_raio") ? [textAt(record, "metadata.series") ?? ""] : [],
  );
  return topCounts(countValues(series));
}

function ultrawidesWithoutHint(data: CategoryData): Joined[] {
  return data.catalogo.filter(({ registro }) => isUltrawide(registro) && !isCurvedByHint(registro));
}

function curvedSection(data: CategoryData): string[] {
  const pops = recordsOf(data);
  const header = [
    "Proporção",
    "Monitores",
    ...CURVED_HINTS.map((hint) => CURVED_HINT_LABELS[hint]),
    "Alguma pista",
    '"Flat" no nome',
    "Ultrawide no nome",
  ];
  const missing = ultrawidesWithoutHint(data)
    .map(({ produto, registro }) => `${cell(produto.nome)} (${resolutionText(registro)})`)
    .sort(compareText);
  return [
    "### Monitores curvos",
    "",
    "Não existe campo de curvatura na base. As pistas são o nome cru (`metadata.name`; o importador não corta nome de monitor, então nome cru e nome mostrado têm as mesmas pistas) e a série. Cada monitor conta uma vez em cada pista que tem.",
    "",
    "Catálogo:",
    "",
    ...table(header, curvedRows(pops.catalogo)),
    "Base:",
    "",
    ...table(header, curvedRows(pops.base)),
    "Padrões achados na base:",
    "",
    ...list([
      `Raios soltos no nome: ${counted(tokenCounts(pops.base, radiusTokens))}.`,
      `Códigos com CUR: ${counted(tokenCounts(pops.base, curTokens))}.`,
      `Séries com raio: ${counted(seriesWithRadius(pops.base))}.`,
    ]),
    "Falsos positivos possíveis (não contam como pista):",
    "",
    ...list([
      `Palavras com "cur" que não são curva nem código: ${counted(tokenCounts(pops.base, curLookalikes))}.`,
      `Códigos que terminam como raio, colados ao modelo (o "R" da Acer e da BenQ, o "-4000R" da Sceptre, que é plano): ${counted(tokenCounts(pops.base, radiusLookalikes))}.`,
      '"Curved" em monitor 16:9 não é falso positivo: há 16:9 curvos de verdade (Acer ED270R, Samsung CRG50).',
    ]),
    `Ultrawides (21:9 e 32:9) do catálogo sem nenhuma pista de curvo: ${formatInt(missing.length)}.`,
    "",
    ...list(missing),
  ];
}

function lineWordOf({ produto }: Joined): string {
  return leadingLineWord(produto.nome, produto.marca)?.toLowerCase() ?? "(código de modelo)";
}

/** A grafia mais comum de cada palavra (as linhas são agrupadas sem maiúsculas). */
function spellings(data: CategoryData): Map<string, string> {
  const words = data.catalogo.flatMap(({ produto }) => leadingLineWord(produto.nome, produto.marca) ?? []);
  const best = new Map<string, string>();
  for (const [word] of topCounts(countValues(words))) {
    if (!best.has(word.toLowerCase())) best.set(word.toLowerCase(), word);
  }
  return best;
}

function productLineSection(data: CategoryData): string[] {
  const groups = new Map<string, Joined[]>();
  for (const item of data.catalogo) {
    const key = `${item.produto.marca}\u0000${lineWordOf(item)}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const spelled = spellings(data);
  const sizes = new Map([...groups].map(([key, items]) => [key, items.length]));
  const rows = topCounts(sizes, TOP_SERIES).map(([key, n]) => {
    const [marca = "", word = ""] = key.split("\u0000");
    const items = groups.get(key) ?? [];
    return [
      cell(marca),
      cell(spelled.get(word) ?? word),
      formatInt(n),
      formatInt(countWhere(items, ({ registro }) => isCurvedByHint(registro))),
      formatInt(countWhere(items, ({ registro }) => isUltrawide(registro))),
    ];
  });
  return [
    "### Monitores: linhas de produto pelo nome",
    "",
    "`metadata.series` está vazio em mais de 90% dos monitores. Como base para a tabela de linhas da T99, a primeira palavra do nome depois da marca, das medidas e de palavras genéricas (\"Samsung 27-inch Odyssey G5\" dá Odyssey); quando essa palavra é um código, a linha fica \"(código de modelo)\". Catálogo, as 40 mais comuns:",
    "",
    ...table(["Marca", "Linha", "Monitores", "Com pista de curvo", "21:9 ou 32:9"], rows),
  ];
}

// --- Nomes ----------------------------------------------------------------------

const ISSUE_KINDS: readonly NameIssueKind[] = [
  "sufixo_codigo",
  "codigo_longo",
  "variante_curta",
  "varios_codigos",
  "repete_spec",
  "nome_longo",
  "sem_marca",
];

interface NameItem {
  nome: string;
  marca: string;
}

function scoreAll(items: readonly NameItem[], category: AuditedNameCategory): ScoredName[] {
  return items.map(({ nome, marca }) => scoreName(nome, marca, category));
}

function hasIssue(item: ScoredName, kind: NameIssueKind): boolean {
  return item.motivos.some((issue) => issue.tipo === kind);
}

function issueCountRows(base: readonly ScoredName[], catalogo: readonly ScoredName[]): string[][] {
  const count = (items: readonly ScoredName[], test: (item: ScoredName) => boolean) =>
    countCell(countWhere(items, test), items.length);
  return [
    ...ISSUE_KINDS.map((kind) => [
      issueLabel(kind),
      count(base, (item) => hasIssue(item, kind)),
      count(catalogo, (item) => hasIssue(item, kind)),
    ]),
    [
      "**sufixo ou código longo**",
      count(base, (item) => hasCodeToken(item.motivos)),
      count(catalogo, (item) => hasCodeToken(item.motivos)),
    ],
  ];
}

function issueTokens(scored: readonly ScoredName[], kind: NameIssueKind, limit: number): string {
  const tokens = scored.flatMap((item) =>
    item.motivos.filter((issue) => issue.tipo === kind).map((issue) => issue.trecho),
  );
  const top = topCounts(countValues(tokens));
  const rest = top.length - Math.min(limit, top.length);
  return `${counted(top.slice(0, limit))}${rest > 0 ? ` e mais ${formatInt(rest)}` : ""}`;
}

function sampleRows(sample: readonly ScoredName[]): string[][] {
  return sample.map((item, index) => [
    String(index + 1),
    cell(item.nome),
    cell(item.marca),
    String(item.pontos),
    cell(describeIssues(item.motivos)),
  ]);
}

function baseNameItems(data: CategoryData): NameItem[] {
  return data.base.map((record) => ({
    nome: rawName(record),
    marca: textAt(record, "metadata.manufacturer") ?? "",
  }));
}

function catalogNameItems(data: CategoryData): NameItem[] {
  return data.catalogo.map(({ produto }) => ({ nome: produto.nome, marca: produto.marca }));
}

/** Os nomes que o dono citou como confusos (T94), para conferir a heurística. */
const OWNER_EXAMPLES: Partial<Record<AuditedNameCategory, readonly string[]>> = {
  monitor: ["ED270R Sbiipx", "ED270R PBIIPX", "ED270R S3", "ED270U P", "AOPEN 25XV2Q", "34HC5CUR"],
};

function ownerExampleSection(catalogo: readonly ScoredName[], category: AuditedNameCategory): string[] {
  const examples = OWNER_EXAMPLES[category];
  if (!examples) return [];
  const rows = examples.flatMap((example) =>
    catalogo
      .filter((item) => ` ${item.nome} `.includes(` ${example} `))
      .map((item) => [cell(example), cell(item.nome), String(item.pontos), cell(describeIssues(item.motivos))]),
  );
  return [
    "Os nomes que o dono citou, como a heurística os vê:",
    "",
    ...table(["Citado", "Nome no catálogo", "Pontos", "Motivos"], rows),
  ];
}

function confusingSection(title: string, data: CategoryData, category: AuditedNameCategory): string[] {
  const base = scoreAll(baseNameItems(data), category);
  const catalogo = scoreAll(catalogNameItems(data), category);
  const sample = rankConfusingNames(catalogo, SAMPLE_SIZE, SAMPLE_PER_BRAND);
  return [
    `### ${title}: nomes confusos`,
    "",
    "Heurística (`nameIssues` em `src/lib/catalog/audit.ts`), por palavra do nome: **sufixo de código** (+3) é o código de recursos da Acer e da AOPEN (`Sbiipx`, `PBIIPX`, `Pbmiiphx`, `M3biiph`: começa com b, só letras de recurso, termina em x, z, p, h ou r); **código longo** (+3) é part number (10 ou mais caracteres em que letra e algarismo se alternam 3 vezes, ou 3 pedaços separados por hífen, ponto ou barra); **letra de variante** (+2) é uma letra, ou letra e algarismo, logo depois de um código de modelo (`ED270U P`, `ED270R S3`); **dois ou mais códigos de modelo** (+1); **repete spec ou descrição** (+1 por item: tamanho, resolução, taxa, painel e tempo de resposta, que o catálogo já guarda; no gabinete, formato e lateral, mais portas e fonte inclusa); **nome longo** (+1, mais de 60 caracteres); **sem a marca no nome** (+1).",
    "",
    "Quantos nomes têm cada motivo (base: nome cru; catálogo: nome mostrado):",
    "",
    ...table(["Motivo", "Base", "Catálogo"], issueCountRows(base, catalogo)),
    "Trechos encontrados no catálogo:",
    "",
    ...list([
      `Sufixos de código: ${issueTokens(catalogo, "sufixo_codigo", 80)}.`,
      `Letras de variante: ${issueTokens(catalogo, "variante_curta", 40)}.`,
      `Códigos longos (os 40 mais comuns): ${issueTokens(catalogo, "codigo_longo", 40)}.`,
    ]),
    ...ownerExampleSection(catalogo, category),
    `Os ${SAMPLE_SIZE} nomes de maior pontuação no catálogo, no máximo ${SAMPLE_PER_BRAND} por marca (empate em ordem alfabética):`,
    "",
    ...table(["#", "Nome", "Marca", "Pontos", "Motivos"], sampleRows(sample)),
  ];
}

interface ScoredCategory {
  id: AuditedNameCategory & ImportedCategoryId;
  rotulo: string;
  scored: ScoredName[];
}

const NAME_CATEGORIES: ReadonlyArray<{ id: AuditedNameCategory & ImportedCategoryId; rotulo: string }> = [
  { id: "monitor", rotulo: "Monitor" },
  { id: "pc_case", rotulo: "Gabinete" },
  { id: "ram", rotulo: "RAM" },
  { id: "storage", rotulo: "Armazenamento" },
  { id: "psu", rotulo: "Fonte" },
];

function scoreCategories(): ScoredCategory[] {
  return NAME_CATEGORIES.map(({ id, rotulo }) => ({ id, rotulo, scored: scoreAll(readCatalog(id), id) }));
}

function brandsWithCodes(scored: readonly ScoredName[]): string {
  const withCodes = scored.filter((item) => hasCodeToken(item.motivos)).map((item) => item.marca);
  return counted(topCounts(countValues(withCodes), 8));
}

function codesOf(item: ScoredName): string {
  return item.motivos
    .filter((issue) => issue.tipo === "sufixo_codigo" || issue.tipo === "codigo_longo")
    .map((issue) => issue.trecho)
    .join(", ");
}

function codeShare(category: ScoredCategory): string {
  return percent(countWhere(category.scored, (item) => hasCodeToken(item.motivos)), category.scored.length);
}

function otherCategoriesSection(categories: readonly ScoredCategory[]): string[] {
  const kinds = (items: readonly ScoredName[], kind: NameIssueKind) =>
    countCell(countWhere(items, (item) => hasIssue(item, kind)), items.length);
  const rows = categories.map(({ rotulo, scored }) => [
    rotulo,
    formatInt(scored.length),
    kinds(scored, "sufixo_codigo"),
    kinds(scored, "codigo_longo"),
    countCell(countWhere(scored, (item) => hasCodeToken(item.motivos)), scored.length),
    brandsWithCodes(scored),
  ]);
  const examples = categories
    .filter(({ id }) => id !== "monitor" && id !== "pc_case")
    .flatMap(({ rotulo, scored }) => {
      const sample = rankConfusingNames(
        scored.filter((item) => hasCodeToken(item.motivos)),
        10,
        3,
      );
      return [
        `${rotulo}: 10 exemplos (no máximo 3 por marca).`,
        "",
        ...table(
          ["Nome", "Marca", "Código"],
          sample.map((item) => [cell(item.nome), cell(item.marca), cell(codesOf(item))]),
        ),
      ];
    });
  return [
    "## RAM, armazenamento e fontes: o mesmo problema de nome?",
    "",
    "Catálogo (nome mostrado), com as mesmas regras de código das seções acima. Monitor e gabinete entram para comparar.",
    "",
    ...table(
      ["Categoria", "Peças", "Sufixo de código", "Código longo", "Algum código", "Marcas com mais códigos"],
      rows,
    ),
    ...examples,
  ];
}

// --- Achados, resumo e recomendações ---------------------------------------------

interface CaseFindings {
  total: number;
  compacto: number;
  miniTorre: number;
  torreCompleta: number;
  panoramicoNome: number;
  panoramico: number;
  panoramicoForaDaTorreMedia: number;
  malhaCru: number;
  malhaMostrado: number;
  meshify: number;
  madeira: number;
  vidroOuAcrilico: number;
  ventoinhasCru: number;
  ventoinhasMostrado: number;
  bancadasBase: number;
}

/** "Panoramic", "Dual Chamber"...: as pistas panorâmicas do nome, sem o "360" sozinho e sem as linhas. */
function hasPanoramicWord(name: string): boolean {
  return CASE_NAME_HINTS.some(
    (item) => item.grupo === "panorâmico" && item.id !== "n360" && item.padrao.test(name),
  );
}

function caseFindings(data: CategoryData): CaseFindings {
  const catalogo = data.catalogo.map(({ registro }) => registro);
  const compact = (record: RawRecord) => /mini itx/i.test(formFactor(record)) || largestBoard(record) === "Mini-ITX";
  const fans = (name: string) => {
    const mention = fanMention(name);
    return mention.tipo === "numero" && mention.quantidade > 0;
  };
  const panoramic = catalogo.filter((record) => hasPanoramicHint(rawName(record)));
  return {
    total: catalogo.length,
    compacto: countWhere(catalogo, compact),
    miniTorre: countWhere(catalogo, (record) => largestBoard(record) === "Micro ATX"),
    torreCompleta: countWhere(catalogo, (record) => /full tower/i.test(formFactor(record))),
    panoramicoNome: countWhere(catalogo, (record) => hasPanoramicWord(rawName(record))),
    panoramico: panoramic.length,
    panoramicoForaDaTorreMedia: countWhere(panoramic, (record) => !/^(?:E?ATX) Mid Tower$/i.test(formFactor(record))),
    malhaCru: countWhere(catalogo, (record) => hasHintGroup(rawName(record), "malha")),
    malhaMostrado: countWhere(data.catalogo, ({ produto }) => hasHintGroup(produto.nome, "malha")),
    meshify: countWhere(catalogo, (record) => /meshify/i.test(textAt(record, "metadata.series") ?? "")),
    madeira: countWhere(catalogo, (record) => hasHintGroup(rawName(record), "madeira")),
    vidroOuAcrilico: countWhere(catalogo, (record) =>
      ["vidro", "acrílico"].includes(sidePanelGroup(textAt(record, "side_panel"))),
    ),
    ventoinhasCru: countWhere(catalogo, (record) => fans(rawName(record))),
    ventoinhasMostrado: countWhere(data.catalogo, ({ produto }) => fans(produto.nome)),
    bancadasBase: countWhere(data.base, (record) => /test bench/i.test(formFactor(record))),
  };
}

interface MonitorFindings {
  total: number;
  porProporcao: Map<string, number>;
  porProporcaoBase: Map<string, number>;
  curvosPorProporcao: Map<string, number>;
  curvosNome: number;
  curvosSoForaDoNome: number;
  ultrawideSemPista: number;
  ultrawide219SemPista: number;
  divergentesBase: number;
  falsosRaios: number;
  comPainel: number;
}

function monitorFindings(data: CategoryData): MonitorFindings {
  const catalogo = data.catalogo.map(({ registro }) => registro);
  const curved = catalogo.filter(isCurvedByHint);
  const withoutHint = ultrawidesWithoutHint(data);
  return {
    total: catalogo.length,
    porProporcao: countValues(catalogo.map(computedAspect)),
    porProporcaoBase: countValues(data.base.map(computedAspect)),
    curvosPorProporcao: countValues(curved.map(computedAspect)),
    curvosNome: countWhere(curved, (record) => monitorHints(record).includes("nome")),
    curvosSoForaDoNome: countWhere(curved, (record) => !monitorHints(record).includes("nome")),
    ultrawideSemPista: withoutHint.length,
    ultrawide219SemPista: countWhere(withoutHint, ({ registro }) => computedAspect(registro) === "21:9"),
    divergentesBase: countWhere(data.base, isDiverging),
    falsosRaios: tokenCounts(data.base, radiusLookalikes).length,
    comPainel: countWhere(catalogo, (record) => textAt(record, "panel_type") !== undefined),
  };
}

interface NameFindings {
  monitor: ScoredCategory;
  gabinete: ScoredCategory;
  outras: readonly ScoredCategory[];
}

function nameFindings(categories: readonly ScoredCategory[]): NameFindings {
  const find = (id: string) => {
    const found = categories.find((category) => category.id === id);
    if (!found) throw new Error(`categoria ${id} não auditada`);
    return found;
  };
  return {
    monitor: find("monitor"),
    gabinete: find("pc_case"),
    outras: categories.filter(({ id }) => id !== "monitor" && id !== "pc_case"),
  };
}

function issueShare(category: ScoredCategory, kind: NameIssueKind): string {
  return countCell(countWhere(category.scored, (item) => hasIssue(item, kind)), category.scored.length);
}

function aspectCount(map: ReadonlyMap<string, number>, key: string): string {
  return formatInt(map.get(key) ?? 0);
}

function summary(cases: CaseFindings, monitors: MonitorFindings, names: NameFindings): string[] {
  const { porProporcao: n, curvosPorProporcao: c } = monitors;
  const others = names.outras.map((category) => `${category.rotulo} ${codeShare(category)}`).join(", ");
  return [
    "## Resumo",
    "",
    ...list([
      `**Gabinete sem campo de ventoinha nem de frente.** A quantidade de ventoinhas só aparece no nome cru de ${countCell(cases.ventoinhasCru, cases.total)} gabinetes do catálogo (${formatInt(cases.ventoinhasMostrado)} no nome mostrado).`,
      `**Tipo de gabinete pelos campos:** \`form_factor\` e formatos de placa-mãe em quase 100%. No catálogo: ${formatInt(cases.compacto)} compactos (Mini ITX Tower ou placa até Mini-ITX), ${formatInt(cases.miniTorre)} com placa até Micro ATX, ${formatInt(cases.torreCompleta)} torres completas; o resto é torre média.`,
      `**Lateral:** vidro ou acrílico em ${countCell(cases.vidroOuAcrilico, cases.total)} do catálogo (\`side_panel\` em 99,8%).`,
      `**Panorâmico:** não há campo; ${formatInt(cases.panoramicoNome)} gabinetes do catálogo dizem "Panoramic" ou "Dual Chamber" no nome, e ${formatInt(cases.panoramico)} contando linhas conhecidas (Lian Li O11, HYTE Y40/Y60/Y70, NZXT H9...).`,
      `**Malha:** "Mesh", "Airflow", "Flow" ou "Air" no nome cru de ${countCell(cases.malhaCru, cases.total)} gabinetes do catálogo.`,
      `**Monitor sem campo de curvatura.** Pista de curvo no nome em ${countCell(monitors.curvosNome + monitors.curvosSoForaDoNome, monitors.total)} do catálogo: ${aspectCount(c, "16:9")} de ${aspectCount(n, "16:9")} 16:9, ${aspectCount(c, "21:9")} de ${aspectCount(n, "21:9")} 21:9 e ${aspectCount(c, "32:9")} de ${aspectCount(n, "32:9")} 32:9.`,
      `**Proporção pela resolução** (catálogo): ${aspectCount(n, "16:9")} 16:9, ${aspectCount(n, "21:9")} 21:9, ${aspectCount(n, "32:9")} 32:9, ${aspectCount(n, "16:10")} 16:10 e ${aspectCount(n, "outra")} outra. O \`aspect_ratio\` declarado diverge da resolução em ${formatInt(monitors.divergentesBase)} registros da base inteira.`,
      `**Nomes:** sufixo de código da Acer em ${issueShare(names.monitor, "sufixo_codigo")} dos monitores do catálogo e código longo em ${issueShare(names.monitor, "codigo_longo")}; gabinete com código em ${codeShare(names.gabinete)}; ${others}.`,
    ]),
  ];
}

function t94(names: NameFindings): string[] {
  const monitor = names.monitor;
  const others = names.outras.map((category) => `${category.rotulo} ${codeShare(category)}`).join(", ");
  return [
    "### T94 (nome legível)",
    "",
    ...list([
      `Monitores são o problema maior. Tirar do nome principal o sufixo de recursos da Acer e da AOPEN (${issueShare(monitor, "sufixo_codigo")}, lista completa na seção de nomes confusos; regra \`isSuffixCode\`), o part number quando o nome já tem o modelo (Samsung \`G50SF\` mais \`LS27FG500SNXZA\`, ASUS \`90LM03HE-B01KB0\`) e o sufixo de cor ou região colado ao código (LG \`-B\`/\`-W\`, AOC \`/BK\` e \`/EU\`, iiyama \`-B1\`). Código longo em ${issueShare(monitor, "codigo_longo")}.`,
      "Manter o código central (`ED270R`, `25XV2Q`, `34HC5CUR`, `XG27AQM`): é o que separa um modelo do outro.",
      `A letra de variante (${issueShare(monitor, "variante_curta")}: \`ED270U P\`, \`ED270R S3\`, \`VG272U W2\`) separa produtos diferentes do mesmo código: sai do nome principal, fica nos detalhes, e o agrupamento da T29 distingue as variantes pelas características que mudam.`,
      `Specs repetidas: ${issueShare(monitor, "repete_spec")} dos nomes de monitor repetem tamanho, resolução, taxa, painel ou tempo de resposta. A linha de características substitui tudo isso; também saem "Monitor", "Gaming" e "Curved" (que vira "curvo" na linha).`,
      `Gabinetes quase não têm código (${codeShare(names.gabinete)}); o problema é comprimento e repetição: ${issueShare(names.gabinete, "repete_spec")} repetem formato, lateral ou portas e ${issueShare(names.gabinete, "nome_longo")} passam de 60 caracteres no nome mostrado. Tirar formato ("ATX Mid Tower"), "Tempered Glass", "Side Panel", portas USB, "Case"/"Chassis" e "w/… Power Supply".`,
      `RAM, armazenamento e fontes não têm sufixo da Acer; só part numbers (${others}), concentrados em poucas marcas (tabela da última seção). Estender a T94 a elas com a mesma regra de código longo é barato, mas não é urgente.`,
    ]),
  ];
}

function t96(cases: CaseFindings): string[] {
  return [
    "### T96 (famílias de gabinete)",
    "",
    ...list([
      "Campos confiáveis: `form_factor` e `supported_motherboard_form_factors` (quase 100%) e `side_panel` (99,8%). Não existe campo de frente, de ventoinha nem de panorâmico; `metadata.series` existe (99%), mas é só a primeira palavra da linha (\"MasterBox\", \"The\", \"Dark\").",
      `Ordem sugerida: (1) panorâmico pelo nome ("Panoramic", "Dual Chamber") e por uma tabela fechada de linhas (Lian Li O11 Dynamic e Vision, HYTE Y40/Y60/Y70, NZXT H9 e H6 Flow, Corsair 2500X, 6500X e FRAME 4500X, Phanteks NV5/NV7/NV9, Montech King 95, Thermaltake View 380, TRYX Luca, Gigabyte C500 Panoramic): ${formatInt(cases.panoramico)} peças, ${formatInt(cases.panoramicoForaDaTorreMedia)} delas fora da torre média, por isso antes do tamanho; (2) compacto: \`Mini ITX Tower\` ou placa até Mini-ITX (${formatInt(cases.compacto)}); (3) mini_torre: placa até Micro ATX (${formatInt(cases.miniTorre)}); (4) torre_completa: \`Full Tower\` no formato (${formatInt(cases.torreCompleta)}); (5) torre média com malha pelo nome ("Mesh", "Airflow", "Flow" ou "Air" em ${formatInt(cases.malhaCru)} nomes crus; a série Meshify soma ${formatInt(cases.meshify)}) ou com vidro pela lateral; (6) o resto, torre média.`,
      `Ler o nome cru (\`metadata.name\`), não o nome mostrado: o corte depois de "with" perde ${formatInt(cases.malhaCru - cases.malhaMostrado)} pistas de malha e ${formatInt(cases.ventoinhasCru - cases.ventoinhasMostrado)} quantidades de ventoinha.`,
      `Ventoinhas frontais: só ${countCell(cases.ventoinhasCru, cases.total)} gabinetes do catálogo dizem a quantidade no nome. Usar um padrão por tipo (por exemplo 3 em malha e vidro, 0 em sólida) e corrigir por \`overrides.json\`.`,
      `Frente: madeira pelo nome ("Wood", "Walnut": ${formatInt(cases.madeira)}); malha pelo nome; vidro nos panorâmicos; sólida é palpite. A lateral de malha (\`side_panel\` Mesh) é quase toda de Mini ITX e não diz nada da frente.`,
      'Não usar "360" sozinho (é radiador: Cooler Master Elite 360, HAVN BF 360 Flow) nem "Mini-ITX" no nome como prova de compacto (muitos nomes listam os formatos aceitos); "Aquarium", "Fishtank" e "SFF" não aparecem na base.',
      `\`bancada\`: a base tem ${formatInt(cases.bancadasBase)} gabinetes Test Bench, mas o importador filtra tudo o que não é torre. Incluir bancada exige mudar esse filtro (decisão do dono).`,
    ]),
  ];
}

function t99(monitors: MonitorFindings): string[] {
  const { porProporcao: n } = monitors;
  const extra =
    monitors.curvosSoForaDoNome === 0
      ? 'não acrescentam nenhum monitor no catálogo além do "Curved", mas servem de reforço'
      : `acrescentam ${formatInt(monitors.curvosSoForaDoNome)} monitor(es) no catálogo além do "Curved"`;
  return [
    "### T99 (classificação de monitor)",
    "",
    ...list([
      `Proporção pela resolução, com as faixas desta auditoria (\`aspectClass\`): no catálogo, ${aspectCount(n, "16:9")} 16:9, ${aspectCount(n, "21:9")} 21:9, ${aspectCount(n, "32:9")} 32:9, ${aspectCount(n, "16:10")} 16:10 e ${aspectCount(n, "outra")} outra. O \`aspect_ratio\` declarado só diverge em ${formatInt(monitors.divergentesBase)} registros da base: serve de conferência, não de fonte. Os 16:10 da base (${aspectCount(monitors.porProporcaoBase, "16:10")}) não passam dos filtros do importador (144 Hz ou mais, de 23 a 49 polegadas), então hoje nenhum 16:10 chega ao catálogo; a faixa separada evita o erro se algum entrar.`,
      `Curvo: não existe campo. "Curved"/"Curve" no nome marca ${countCell(monitors.curvosNome, monitors.total)} do catálogo; raio solto ("1500R", o único raio que aparece), série "1500R" e "CUR" no código ${extra}.`,
      `Não ler como raio o "R" no fim de um código: ${formatInt(monitors.falsosRaios)} códigos da base, como \`EX3415R\` (BenQ) e \`U275W-4000R\` (Sceptre, plano). Exigir o raio solto, sem letra ou hífen colado antes.`,
      `${formatInt(monitors.ultrawideSemPista)} ultrawides do catálogo não têm nenhuma pista de curvo (lista na seção de curvos). Vários são curvos de verdade (Samsung Odyssey G9 e C49J890, Alienware AW3821DW, LG 38GN950): precisam da tabela de linhas (a seção de linhas pelo nome mostra quais concentram curvos) ou de \`specs.curvo\` em \`overrides.json\`.`,
      `Painel: \`panel_type\` em ${countCell(monitors.comPainel, monitors.total)} do catálogo (IPS, VA, TN, QD-OLED, OLED, Mini LED).`,
    ]),
  ];
}

function t100(cases: CaseFindings, monitors: MonitorFindings): string[] {
  const { porProporcao: n, curvosPorProporcao: c } = monitors;
  const flat169 = (n.get("16:9") ?? 0) - (c.get("16:9") ?? 0);
  return [
    "### T100 (lacunas)",
    "",
    ...list([
      `Monitores: há peças reais de todas as classes da T98: 16:9 sem pista de curvo (${formatInt(flat169)}), 16:9 curvo (${aspectCount(c, "16:9")}), 21:9 curvo (${aspectCount(c, "21:9")}) e 32:9 curvo (${aspectCount(c, "32:9")}). O 21:9 plano depende de a T99 decidir os ${formatInt(monitors.ultrawide219SemPista)} 21:9 sem pista (há planos de verdade entre eles, como o Gigabyte M34WQ). Nenhuma lacuna.`,
      `Gabinetes: há peças reais de compacto (${formatInt(cases.compacto)}), mini torre (${formatInt(cases.miniTorre)}), torre completa (${formatInt(cases.torreCompleta)}), panorâmico (${formatInt(cases.panoramico)} pela linha de produto ou pelo nome) e torre média com vidro ou malha. A única lacuna é \`bancada\`, que o importador filtra (${formatInt(cases.bancadasBase)} na base). Peça genérica só se o dono quiser bancada sem mudar o filtro.`,
    ]),
  ];
}

function recommendations(cases: CaseFindings, monitors: MonitorFindings, names: NameFindings): string[] {
  return [
    "## O que isso indica para as próximas tarefas",
    "",
    ...t94(names),
    ...t96(cases),
    ...t99(monitors),
    ...t100(cases, monitors),
  ];
}

// --- Relatório ------------------------------------------------------------------

function header(cases: CategoryData, monitors: CategoryData): string[] {
  return [
    "# Auditoria do catálogo: monitores e gabinetes",
    "",
    "> Gerado por `npx tsx scripts/catalog-audit.ts` (T93). Não edite à mão: rode o script de novo.",
    "",
    `Fonte: buildcores-open-db, commit \`${OPENDB_COMMIT_SHORT}\` (${OPENDB_COMMIT_DATE}), pastas \`PCCase\` e \`Monitor\`, e o catálogo importado em \`data/catalog\` (\`pc_case.json\`, \`monitor.json\`, \`ram.json\`, \`storage.json\`, \`psu.json\`).`,
    "",
    "Como ler:",
    "",
    ...list([
      `**Base**: todos os registros da pasta da categoria (gabinetes: ${formatInt(cases.base.length)}; monitores: ${formatInt(monitors.base.length)}).`,
      `**Catálogo**: as peças que o site mostra, cruzadas com o registro da base pelo id (gabinetes: ${formatInt(cases.catalogo.length)}; monitores: ${formatInt(monitors.catalogo.length)}). O catálogo guarda só nome, marca e poucas specs; os outros campos vêm do registro da base.`,
      '**Com valor**: nem nulo, nem texto em branco, nem lista ou objeto vazios. Zero e `false` contam como valor; os zeros aparecem à parte porque a base usa 0 para "desconhecido" em alguns campos (`response_time`, `refresh_rate`).',
      "`identifiers` e `general_product_information` (códigos de barras, lojas, link do fabricante) entram só como chave, sem descer.",
      '**Nome cru**: `metadata.name` da base. **Nome mostrado**: o `nome` do catálogo (no gabinete, cortado antes de "with").',
      `Registros ilegíveis: ${formatInt(cases.ilegiveis + monitors.ilegiveis)}. Peças do catálogo sem registro na base: ${formatInt(cases.semRegistro + monitors.semRegistro)}.`,
    ]),
  ];
}

function caseReport(cases: CategoryData): string[] {
  return [
    "## Gabinetes",
    "",
    ...fieldSection("Gabinetes", CASE_HIGHLIGHTS, cases),
    ...casePanelSection(cases),
    ...motherboardSection(cases),
    ...colorSection(cases),
    ...dimensionSection(cases),
    ...seriesSection("Gabinetes", recordsOf(cases)),
    ...caseHintSection(cases),
    ...panoramicSection(cases),
    ...fanSection(cases),
    ...confusingSection("Gabinetes", cases, "pc_case"),
  ];
}

function monitorReport(monitors: CategoryData): string[] {
  return [
    "## Monitores",
    "",
    ...fieldSection("Monitores", MONITOR_HIGHLIGHTS, monitors),
    ...aspectSection(monitors),
    ...monitorSizeSection(monitors),
    ...monitorValueSection(monitors),
    ...seriesSection("Monitores", recordsOf(monitors)),
    ...productLineSection(monitors),
    ...curvedSection(monitors),
    ...confusingSection("Monitores", monitors, "monitor"),
  ];
}

function main(): void {
  const problem = checkoutProblem(opendbDir(PROJECT_ROOT), OPENDB_COMMIT);
  if (problem) {
    console.error(`Erro: .data/opendb ${problem}; precisa ser o commit ${OPENDB_COMMIT_SHORT} sem alterações.`);
    process.exit(1);
  }
  const cases = loadCategory("pc_case");
  const monitors = loadCategory("monitor");
  const scored = scoreCategories();
  const findings = {
    cases: caseFindings(cases),
    monitors: monitorFindings(monitors),
    names: nameFindings(scored),
  };
  const lines = [
    ...header(cases, monitors),
    ...summary(findings.cases, findings.monitors, findings.names),
    ...caseReport(cases),
    ...monitorReport(monitors),
    ...otherCategoriesSection(scored),
    ...recommendations(findings.cases, findings.monitors, findings.names),
  ];
  writeFileSync(OUTPUT, `${lines.join("\n").trimEnd()}\n`);
  console.log(`Escrevi docs/CATALOGO_AUDITORIA.md (${formatInt(lines.length)} linhas).`);
}

main();
