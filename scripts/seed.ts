import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { formatCaseSurvey, surveyCaseTypes } from "../src/lib/catalog/case-type";
import { IMPORTED_CATEGORY_IDS, type ImportedCategoryId } from "../src/lib/catalog/categories";
import { formatChairSurvey, surveyChairTypes } from "../src/lib/catalog/chair-type";
import {
  CATALOG_DIR,
  MANUAL_FILE,
  MAX_CATALOG_BYTES,
  MAX_FILE_BYTES,
  MAX_RECORD_BYTES,
  OVERRIDES_FILE,
  SOURCE_FILE,
  importedFileName,
} from "../src/lib/catalog/files";
import { FILTER_DESCRIPTION } from "../src/lib/catalog/filters";
import { formatSurvey, surveyKeyboardLayouts } from "../src/lib/catalog/keyboard-layout";
import { formatMonitorSurvey, surveyMonitorClasses } from "../src/lib/catalog/monitor-class";
import {
  type CatalogSource,
  GENERATED_FILE_NOTE,
  type RawSource,
  buildCounts,
  byCategory,
  importCategory,
  serializeCatalogFile,
  sortProducts,
} from "../src/lib/catalog/importer";
import {
  OPENDB_COMMIT,
  OPENDB_COMMIT_DATE,
  OPENDB_COMMIT_SHORT,
  OPENDB_FOLDER_BY_CATEGORY,
  OPENDB_LICENSE,
  OPENDB_REPOSITORY,
} from "../src/lib/catalog/opendb";
import { OverridesFileSchema, applyOverrides } from "../src/lib/catalog/overrides";
import { CatalogFileSchema, type Product, UUID_PATTERN } from "../src/lib/catalog/product";
import { checkoutProblem } from "./opendb-checkout";
import { opendbDir } from "./paths";

/**
 * Seed do catálogo: lê a buildcores-open-db baixada por `npm run fetch:opendb`
 * (.data/opendb), filtra e converte as peças, aplica data/catalog/overrides.json
 * e grava data/catalog/<categoria>.json e data/catalog/source.json.
 * data/catalog/manual.json nunca é sobrescrito; só é validado.
 *
 * Os arquivos da base são dados não confiáveis: só são lidos como texto,
 * passam por JSON.parse e pelos schemas Zod. Qualquer erro aparece antes de
 * gravar o primeiro arquivo.
 */

export const CHANGES: readonly string[] = [
  "Só as categorias usadas pelo site: gabinete, CPU, GPU, RAM, armazenamento, fonte, monitor, teclado, mouse, cadeira e headset.",
  "Filtro por categoria para manter o catálogo pequeno e atual (veja filtros).",
  "Campos reduzidos ao id (o opendb_id da base, mantido para rastrear a origem), nome, marca e poucas especificações por categoria; sem part numbers, códigos de barras, links de fabricante nem anúncios de lojas.",
  "Nomes sem símbolos ™ ® ©; nomes de anúncio (mais de 90 caracteres), kits e recondicionados descartados.",
  'Nomes de gabinete encurtados: sai a descrição depois de "with" (painel lateral, portas e às vezes a cor, que ficam nas especificações); quando dois gabinetes ficam com o mesmo nome, o painel lateral ou a cor que os diferencia entra entre parênteses.',
  "GPUs e monitores com o mesmo nome e cores diferentes ganham a cor entre parênteses.",
  "Registros com o mesmo nome e as mesmas variantes aparecem uma vez (fica o de mais especificações).",
  "Parâmetros 3D (modelo-base, cor, escala, painel de vidro) derivados dos dados da peça.",
  "Formato do teclado (layout 60, 65, 75, TKL ou completo) pelo campo de tamanho da base ou, sem ele, por regras sobre o nome, depois pela linha de produto (Keychron, Ducky One SF, HyperX Alloy Origins Core, Razer Huntsman Tournament Edition, Corsair K63 e K65 PLUS) e por fim por Mini no nome (60%); sem pista, o teclado fica sem layout e cai no completo.",
  "Tipo da cadeira (gamer ou ergonômica, que escolhe o modelo 3D) por regras sobre o nome (gaming, racing ou e-sports é gamer; ergonomic, office ou task chair é ergonômica), depois pela linha de produto (Razer Iskur, BLACKLYTE Kraken, séries Ace, Footrest, Music e Pro da GTPLAYER, Fractal Refine) e por fim por mesh, swivel ou conference no nome (ergonômica); sem pista, a cadeira fica sem tipo e usa o modelo gamer.",
  "Classe do monitor: proporção (16:9, 16:10, 21:9 ou 32:9) calculada pela resolução, com a declarada pela base só fora dessas faixas; curvo por Curved, Curve ou Curvo, raio solto (1500R) ou código com CUR no nome, depois por uma tabela de linhas de ultrawide (Samsung Odyssey G9 e C49J890, Alienware AW3821DW, LG 38GN950 e UltraWide UC, entre outras; Gigabyte M34WQ e outras planas); sem pista, plano. O modelo 3D segue a classe (27\" plano ou curvo, ultrawide plano ou curvo, superwide curvo em todo 32:9), com a escala sobre a tela nominal de cada modelo.",
  "Tipo do gabinete pelo nome completo da base (antes do corte em \"with\") e pelas placas-mãe aceitas: panorâmico por Panoramic ou Dual Chamber no nome e por uma tabela de linhas (Lian Li O11 Dynamic, EVO e Vision, HYTE Y40, Y60 e Y70, NZXT H9 e H6 Flow, Corsair 2500X, 6500X e FRAME 4500X, Phanteks NV5, NV7 e NV9, Montech King 95, Thermaltake View 380, TRYX Luca); depois compacto (Mini ITX Tower ou placa até Mini-ITX), mini torre (placa até Micro ATX) e torre completa (Full Tower); a torre média segue a frente. Frente de madeira por Wood, Walnut ou Oak e pela Fractal North e Terra, de malha por Mesh (não a lateral) ou Meshify, que vencem a madeira, pela Phanteks Eclipse com A de Airflow e pelos Lian Li Lancool 207, 216 e III, ou por Airflow, Flow ou Air sem Solid no nome, de vidro nos panorâmicos, por Glass Front ou Front Glass e por linhas de frente de vidro (Corsair Crystal, 465X, 4000X, 5000X, 7000X e 220T, NZXT H510, H5 e H7 Elite, entre outras); sem pista, sem frente. Ventoinhas frontais pela quantidade citada no nome (até 4). O modelo 3D segue o tipo (panorâmico, compacto, mini torre, torre completa, torre média de malha ou de vidro; a de madeira sem outra pista usa a de malha com as ripas de madeira); a torre média sem pista continua no modelo de antes, e as ventoinhas visíveis seguem a quantidade.",
  "Correções manuais de data/catalog/overrides.json aplicadas por cima.",
];

/** Erro esperado do seed: mensagem para a pessoa, sem stack. */
export class SeedError extends Error {}

export interface SeedLogger {
  info(message: string): void;
  warn(message: string): void;
}

export interface SeedOptions {
  /** Raiz do projeto: lê `.data/opendb` e grava `data/catalog` dentro dela. */
  root: string;
  /** Problema com a base baixada, ou `undefined` se ela for o checkout limpo do commit fixo. */
  checkOpendb?: (dir: string) => string | undefined;
  logger?: SeedLogger;
}

function readJson(file: string, root: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new SeedError(`não consegui ler ${path.relative(root, file)}: ${(error as Error).message}`);
  }
}

const RECORD_EXTENSION = ".json";

function isRecordFileName(name: string): boolean {
  return name.endsWith(RECORD_EXTENSION) && UUID_PATTERN.test(name.slice(0, -RECORD_EXTENSION.length));
}

/** Arquivos comuns `<uuid>.json` da pasta; links e nomes estranhos são ignorados. */
function* readSources(dir: string): Generator<RawSource> {
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && isRecordFileName(entry.name))
    .map((entry) => entry.name)
    .sort();
  for (const name of names) {
    const file = path.join(dir, name);
    if (statSync(file).size > MAX_RECORD_BYTES) yield { name, oversized: true };
    else yield { name, text: readFileSync(file, "utf8") };
  }
}

function loadOverrides(catalogPath: string, root: string) {
  const parsed = OverridesFileSchema.safeParse(readJson(path.join(catalogPath, OVERRIDES_FILE), root));
  if (!parsed.success) throw new SeedError(`${OVERRIDES_FILE} inválido: ${parsed.error.message}`);
  return parsed.data.overrides;
}

function loadManualProducts(catalogPath: string, root: string): Product[] {
  const parsed = CatalogFileSchema.safeParse(readJson(path.join(catalogPath, MANUAL_FILE), root));
  if (!parsed.success) throw new SeedError(`${MANUAL_FILE} inválido: ${parsed.error.message}`);
  const notManual = parsed.data.produtos.find((product) => product.fonte !== "manual");
  if (notManual) throw new SeedError(`${MANUAL_FILE}: ${notManual.id} precisa de "fonte": "manual"`);
  return parsed.data.produtos;
}

function findDuplicateId(products: readonly Product[]): string | undefined {
  const seen = new Set<string>();
  for (const product of products) {
    if (seen.has(product.id)) return product.id;
    seen.add(product.id);
  }
  return undefined;
}

function applyOverridesOrFail(...args: Parameters<typeof applyOverrides>) {
  try {
    return applyOverrides(...args);
  } catch (error) {
    throw new SeedError((error as Error).message);
  }
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function sourceFile(counts: CatalogSource["contagens"]): string {
  const source: CatalogSource = {
    repositorio: OPENDB_REPOSITORY,
    commit: OPENDB_COMMIT,
    data_commit: OPENDB_COMMIT_DATE,
    licenca: { nome: OPENDB_LICENSE.name, url: OPENDB_LICENSE.url },
    atribuicao:
      `Dados de peças da buildcores-open-db (${OPENDB_REPOSITORY}), commit ${OPENDB_COMMIT_SHORT}, ` +
      `licença ${OPENDB_LICENSE.name} (${OPENDB_LICENSE.url}). Base modificada: veja mudancas.`,
    importado_em: new Date().toISOString().slice(0, 10),
    mudancas: [...CHANGES],
    filtros: FILTER_DESCRIPTION,
    contagens: counts,
  };
  return `${JSON.stringify(source, null, 2)}\n`;
}

export function runSeed({
  root,
  checkOpendb = (dir) => checkoutProblem(dir, OPENDB_COMMIT),
  logger = console,
}: SeedOptions): void {
  const opendb = opendbDir(root);
  const catalogPath = path.join(root, CATALOG_DIR);

  const problem = checkOpendb(opendb);
  if (problem) {
    throw new SeedError(
      `.data/opendb ${problem}; precisa ser o commit ${OPENDB_COMMIT_SHORT} sem alterações. Rode npm run fetch:opendb.`,
    );
  }
  const overrides = loadOverrides(catalogPath, root);
  const manual = loadManualProducts(catalogPath, root);

  const results = byCategory((category: ImportedCategoryId) =>
    importCategory(category, readSources(path.join(opendb, "open-db", OPENDB_FOLDER_BY_CATEGORY[category]))),
  );
  const imported = IMPORTED_CATEGORY_IDS.flatMap((category) => results[category].products);
  const corrected = applyOverridesOrFail(imported, overrides);
  for (const id of corrected.unknown) {
    logger.warn(`Aviso: override ${id} não corresponde a nenhuma peça importada.`);
  }

  const duplicate = findDuplicateId([...corrected.products, ...manual]);
  if (duplicate) throw new SeedError(`id repetido no catálogo: ${duplicate}`);

  const counts = buildCounts(
    byCategory((category) => results[category].report),
    imported,
    corrected,
  );

  let totalBytes = 0;
  logger.info("categoria   lidos  importados  filtrados  inválidos  tamanho");
  for (const category of IMPORTED_CATEGORY_IDS) {
    const products = sortProducts(corrected.products.filter((p) => p.categoria === category));
    const content = serializeCatalogFile({ _leia_me: GENERATED_FILE_NOTE, produtos: products });
    writeFileSync(path.join(catalogPath, importedFileName(category)), content);

    const bytes = Buffer.byteLength(content);
    totalBytes += bytes;
    const c = counts[category];
    logger.info(
      `${category.padEnd(10)} ${String(c.lidos).padStart(6)} ${String(c.importados).padStart(11)} ` +
        `${String(c.filtrados).padStart(10)} ${String(c.invalidos).padStart(10)}  ${formatKb(bytes)}`,
    );
    if (bytes > MAX_FILE_BYTES) logger.warn(`Aviso: ${category}.json passou de ${formatKb(MAX_FILE_BYTES)}.`);
  }

  const survey = surveyKeyboardLayouts(corrected.products);
  logger.info(`Teclados por layout: ${formatSurvey(survey)} (lista: npx tsx scripts/keyboard-layouts.ts).`);
  const chairs = surveyChairTypes(corrected.products);
  logger.info(`Cadeiras por tipo: ${formatChairSurvey(chairs)} (lista: npx tsx scripts/chair-types.ts).`);
  const monitors = surveyMonitorClasses(corrected.products);
  logger.info(`Monitores por classe: ${formatMonitorSurvey(monitors)} (lista: npx tsx scripts/monitor-classes.ts).`);
  const cases = surveyCaseTypes(corrected.products);
  logger.info(`Gabinetes por tipo: ${formatCaseSurvey(cases)} (lista: npx tsx scripts/case-types.ts).`);

  const source = sourceFile(counts);
  writeFileSync(path.join(catalogPath, SOURCE_FILE), source);
  totalBytes += Buffer.byteLength(source);
  for (const file of [MANUAL_FILE, OVERRIDES_FILE]) totalBytes += statSync(path.join(catalogPath, file)).size;

  logger.info(
    `Total: ${corrected.products.length} peças importadas, ${manual.length} manuais, ` +
      `${corrected.applied.length} corrigidas, ${corrected.excluded.length} excluídas por override. ` +
      `data/catalog: ${formatKb(totalBytes)}.`,
  );
  if (totalBytes > MAX_CATALOG_BYTES) logger.warn(`Aviso: data/catalog passou de ${formatKb(MAX_CATALOG_BYTES)}.`);
}
