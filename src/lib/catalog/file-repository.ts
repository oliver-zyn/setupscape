// Só servidor: lê data/catalog com node:fs. Nunca importe de um componente
// cliente; o navegador recebe só o que as rotas devolverem.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { IMPORTED_CATEGORY_IDS } from "./categories";
import { MANUAL_FILE, importedFileName } from "./files";
import { createMemoryCatalogRepository } from "./memory-repository";
import { CatalogFileSchema, type Product } from "./product";
import type { CatalogRepository } from "./repository";

export class CatalogLoadError extends Error {
  override name = "CatalogLoadError";
}

/** Os arquivos de peças: um por categoria importada, mais o manual. */
export const CATALOG_PRODUCT_FILES: readonly string[] = [
  ...IMPORTED_CATEGORY_IDS.map(importedFileName),
  MANUAL_FILE,
];

/**
 * Lê e valida todos os arquivos de peças de `dir`. Arquivo ausente, JSON
 * inválido, peça fora do schema ou id repetido entre arquivos viram
 * CatalogLoadError com o nome do arquivo.
 */
export async function loadCatalogProducts(dir: string): Promise<Product[]> {
  const files = await Promise.all(CATALOG_PRODUCT_FILES.map((name) => loadFile(dir, name)));
  const products: Product[] = [];
  const origin = new Map<string, string>();
  files.forEach((fileProducts, index) => {
    const name = CATALOG_PRODUCT_FILES[index] ?? "";
    for (const product of fileProducts) {
      const previous = origin.get(product.id);
      if (previous) {
        throw new CatalogLoadError(`id ${product.id} repetido em ${previous} e ${name}`);
      }
      origin.set(product.id, name);
      products.push(product);
    }
  });
  return products;
}

async function loadFile(dir: string, name: string): Promise<Product[]> {
  let text: string;
  try {
    text = await readFile(path.join(dir, name), "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CatalogLoadError(
      `não deu para ler ${name} do catálogo (rode npm run seed:catalog): ${reason}`,
    );
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new CatalogLoadError(`${name} não é um JSON válido`);
  }
  const parsed = CatalogFileSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new CatalogLoadError(`${name} inválido em ${issue?.path.join(".")}: ${issue?.message}`);
  }
  return parsed.data.produtos;
}

/**
 * Catálogo lido de `dir` (normalmente `data/catalog`) na primeira consulta e
 * mantido em memória pelo resto do processo. Se a leitura falhar, o erro chega
 * a quem consultou e a próxima consulta tenta ler de novo.
 */
export function createFileCatalogRepository(options: { dir: string }): CatalogRepository {
  let loading: Promise<CatalogRepository> | null = null;

  function repository(): Promise<CatalogRepository> {
    if (!loading) {
      const attempt = loadCatalogProducts(options.dir).then(createMemoryCatalogRepository);
      attempt.catch(() => {
        if (loading === attempt) loading = null;
      });
      loading = attempt;
    }
    return loading;
  }

  return {
    getById: async (id) => (await repository()).getById(id),
    getByIds: async (ids) => (await repository()).getByIds(ids),
    search: async (query) => (await repository()).search(query),
  };
}
