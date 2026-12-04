import { mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CATALOG_PRODUCT_FILES,
  CatalogLoadError,
  createFileCatalogRepository,
} from "./file-repository";
import { CATALOG_DIR, MANUAL_FILE } from "./files";
import { groupProducts } from "./display";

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
