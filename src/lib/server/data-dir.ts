// Só servidor: resolve caminhos do disco a partir de variáveis de ambiente.
import "server-only";
import path from "node:path";

/** Pasta padrão dos dados de desenvolvimento (já está no .gitignore). */
export const DEFAULT_DATA_DIR = ".data";

/**
 * Pastas do projeto onde DATA_DIR não pode ficar (nem em subpastas): `public`
 * serviria os arquivos (links mágicos de login) para qualquer um; as outras
 * são código, build ou ferramentas.
 */
export const FORBIDDEN_DATA_DIR_ROOTS = ["public", ".next", "src", "node_modules", ".git"];

export class DataDirError extends Error {
  override name = "DataDirError";
}

/**
 * Resolve `DATA_DIR` (relativo ou absoluto) e exige que fique numa subpasta de
 * `root`: os adaptadores em arquivo gravam e renomeiam arquivos ali, então um
 * valor como `../..` ou `C:/` é recusado, assim como as pastas de
 * FORBIDDEN_DATA_DIR_ROOTS (sem diferenciar maiúsculas, como no Windows).
 * Links simbólicos não são seguidos.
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
