import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { isErrorCode, writeFileAtomic } from "../server/file-store";
import type { SetupImageStore } from "./setup-image";
import { isValidSlug } from "./slug";

/** Pasta das imagens dentro de DATA_DIR: `<dir>/setup-images/<slug>.jpg`. */
export const SETUP_IMAGES_DIR = "setup-images";

export interface FileSetupImageStoreOptions {
  /** Pasta já validada (veja resolveDataDir). */
  dir: string;
}

/** Uma imagem por slug, gravada de uma vez; o nome do arquivo só vem de slug válido, nunca de caminho de fora. */
export function createFileSetupImageStore(options: FileSetupImageStoreOptions): SetupImageStore {
  const folder = path.join(options.dir, SETUP_IMAGES_DIR);
  const fileOf = (slug: string) => path.join(folder, `${slug}.jpg`);

  return {
    async save(slug, image) {
      if (!isValidSlug(slug)) throw new Error(`slug inválido para a imagem: ${String(slug)}`);
      await writeFileAtomic(fileOf(slug), image);
    },

    async get(slug) {
      if (!isValidSlug(slug)) return null;
      try {
        return new Uint8Array(await readFile(fileOf(slug)));
      } catch (error) {
        if (isErrorCode(error, "ENOENT")) return null;
        throw error;
      }
    },
  };
}
