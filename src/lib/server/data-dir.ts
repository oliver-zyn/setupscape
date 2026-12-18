import "server-only";
import path from "node:path";

/** Pasta padrão dos dados de desenvolvimento (já está no .gitignore). */
const DEFAULT_DATA_DIR = ".data";

/** Onde DATA_DIR não pode ficar: `public` serviria os arquivos (links de login) a qualquer um; o resto é código. */
const FORBIDDEN_DATA_DIR_ROOTS = ["public", ".next", "src", "node_modules", ".git"];

export class DataDirError extends Error {
  override name = "DataDirError";
}

/**
 * Resolve `DATA_DIR` e exige uma subpasta de `root` fora de FORBIDDEN_DATA_DIR_ROOTS (sem diferenciar maiúsculas):
 * os adaptadores gravam e renomeiam ali, então `../..` ou `C:/` são recusados. Não segue links simbólicos.
 */
export function resolveDataDir(value: string | undefined, root: string): string {
  const raw = value?.trim() || DEFAULT_DATA_DIR;
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, raw);
  const relative = path.relative(resolvedRoot, resolved);
  const outside =
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative);
  if (outside) {
    throw new DataDirError(
      `DATA_DIR precisa ser uma subpasta do projeto (${resolvedRoot}); recebido: ${raw}`,
    );
  }
  const top = relative.split(path.sep)[0]?.toLowerCase() ?? "";
  if (FORBIDDEN_DATA_DIR_ROOTS.includes(top)) {
    throw new DataDirError(
      `DATA_DIR não pode ficar em ${top}/ (${FORBIDDEN_DATA_DIR_ROOTS.join(", ")}); recebido: ${raw}`,
    );
  }
  return resolved;
}
