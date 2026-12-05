// Só servidor: grava em disco com node:fs. Adaptador de desenvolvimento, como
// o dos setups; em produção entra o armazenamento de arquivos do servidor.
import "server-only";
import { readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { isErrorCode, writeFileAtomic } from "../server/file-store";
import type { SetupImageStore } from "./setup-image";
import { isValidSlug } from "./slug";

/** Pasta das imagens dentro de DATA_DIR: `<dir>/setup-images/<slug>.jpg`. */
export const SETUP_IMAGES_DIR = "setup-images";

const IMAGE_FILE = /^([0-9A-Za-z]{10})\.jpg$/;

export interface FileSetupImageStoreOptions {
  /** Pasta já validada (veja resolveDataDir). */
  dir: string;
}

/**
 * Uma imagem por slug, gravada de uma vez (temporário + rename). O nome do
 * arquivo vem só de slug válido (`isValidSlug`): nada de caminho vindo de
 * fora. Slug inválido lança ao guardar e não acha nada ao ler ou apagar.
 */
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

    async delete(slug) {
      if (!isValidSlug(slug)) return;
      try {
        await unlink(fileOf(slug));
      } catch (error) {
        if (!isErrorCode(error, "ENOENT")) throw error;
      }
    },

    async listSlugs() {
      let names: string[];
      try {
        names = await readdir(folder);
      } catch (error) {
        if (isErrorCode(error, "ENOENT")) return [];
        throw error;
      }
      return names.flatMap((name) => {
        const slug = IMAGE_FILE.exec(name)?.[1];
        return slug === undefined ? [] : [slug];
      });
    },
  };
}
