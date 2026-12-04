import type { ImportedCategoryId } from "./categories";

/**
 * Origem fixa da base aberta de peças.
 *
 * A buildcores-open-db passou a aplicar CC BY-NC-SA 4.0 ao material novo a
 * partir de 05/10/2026. O material publicado antes continua sob ODC-By 1.0,
 * por isso a importação fica presa a este commit (04/09/2026). Não troque o
 * commit sem conferir a licença do repositório na data dele.
 */
export const OPENDB_REPOSITORY = "https://github.com/buildcores/buildcores-open-db";
export const OPENDB_COMMIT = "2ec94628fa91bcd175742da900b89d56ddcb810d";
export const OPENDB_COMMIT_DATE = "2026-09-04";
export const OPENDB_COMMIT_SHORT = OPENDB_COMMIT.slice(0, 7);

/** Primeiro dia da licença CC BY-NC-SA 4.0: o commit fixo precisa ser anterior. */
export const OPENDB_LICENSE_CHANGE_DATE = "2026-10-05";

export const OPENDB_LICENSE = {
  name: "ODC-By 1.0",
  url: "https://opendatacommons.org/licenses/by/1-0/",
} as const;

/** Pasta de `open-db/` de onde vem cada categoria importada. */
export const OPENDB_FOLDER_BY_CATEGORY = {
  pc_case: "PCCase",
  cpu: "CPU",
  gpu: "GPU",
  ram: "RAM",
  storage: "Storage",
  psu: "PSU",
  monitor: "Monitor",
  keyboard: "Keyboard",
  mouse: "Mouse",
  chair: "Chair",
  headset: "Headphones",
} as const satisfies Record<ImportedCategoryId, string>;

export const OPENDB_FOLDERS = Object.values(OPENDB_FOLDER_BY_CATEGORY);
