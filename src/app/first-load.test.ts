import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/*
 * O JavaScript inicial do editor (`/`) e do link público (`/s/[slug]`) não
 * leva o three.js nem a pilha 3D: eles chegam com a cena, que o `SceneView`
 * carrega sob demanda (`next/dynamic`). O three sozinho tem ~99 kB com gzip;
 * entrou sem querer porque a casca importava constantes de módulos que usam o
 * three. Este teste segue os imports estáticos de valor a partir da rota (os
 * `import type` e os `import()` dinâmicos ficam de fora) e reprova se algum
 * chega à pilha 3D, direto ou por um pacote que dependa do three.
 */

const SRC = fileURLToPath(new URL("..", import.meta.url));
const NODE_MODULES = path.join(SRC, "..", "node_modules");
const ROUTES: Readonly<Record<string, readonly string[]>> = {
  "/": ["app/page.tsx", "app/layout.tsx"],
  "/s/[slug]": ["app/s/[slug]/page.tsx", "app/layout.tsx"],
};
const HEAVY_3D = [/^three(\/|$)/, /^three-stdlib(\/|$)/, /^@react-three\//, /^postprocessing$/, /^n8ao$/, /^maath(\/|$)/];
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
const RESOLVE_SUFFIXES = [...SOURCE_EXTENSIONS, ...SOURCE_EXTENSIONS.map((extension) => `/index${extension}`)];
/** Estilos, dados e imagens: folhas do grafo, sem imports. */
const LEAF = /\.(css|json|svg|png|jpe?g|webp|gif|avif|ico|woff2?|ttf)$/;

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

/** O arquivo do projeto de um import (`@/` ou relativo); pacotes e folhas (CSS, JSON, imagens) ficam com `null`. */
function resolveLocal(from: string, specifier: string): string | null {
  if (LEAF.test(specifier)) return null;
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return null;
  if (SOURCE_EXTENSIONS.includes(path.extname(base)) && existsSync(base)) return base;
  const found = RESOLVE_SUFFIXES.map((suffix) => base + suffix).find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`import não resolvido: ${specifier} (em ${path.relative(SRC, from)})`);
  return found;
}

const packageCache = new Map<string, boolean>();

/** Se um pacote do npm depende da pilha 3D (nas `dependencies` ou nas `peerDependencies`). */
function packageNeeds3d(specifier: string): boolean {
  if (specifier.startsWith("node:")) return false;
  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
  const cached = packageCache.get(name);
  if (cached !== undefined) return cached;
  const manifest = path.join(NODE_MODULES, name, "package.json");
  let needs = false;
  if (existsSync(manifest)) {
    const json = JSON.parse(readFileSync(manifest, "utf8")) as Record<string, Record<string, string> | undefined>;
    const dependencies = [...Object.keys(json.dependencies ?? {}), ...Object.keys(json.peerDependencies ?? {})];
    needs = dependencies.some((dependency) => HEAVY_3D.some((pattern) => pattern.test(dependency)));
  }
  packageCache.set(name, needs);
  return needs;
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
      const local = resolveLocal(file, specifier);
      if (local === null) {
        const bare = !LEAF.test(specifier) && !specifier.startsWith(".") && !specifier.startsWith("@/");
        if (bare && (HEAVY_3D.some((pattern) => pattern.test(specifier)) || packageNeeds3d(specifier))) {
          return [...chain(file), specifier];
        }
        continue;
      }
      if (parent.has(local)) continue;
      parent.set(local, file);
      queue.push(local);
    }
  }
  return null;
}

describe("JavaScript inicial das páginas", () => {
  it.each(Object.entries(ROUTES))("%s não importa o three.js nem a pilha 3D (a cena chega sob demanda)", (_, entries) => {
    expect(pathTo3d(entries)).toBeNull();
  });

  it("acha o three quando um módulo do caminho o importa", () => {
    expect(pathTo3d(["components/scene/camera.ts"])).toEqual(["components/scene/camera.ts", "three"]);
  });

  it("acha um pacote que depende do three", () => {
    expect(packageNeeds3d("@react-three/drei")).toBe(true);
    expect(packageNeeds3d("zustand")).toBe(false);
    expect(packageNeeds3d("@base-ui/react/drawer")).toBe(false);
  });
});
