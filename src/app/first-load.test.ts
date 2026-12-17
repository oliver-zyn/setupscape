import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/*
 * O JavaScript inicial do editor (`/`) não leva o three.js nem a pilha 3D:
 * eles chegam com a cena, que o `SceneView` carrega sob demanda
 * (`next/dynamic`). O three sozinho tem ~99 kB com gzip; entrou sem querer
 * porque a casca importava constantes de módulos que usam o three. Este teste
 * segue os imports estáticos de valor a partir da rota (os `import type` e os
 * `import()` dinâmicos ficam de fora) e reprova se algum chega à pilha 3D.
 */

const SRC = fileURLToPath(new URL("..", import.meta.url));
const ENTRIES = ["app/page.tsx", "app/layout.tsx"];
const HEAVY_3D = [/^three(\/|$)/, /^three-stdlib(\/|$)/, /^@react-three\//, /^postprocessing$/, /^n8ao$/, /^maath(\/|$)/];
const EXTENSIONS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

/** Os módulos que o arquivo importa como valor (import, export ... from), sem os só de tipo. */
function valueImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  const specifiers: string[] = [];
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause;
      if (clause?.isTypeOnly) continue;
      const named = clause?.namedBindings;
      const onlyTypes =
        clause !== undefined &&
        clause.name === undefined &&
        named !== undefined &&
        ts.isNamedImports(named) &&
        named.elements.length > 0 &&
        named.elements.every((element) => element.isTypeOnly);
      if (onlyTypes) continue;
      specifiers.push((statement.moduleSpecifier as ts.StringLiteral).text);
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier) {
      if (statement.isTypeOnly) continue;
      const clause = statement.exportClause;
      if (clause && ts.isNamedExports(clause) && clause.elements.every((element) => element.isTypeOnly)) continue;
      specifiers.push((statement.moduleSpecifier as ts.StringLiteral).text);
    }
  }
  return specifiers;
}

/** O arquivo do projeto de um import (`@/` ou relativo); pacotes, CSS e JSON ficam com `null`. */
function resolveLocal(from: string, specifier: string): string | null {
  if (/\.(css|json)$/.test(specifier)) return null;
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return null;
  if (/\.tsx?$/.test(base) && existsSync(base)) return base;
  const found = EXTENSIONS.map((extension) => base + extension).find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`import não resolvido: ${specifier} (em ${path.relative(SRC, from)})`);
  return found;
}

/** O caminho (do primeiro arquivo ao pacote) até um import da pilha 3D, ou `null`. */
function pathTo3d(entries: readonly string[]): string[] | null {
  const parent = new Map<string, string | null>();
  const queue: string[] = [];
  for (const entry of entries) {
    const file = path.join(SRC, entry);
    parent.set(file, null);
    queue.push(file);
  }
  const chain = (file: string) => {
    const files: string[] = [];
    for (let current: string | null | undefined = file; current; current = parent.get(current)) {
      files.unshift(path.relative(SRC, current).replaceAll("\\", "/"));
    }
    return files;
  };
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const specifier of valueImports(file)) {
      if (HEAVY_3D.some((pattern) => pattern.test(specifier))) return [...chain(file), specifier];
      const local = resolveLocal(file, specifier);
      if (local === null || parent.has(local)) continue;
      parent.set(local, file);
      queue.push(local);
    }
  }
  return null;
}

describe("JavaScript inicial do editor", () => {
  it("não importa o three.js nem a pilha 3D (a cena chega sob demanda)", () => {
    expect(pathTo3d(ENTRIES)).toBeNull();
  });

  it("acha o three quando um módulo do caminho o importa", () => {
    expect(pathTo3d(["components/scene/camera.ts"])).toEqual(["components/scene/camera.ts", "three"]);
  });
});
