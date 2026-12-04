import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { IMPORTED_CATEGORY_IDS, type ImportedCategoryId } from "../src/lib/catalog/categories";
import { MAX_RECORD_BYTES } from "../src/lib/catalog/files";
import fixtures from "../src/lib/catalog/fixtures/opendb-records.json";
import { CatalogSourceSchema, GENERATED_FILE_NOTE, OVERSIZED_REASON } from "../src/lib/catalog/importer";
import { OPENDB_COMMIT, OPENDB_FOLDER_BY_CATEGORY, OPENDB_LICENSE } from "../src/lib/catalog/opendb";
import { CatalogFileSchema, type Product } from "../src/lib/catalog/product";
import { checkoutProblem } from "./opendb-checkout";
import { opendbDir } from "./paths";
import { CHANGES, SeedError, runSeed } from "./seed";
import { commitAll } from "./test-repo";

/**
 * Roda o seed de verdade (scripts/seed.ts) numa pasta temporária, com uma base
 * falsa montada das fixtures e commitada num repositório git. Não toca em
 * data/catalog nem em .data/opendb do projeto.
 */
const TIMEOUT_MS = 60_000;

/** Formatação própria: se o seed regravar o arquivo, os bytes mudam. */
const LAMP = {
  id: "luminaria-teste",
  categoria: "lamp",
  nome: "Luminária teste",
  marca: "Genérica",
  specs: {},
  modelo_3d_id: "lamp_desk",
  params_3d: {},
  fonte: "manual",
};
const MANUAL_TEXT = `{\n\t"_leia_me": "manual de teste",\n\t"produtos": [ ${JSON.stringify(LAMP)} ]\n}   \n`;

function fixtureId(category: ImportedCategoryId, index: number): string {
  const found = fixtures[category][index];
  if (!found) throw new Error(`fixture ${category}[${index}] não existe`);
  return found.opendb_id;
}

const CPU_ID = fixtureId("cpu", 0);
const FILTERED_CPU_ID = fixtureId("cpu", 2);
const MOUSE_ID = fixtureId("mouse", 0);
const HEADSET_ID = fixtureId("headset", 0);

interface WorkspaceOptions {
  manual?: string;
  overrides?: Record<string, unknown>;
  /** Escreve arquivos extras em `.data/opendb/open-db` antes do commit. */
  extra?: (openDb: string) => void;
  /** Mexe em `.data/opendb` depois do commit (base alterada à mão). */
  tamper?: (opendb: string) => void;
  /** Confere a base contra o commit fixo de verdade, não o commit de teste. */
  realCommit?: boolean;
}

interface Workspace {
  dir: string;
  commit: string;
  options: WorkspaceOptions;
}

const workspaces: string[] = [];

afterEach(() => {
  for (const dir of workspaces.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function createWorkspace(options: WorkspaceOptions = {}): Workspace {
  const dir = mkdtempSync(path.join(os.tmpdir(), "setupscape-seed-"));
  workspaces.push(dir);

  const opendb = opendbDir(dir);
  for (const category of IMPORTED_CATEGORY_IDS) {
    const folder = path.join(opendb, "open-db", OPENDB_FOLDER_BY_CATEGORY[category]);
    mkdirSync(folder, { recursive: true });
    for (const record of fixtures[category]) {
      writeFileSync(path.join(folder, `${record.opendb_id}.json`), JSON.stringify(record));
    }
  }
  writeFileSync(path.join(opendb, "LICENSE.txt"), "ODC-By 1.0\n");
  options.extra?.(path.join(opendb, "open-db"));
  const commit = commitAll(opendb);
  options.tamper?.(opendb);

  const catalog = catalogDir(dir);
  mkdirSync(catalog, { recursive: true });
  writeFileSync(path.join(catalog, "manual.json"), options.manual ?? MANUAL_TEXT);
  writeFileSync(
    path.join(catalog, "overrides.json"),
    JSON.stringify({ overrides: options.overrides ?? {} }),
  );
  return { dir, commit, options };
}

function catalogDir(dir: string): string {
  return path.join(dir, "data", "catalog");
}

function seed({ dir, commit, options }: Workspace) {
  const warnings: string[] = [];
  runSeed({
    root: dir,
    checkOpendb: options.realCommit ? undefined : (opendb) => checkoutProblem(opendb, commit),
    logger: { info: () => {}, warn: (message) => warnings.push(message) },
  });
  return { warnings };
}

function seedError(workspace: Workspace): unknown {
  try {
    seed(workspace);
  } catch (error) {
    return error;
  }
  throw new Error("o seed deveria ter falhado");
}

function readText(dir: string, file: string): string {
  return readFileSync(path.join(catalogDir(dir), file), "utf8");
}

function readCategory(dir: string, category: ImportedCategoryId): Product[] {
  return CatalogFileSchema.parse(JSON.parse(readText(dir, `${category}.json`))).produtos;
}

function readSource(dir: string) {
  return CatalogSourceSchema.parse(JSON.parse(readText(dir, "source.json")));
}

function manualWith(products: unknown[]): string {
  return JSON.stringify({ produtos: products });
}

/** Arquivo da base com o mesmo opendb_id de outra peça, mas outro nome. */
function sameIdRecord(category: ImportedCategoryId, index: number, id: string, name: string) {
  const record = fixtures[category][index];
  if (!record) throw new Error(`fixture ${category}[${index}] não existe`);
  return JSON.stringify({ ...record, opendb_id: id, metadata: { ...record.metadata, name } });
}

describe("seed do catálogo (scripts/seed.ts)", () => {
  it(
    "gera um arquivo válido por categoria, aplica overrides, avisa id desconhecido e não regrava manual.json",
    () => {
      const workspace = createWorkspace({
        overrides: {
          [MOUSE_ID]: { nome: "Mouse corrigido", specs: { peso_g: 60 } },
          [HEADSET_ID]: { excluir: true },
          [FILTERED_CPU_ID]: { nome: "Xeon que o filtro tirou" },
        },
        extra: (openDb) => {
          writeFileSync(path.join(openDb, "CPU", "LEIA-ME.json"), "{}");
          writeFileSync(
            path.join(openDb, "CPU", "ffffffff-ffff-4fff-8fff-ffffffffffff.json"),
            "{ quebrado",
          );
        },
      });
      const { dir } = workspace;

      const { warnings } = seed(workspace);
      expect(warnings).toContain(
        `Aviso: override ${FILTERED_CPU_ID} não corresponde a nenhuma peça importada.`,
      );
      expect(readText(dir, "manual.json")).toBe(MANUAL_TEXT);

      for (const category of IMPORTED_CATEGORY_IDS) {
        const file = CatalogFileSchema.parse(JSON.parse(readText(dir, `${category}.json`)));
        expect(file._leia_me).toBe(GENERATED_FILE_NOTE);
        for (const product of file.produtos) {
          expect(product.categoria).toBe(category);
          expect(product.fonte).toBe("buildcores-open-db");
        }
      }
      expect(readCategory(dir, "cpu").map((p) => p.id)).toEqual([fixtureId("cpu", 1), CPU_ID]);
      expect(readCategory(dir, "mouse")).toMatchObject([
        { id: MOUSE_ID, nome: "Mouse corrigido", specs: { peso_g: 60 } },
      ]);
      expect(readCategory(dir, "headset")).toEqual([]);

      const source = readSource(dir);
      expect(source.commit).toBe(OPENDB_COMMIT);
      expect(source.licenca.url).toBe(OPENDB_LICENSE.url);
      expect(source.atribuicao).toContain(OPENDB_LICENSE.url);
      expect(source.mudancas).toEqual(CHANGES);
      expect(source.contagens.cpu).toMatchObject({
        lidos: 4,
        importados: 2,
        filtrados: 1,
        invalidos: 1,
        motivos_invalido: { "JSON inválido": 1 },
      });
      expect(source.contagens.mouse).toMatchObject({ importados: 1, corrigidos: 1 });
      expect(source.contagens.headset).toMatchObject({ importados: 0, excluidos: 1 });
      for (const category of IMPORTED_CATEGORY_IDS) {
        const counts = source.contagens[category];
        expect(counts.importados + counts.filtrados + counts.invalidos + counts.excluidos).toBe(
          counts.lidos,
        );
      }
    },
    TIMEOUT_MS,
  );

  it(
    "mudancas registra o encurtamento dos nomes de gabinete e o diferencial entre parênteses",
    () => {
      const shortening = CHANGES.find((change) => change.includes('"with"'));
      expect(shortening).toMatch(/gabinete/);
      expect(shortening).toMatch(/painel lateral ou a cor .* entre parênteses/);
      expect(CHANGES.join(" ")).not.toMatch(/sem identificadores/);
    },
  );

  it(
    "rodar de novo gera os mesmos arquivos",
    () => {
      const workspace = createWorkspace();
      const snapshot = () => {
        const files = Object.fromEntries(
          readdirSync(catalogDir(workspace.dir)).map((name) => [name, readText(workspace.dir, name)]),
        );
        const source = JSON.parse(files["source.json"] ?? "{}") as Record<string, unknown>;
        delete source.importado_em;
        return { ...files, "source.json": source };
      };

      seed(workspace);
      const first = snapshot();
      seed(workspace);
      expect(snapshot()).toEqual(first);
    },
    TIMEOUT_MS,
  );

  it(
    "registro acima do limite de tamanho conta com motivo próprio",
    () => {
      const workspace = createWorkspace({
        extra: (openDb) =>
          writeFileSync(
            path.join(openDb, "Mouse", "cccccccc-cccc-4ccc-8ccc-cccccccccccc.json"),
            `{"x":"${"a".repeat(MAX_RECORD_BYTES)}"}`,
          ),
      });
      seed(workspace);
      expect(readSource(workspace.dir).contagens.mouse.motivos_invalido).toEqual({
        [OVERSIZED_REASON]: 1,
      });
    },
    TIMEOUT_MS,
  );

  const failures: Array<[string, WorkspaceOptions, string]> = [
    ["base em outro commit", { realCommit: true }, "Rode npm run fetch:opendb"],
    [
      "registro da base alterado depois do checkout",
      {
        tamper: (opendb) =>
          writeFileSync(
            path.join(opendb, "open-db", "Mouse", `${MOUSE_ID}.json`),
            JSON.stringify({ ...fixtures.mouse[0], max_dpi: 99999 }),
          ),
      },
      "alterado(s) ou a mais",
    ],
    [
      "arquivo de terceiros na raiz da base",
      { tamper: (opendb) => writeFileSync(path.join(opendb, "AGENTS.md"), "instruções") },
      "fora das pastas da base: AGENTS.md",
    ],
    [
      "override que deixa a peça inválida",
      { overrides: { [MOUSE_ID]: { specs: { "Chave Ruim": 1 } } } },
      `override de ${MOUSE_ID} deixa a peça inválida`,
    ],
    [
      "campo desconhecido em overrides.json",
      { overrides: { [MOUSE_ID]: { preco: 100 } } },
      "overrides.json inválido",
    ],
    [
      "id repetido em manual.json",
      { manual: manualWith([LAMP, { ...LAMP, nome: "Outra luminária" }]) },
      "id repetido no catálogo: luminaria-teste",
    ],
    [
      "peça de manual.json sem fonte manual",
      { manual: manualWith([{ ...LAMP, id: CPU_ID, fonte: "buildcores-open-db" }]) },
      `manual.json: ${CPU_ID} precisa de "fonte": "manual"`,
    ],
    [
      "mesmo opendb_id em duas categorias",
      {
        extra: (openDb) =>
          writeFileSync(
            path.join(openDb, "GPU", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.json"),
            sameIdRecord("gpu", 0, CPU_ID, "Asus TUF GeForce RTX 4070 SUPER 12GB"),
          ),
      },
      `id repetido no catálogo: ${CPU_ID}`,
    ],
    [
      "mesmo opendb_id em dois arquivos da categoria com nomes diferentes",
      {
        extra: (openDb) =>
          writeFileSync(
            path.join(openDb, "Mouse", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.json"),
            sameIdRecord("mouse", 0, MOUSE_ID, "Logitech G Pro Gaming Mouse"),
          ),
      },
      `id repetido no catálogo: ${MOUSE_ID}`,
    ],
  ];

  it.each(failures)(
    "falha sem gravar nada: %s",
    (_, options, message) => {
      const manual = options.manual ?? MANUAL_TEXT;
      const workspace = createWorkspace(options);
      const error = seedError(workspace);
      expect(error).toBeInstanceOf(SeedError);
      expect((error as SeedError).message).toContain(message);
      expect(readdirSync(catalogDir(workspace.dir)).sort()).toEqual([
        "manual.json",
        "overrides.json",
      ]);
      expect(readText(workspace.dir, "manual.json")).toBe(manual);
    },
    TIMEOUT_MS,
  );
});
