import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { OPENDB_FOLDERS } from "../src/lib/catalog/opendb";

/**
 * Padrões do sparse-checkout (modo sem cone): só as pastas usadas e a licença.
 * Nada da raiz da base (README.md, AGENTS.md, CONTRIBUTING.md): texto de
 * terceiros no workspace pode ser lido como instrução por agentes.
 */
export const SPARSE_PATTERNS: readonly string[] = [
  ...OPENDB_FOLDERS.map((folder) => `/open-db/${folder}/`),
  "/LICENSE.txt",
];

export const LICENSE_FILE = "LICENSE.txt";

/** O que pode existir na raiz de `.data/opendb`. */
const ROOT_ENTRIES: ReadonlySet<string> = new Set([".git", "open-db", LICENSE_FILE]);

type ErrorOutput = "inherit" | "pipe";

/**
 * Roda o git do sistema no repositório `dir`, com argumentos fixos e
 * `--git-dir`/`--work-tree` explícitos: nunca sobe para o repositório do
 * projeto nem obedece a GIT_DIR do ambiente.
 */
export function git(dir: string, args: readonly string[], errors: ErrorOutput = "pipe"): string {
  return execFileSync("git", ["--git-dir", path.join(dir, ".git"), "--work-tree", dir, ...args], {
    cwd: dir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", errors],
  });
}

/**
 * Por que `dir` não é o checkout limpo de `commit`, ou `undefined` se for:
 * HEAD no commit, nada além das pastas da base e da licença na raiz, e
 * `git status` vazio (sem arquivo alterado, a mais ou ignorado).
 */
export function checkoutProblem(dir: string, commit: string): string | undefined {
  if (!existsSync(path.join(dir, ".git"))) return "não existe";

  let head: string;
  try {
    head = git(dir, ["rev-parse", "--verify", "HEAD"]).trim();
  } catch {
    return "não é um repositório git válido";
  }
  if (head !== commit) return `está no commit ${head.slice(0, 7)}, não no ${commit.slice(0, 7)}`;

  const extra = readdirSync(dir).filter((name) => !ROOT_ENTRIES.has(name));
  if (extra.length > 0) return `tem arquivos fora das pastas da base: ${extra.sort().join(", ")}`;

  const status = git(dir, ["status", "--porcelain=v1", "--untracked-files=all", "--ignored"]);
  const changed = status.split("\n").filter((line) => line !== "");
  if (changed.length > 0) {
    return `tem ${changed.length} arquivo(s) alterado(s) ou a mais, como ${changed[0]?.slice(3)}`;
  }
  return undefined;
}
