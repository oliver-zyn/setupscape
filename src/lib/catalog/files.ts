import type { ImportedCategoryId } from "./categories";

/** Pasta do catálogo, relativa à raiz do projeto. */
export const CATALOG_DIR = "data/catalog";

/** Peças cadastradas à mão. O seed só lê, nunca sobrescreve. */
export const MANUAL_FILE = "manual.json";

/** Correções por id aplicadas pelo seed sobre as peças importadas. */
export const OVERRIDES_FILE = "overrides.json";

/** Origem, licença, filtros e contagens da última importação. */
export const SOURCE_FILE = "source.json";

/** Limites de tamanho para o catálogo continuar leve no navegador. */
export const MAX_FILE_BYTES = 1.5 * 1024 * 1024;
export const MAX_CATALOG_BYTES = 6 * 1024 * 1024;

/** Registro da base acima disto nem é lido: nenhum registro real chega perto. */
export const MAX_RECORD_BYTES = 512 * 1024;

export function importedFileName(category: ImportedCategoryId): string {
  return `${category}.json`;
}
