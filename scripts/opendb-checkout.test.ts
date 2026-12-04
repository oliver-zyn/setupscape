import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { OPENDB_FOLDERS } from "../src/lib/catalog/opendb";
import { SPARSE_PATTERNS, checkoutProblem } from "./opendb-checkout";
import { commitAll } from "./test-repo";

const TIMEOUT_MS = 30_000;
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "setupscape-opendb-"));
  dirs.push(dir);
  return dir;
}

/** Base falsa com uma pasta, um registro e a licença, commitada. */
function cleanCheckout(): { dir: string; commit: string } {
  const dir = tempDir();
  mkdirSync(path.join(dir, "open-db", "CPU"), { recursive: true });
  writeFileSync(path.join(dir, "open-db", "CPU", "registro.json"), "{}\n");
  writeFileSync(path.join(dir, "open-db", "CPU", ".gitignore"), "*.tmp\n");
  writeFileSync(path.join(dir, "LICENSE.txt"), "licença\n");
  return { dir, commit: commitAll(dir) };
}

describe("SPARSE_PATTERNS", () => {
  it("baixa só as pastas usadas e a licença, nada da raiz da base", () => {
    expect(SPARSE_PATTERNS).toEqual([
      ...OPENDB_FOLDERS.map((folder) => `/open-db/${folder}/`),
      "/LICENSE.txt",
    ]);
    for (const pattern of SPARSE_PATTERNS) {
      expect(pattern.startsWith("/open-db/") || pattern === "/LICENSE.txt", pattern).toBe(true);
      expect(pattern).not.toMatch(/\*|\.md$/i);
    }
  });
});

describe("checkoutProblem", () => {
  it(
    "checkout limpo no commit não tem problema",
    () => {
      const { dir, commit } = cleanCheckout();
      expect(checkoutProblem(dir, commit)).toBeUndefined();
    },
    TIMEOUT_MS,
  );

  it("pasta sem .git ou com .git inválido", () => {
    const dir = tempDir();
    expect(checkoutProblem(path.join(dir, "nada"), "0".repeat(40))).toBe("não existe");
    mkdirSync(path.join(dir, ".git"));
    expect(checkoutProblem(dir, "0".repeat(40))).toBe("não é um repositório git válido");
  });

  it(
    "outro commit",
    () => {
      const { dir, commit } = cleanCheckout();
      const other = commit.startsWith("0") ? "1".repeat(40) : "0".repeat(40);
      expect(checkoutProblem(dir, other)).toBe(
        `está no commit ${commit.slice(0, 7)}, não no ${other.slice(0, 7)}`,
      );
    },
    TIMEOUT_MS,
  );

  it.each<[string, (dir: string) => void, RegExp]>([
    [
      "AGENTS.md na raiz",
      (dir) => writeFileSync(path.join(dir, "AGENTS.md"), "instruções"),
      /fora das pastas da base: AGENTS\.md/,
    ],
    [
      "registro alterado",
      (dir) => writeFileSync(path.join(dir, "open-db", "CPU", "registro.json"), '{"a":1}\n'),
      /1 arquivo\(s\) alterado\(s\) ou a mais, como open-db\/CPU\/registro\.json/,
    ],
    [
      "registro a mais",
      (dir) => writeFileSync(path.join(dir, "open-db", "CPU", "novo.json"), "{}"),
      /como open-db\/CPU\/novo\.json/,
    ],
    [
      "arquivo ignorado pelo .gitignore da base",
      (dir) => writeFileSync(path.join(dir, "open-db", "CPU", "escondido.tmp"), "x"),
      /como open-db\/CPU\/escondido\.tmp/,
    ],
  ])(
    "recusa %s",
    (_, change, message) => {
      const { dir, commit } = cleanCheckout();
      change(dir);
      expect(checkoutProblem(dir, commit)).toMatch(message);
    },
    TIMEOUT_MS,
  );
});
