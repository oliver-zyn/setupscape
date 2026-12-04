/**
 * Baixa da buildcores-open-db só as pastas usadas pelo catálogo e a licença,
 * no commit fixo (ODC-By), para `.data/opendb/`. Usa o git do sistema com
 * clone parcial (sem blobs fora das pastas) e sparse-checkout sem cone, para
 * nenhum arquivo da raiz da base (README, AGENTS.md...) chegar ao workspace.
 *
 * Os arquivos baixados são dados não confiáveis: o seed só os lê como JSON e
 * os valida. Links simbólicos viram arquivos comuns (core.symlinks=false) e
 * nenhum hook ou script do repositório é executado.
 *
 * Uso: npm run fetch:opendb
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import {
  OPENDB_COMMIT,
  OPENDB_COMMIT_DATE,
  OPENDB_FOLDERS,
  OPENDB_LICENSE_CHANGE_DATE,
  OPENDB_REPOSITORY,
} from "../src/lib/catalog/opendb";
import { LICENSE_FILE, SPARSE_PATTERNS, checkoutProblem, git } from "./opendb-checkout";
import { PROJECT_ROOT, opendbDir } from "./paths";

const TARGET_DIR = opendbDir(PROJECT_ROOT);

/** Antes de apagar: a raiz calculada precisa ser mesmo este projeto. */
function assertProjectRoot(): void {
  const packageFile = path.join(PROJECT_ROOT, "package.json");
  const name = existsSync(packageFile)
    ? (JSON.parse(readFileSync(packageFile, "utf8")) as { name?: unknown }).name
    : undefined;
  if (name !== "setupscape") {
    throw new Error(`${PROJECT_ROOT} não parece a raiz do Setupscape; nada foi apagado.`);
  }
}

function setSparsePatterns(): void {
  git(TARGET_DIR, ["sparse-checkout", "set", "--no-cone", ...SPARSE_PATTERNS], "inherit");
}

/** Reaproveita o checkout se já estiver limpo no commit, com os padrões atuais. */
function reuseCheckout(): boolean {
  if (!existsSync(path.join(TARGET_DIR, ".git"))) return false;
  try {
    setSparsePatterns();
  } catch {
    return false;
  }
  const problem = checkoutProblem(TARGET_DIR, OPENDB_COMMIT);
  if (problem) console.log(`.data/opendb ${problem}; baixando de novo.`);
  return problem === undefined;
}

function download(): void {
  assertProjectRoot();
  rmSync(TARGET_DIR, { recursive: true, force: true });
  mkdirSync(TARGET_DIR, { recursive: true });
  execFileSync("git", ["init", "--quiet", TARGET_DIR], { stdio: ["ignore", "ignore", "inherit"] });
  git(TARGET_DIR, ["config", "core.symlinks", "false"]);
  git(TARGET_DIR, ["config", "core.longpaths", "true"]);
  git(TARGET_DIR, ["remote", "add", "origin", `${OPENDB_REPOSITORY}.git`]);
  setSparsePatterns();
  console.log(`Baixando ${OPENDB_REPOSITORY} no commit ${OPENDB_COMMIT}...`);
  git(
    TARGET_DIR,
    ["fetch", "--quiet", "--depth=1", "--filter=blob:none", "origin", OPENDB_COMMIT],
    "inherit",
  );
  git(TARGET_DIR, ["checkout", "--quiet", "--detach", OPENDB_COMMIT], "inherit");
}

/** Confere o resultado: checkout limpo, pastas e licença presentes, data do commit. */
function verify(): void {
  const problem = checkoutProblem(TARGET_DIR, OPENDB_COMMIT);
  if (problem) throw new Error(`.data/opendb ${problem}.`);

  for (const folder of OPENDB_FOLDERS) {
    if (!existsSync(path.join(TARGET_DIR, "open-db", folder))) {
      throw new Error(`Pasta open-db/${folder} não existe no commit ${OPENDB_COMMIT}.`);
    }
  }
  if (!existsSync(path.join(TARGET_DIR, LICENSE_FILE))) {
    throw new Error(`${LICENSE_FILE} não existe no commit ${OPENDB_COMMIT}.`);
  }

  const date = git(TARGET_DIR, ["show", "--no-patch", "--format=%cs", "HEAD"]).trim();
  if (date !== OPENDB_COMMIT_DATE || date >= OPENDB_LICENSE_CHANGE_DATE) {
    throw new Error(
      `Commit de ${date}; esperado ${OPENDB_COMMIT_DATE}, antes de ${OPENDB_LICENSE_CHANGE_DATE} (ODC-By).`,
    );
  }
}

function main(): void {
  if (reuseCheckout()) {
    console.log(`Base já está no commit ${OPENDB_COMMIT}. Nada a baixar.`);
  } else {
    download();
  }
  verify();
  console.log(`Pronto: ${OPENDB_FOLDERS.length} pastas e ${LICENSE_FILE} em ${TARGET_DIR}.`);
}

try {
  main();
} catch (error) {
  console.error(`Erro: ${(error as Error).message}`);
  process.exit(1);
}
