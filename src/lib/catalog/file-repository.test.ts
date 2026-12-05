import { mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CATALOG_PRODUCT_FILES,
  CatalogLoadError,
  createFileCatalogRepository,
  loadCatalogProducts,
} from "./file-repository";
import { CATALOG_DIR, MANUAL_FILE } from "./files";
import { describeProduct, groupProducts } from "./display";
import { facetsFor } from "./facets";
import type { Product } from "./product";
import type { CatalogRepository, CatalogSearchQuery } from "./repository";

const GPU_ID = "00000000-0000-4000-8000-000000000001";

function gpu(nome: string, id = GPU_ID) {
  return {
    id,
    categoria: "gpu",
    nome,
    marca: "NVIDIA",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    fonte: "buildcores-open-db",
  };
}

const LAMP = {
  id: "luminaria-teste",
  categoria: "lamp",
  nome: "Luminária teste",
  marca: "Genérica",
  specs: {},
  modelo_3d_id: "lamp_desk",
  params_3d: {},
  fonte: "manual",
};

let dir: string;

async function writeCatalogFile(name: string, produtos: unknown[]) {
  await writeFile(path.join(dir, name), JSON.stringify({ produtos }), "utf8");
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-catalogo-"));
  for (const name of CATALOG_PRODUCT_FILES) await writeCatalogFile(name, []);
  await writeCatalogFile("gpu.json", [gpu("GeForce RTX 4070")]);
  await writeCatalogFile(MANUAL_FILE, [LAMP]);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createFileCatalogRepository", () => {
  it("lê os arquivos das categorias e o manual.json", async () => {
    const repo = createFileCatalogRepository({ dir });
    expect((await repo.getById(GPU_ID))?.nome).toBe("GeForce RTX 4070");
    expect((await repo.getById("luminaria-teste"))?.categoria).toBe("lamp");
    const found = await repo.search({ categoria: "lamp", texto: "luminaria" });
    expect(found.total).toBe(1);
  });

  it("lê uma vez por instância e guarda em memória", async () => {
    const repo = createFileCatalogRepository({ dir });
    await repo.getById(GPU_ID);
    await writeCatalogFile("gpu.json", [gpu("Outro nome")]);
    expect((await repo.getById(GPU_ID))?.nome).toBe("GeForce RTX 4070");
  });

  it("arquivo ausente vira erro com o nome dele, e a próxima consulta tenta de novo", async () => {
    await unlink(path.join(dir, "cpu.json"));
    const repo = createFileCatalogRepository({ dir });
    await expect(repo.getById(GPU_ID)).rejects.toThrow(CatalogLoadError);
    await expect(repo.getById(GPU_ID)).rejects.toThrow(/cpu\.json/);
    await writeCatalogFile("cpu.json", []);
    expect(await repo.getById(GPU_ID)).not.toBeNull();
  });

  it("recusa JSON inválido", async () => {
    await writeFile(path.join(dir, MANUAL_FILE), "{ quebrado", "utf8");
    const repo = createFileCatalogRepository({ dir });
    await expect(repo.search({ categoria: "lamp" })).rejects.toThrow(
      /manual\.json não é um JSON/,
    );
  });

  it("recusa peça fora do schema, apontando o campo", async () => {
    await writeCatalogFile("gpu.json", [{ ...gpu("Sem marca"), marca: "" }]);
    const repo = createFileCatalogRepository({ dir });
    await expect(repo.getById(GPU_ID)).rejects.toThrow(/gpu\.json inválido em produtos\.0\.marca/);
  });

  it("recusa id repetido entre arquivos", async () => {
    await writeCatalogFile("monitor.json", [{ ...gpu("Repetida"), categoria: "monitor" }]);
    const repo = createFileCatalogRepository({ dir });
    await expect(repo.getById(GPU_ID)).rejects.toThrow(/repetido em gpu\.json e monitor\.json/);
  });
});

describe("catálogo real em data/catalog", () => {
  const realDir = path.resolve(fileURLToPath(new URL("../../../", import.meta.url)), CATALOG_DIR);
  const repo = createFileCatalogRepository({ dir: realDir });

  it("busca GPUs por texto sem diferenciar maiúsculas", async () => {
    const result = await repo.search({ categoria: "gpu", texto: "RTX 4070", limite: 50 });
    expect(result.total).toBeGreaterThan(0);
    // A página tem até 50 grupos de variantes, com todas as peças de cada um.
    expect(groupProducts(result.produtos).length).toBeLessThanOrEqual(50);
    for (const product of result.produtos) {
      expect(product.categoria).toBe("gpu");
      const text = `${product.nome} ${product.marca}`.toLowerCase();
      expect(text).toContain("rtx");
      expect(text).toContain("4070");
    }
  });

  it("acha peças manuais por id", async () => {
    const [first] = await repo.getByIds(["luminaria-articulada-preta"]);
    expect(first?.fonte).toBe("manual");
  });
});

describe("filtros no catálogo real de monitores", () => {
  const realDir = path.resolve(fileURLToPath(new URL("../../../", import.meta.url)), CATALOG_DIR);
  const repo = createFileCatalogRepository({ dir: realDir });
  const monitorsPromise = loadCatalogProducts(realDir).then((products) =>
    products.filter((product) => product.categoria === "monitor"),
  );

  /** Todas as páginas da busca, em grupos de 50. */
  async function everything(repository: CatalogRepository, query: CatalogSearchQuery): Promise<Product[]> {
    const found: Product[] = [];
    for (let offset = 0; ; offset += 50) {
      const page = await repository.search({ ...query, limite: 50, offset });
      found.push(...page.produtos);
      if (offset + 50 >= page.total) return found;
    }
  }

  const groupCount = (products: readonly Product[]) =>
    new Set(products.map((product) => describeProduct(product).groupKey)).size;
  const ids = (products: readonly Product[]) => products.map((product) => product.id).sort();
  const ultrawideCurved = (product: Product) =>
    ["21:9", "32:9"].includes(String(product.specs.proporcao)) && product.specs.curvo === true;

  it("Ultrawide + Curvo dá exatamente os monitores 21:9 ou 32:9 curvos", async () => {
    const expected = (await monitorsPromise).filter(ultrawideCurved);
    expect(expected.length).toBeGreaterThan(100);
    const result = await repo.search({ categoria: "monitor", facetas: ["ultrawide", "curvo"] });
    expect(result.total).toBe(groupCount(expected));
    const counts = new Map(result.facetas.map(({ id, total }) => [id, total]));
    expect(counts.get("ultrawide")).toBe(result.total);
    expect(counts.get("curvo")).toBe(result.total);
    const found = await everything(repo, { categoria: "monitor", facetas: ["ultrawide", "curvo"] });
    expect(ids(found)).toEqual(ids(expected));
  });

  it("cada chip conta os grupos com alguma peça que entra nele", async () => {
    const monitors = await monitorsPromise;
    const result = await repo.search({ categoria: "monitor" });
    expect(result.total).toBe(groupCount(monitors));
    for (const facet of facetsFor("monitor")) {
      const count = result.facetas.find(({ id }) => id === facet.id)?.total;
      expect(count, facet.id).toBe(groupCount(monitors.filter((product) => facet.matches(product))));
      expect(count, facet.id).toBeGreaterThan(0);
    }
  });

  it('"27 4k" lista os 4K de 26,5" a 27,9"', async () => {
    const found = await everything(repo, { categoria: "monitor", texto: "27 4k" });
    const expected = (await monitorsPromise).filter(
      ({ specs }) =>
        typeof specs.tamanho_pol === "number" &&
        specs.tamanho_pol >= 26.5 &&
        specs.tamanho_pol <= 27.9 &&
        specs.resolucao === "3840x2160",
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(ids(found)).toEqual(ids(expected));
  });

  it('"mesh" acha a frente de malha e também "Mesh" no nome; o chip Malha segue estrito', async () => {
    const mesh = await everything(repo, { categoria: "pc_case", texto: "mesh" });
    expect(mesh.map((product) => product.nome)).toContain("Azza Aero ATX Mid Tower Black Mesh Side Panel");
    const result = await repo.search({ categoria: "pc_case", texto: "mesh" });
    const malha = await repo.search({ categoria: "pc_case", facetas: ["malha"] });
    expect(result.total).toBeGreaterThan(malha.total);
    expect(result.facetas.find(({ id }) => id === "malha")?.total).toBe(malha.total);
    const both = await repo.search({ categoria: "pc_case", texto: "mesh", facetas: ["malha"] });
    expect(both.total).toBe(malha.total);
  });

  it("códigos de modelo continuam busca por nome", async () => {
    const lg = await repo.search({ categoria: "monitor", texto: "27GN950" });
    expect(lg.produtos.map((product) => product.nome)).toContainEqual(expect.stringContaining("27GN950"));
    const asus = await everything(repo, { categoria: "monitor", texto: "XG27AQM" });
    expect(asus.length).toBeGreaterThan(0);
    for (const product of asus) expect(product.nome).toContain("XG27AQM");
  });
});
