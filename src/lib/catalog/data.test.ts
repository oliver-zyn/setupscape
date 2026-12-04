import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import manifestJson from "../../../public/models/manifest.json";
import { IMPORTED_CATEGORY_IDS } from "./categories";
import {
  CATALOG_DIR,
  MANUAL_FILE,
  MAX_CATALOG_BYTES,
  MAX_FILE_BYTES,
  OVERRIDES_FILE,
  SOURCE_FILE,
  importedFileName,
} from "./files";
import { FILTER_DESCRIPTION } from "./filters";
import { CatalogSourceSchema, GENERATED_FILE_NOTE, total } from "./importer";
import { PLANNED_MODEL_IDS } from "./models3d";
import { OPENDB_COMMIT, OPENDB_LICENSE } from "./opendb";
import { OverridesFileSchema } from "./overrides";
import { CatalogFileSchema, type Product } from "./product";

/**
 * Valida os arquivos reais de data/catalog: pega edição manual errada antes
 * de chegar ao site.
 */
const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const dir = path.resolve(projectRoot, CATALOG_DIR);
const jsonFiles = readdirSync(dir).filter((name) => name.endsWith(".json"));
const productFiles = jsonFiles.filter((name) => name !== OVERRIDES_FILE && name !== SOURCE_FILE);

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(path.join(dir, name), "utf8"));
}

function loadFile(name: string) {
  const parsed = CatalogFileSchema.safeParse(readJson(name));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`${name} inválido em ${issue?.path.join(".")}: ${issue?.message}`);
  }
  return parsed.data;
}

function loadProducts(name: string): Product[] {
  return loadFile(name).produtos;
}

/** Só o que o catálogo precisa conferir no manifesto do modelador. */
const ManifestSchema = z.object({
  models: z.array(
    z.object({
      id: z.string(),
      params: z.object({
        scale_axes: z.array(z.enum(["x", "y", "z"])),
        parts: z.array(z.string()),
      }),
    }),
  ),
});
const manifest = ManifestSchema.parse(manifestJson);
const manifestParams = new Map(manifest.models.map((model) => [model.id, model.params]));

const knownModels = new Set<string>([
  ...PLANNED_MODEL_IDS,
  ...manifest.models.map((model) => model.id),
]);

describe("data/catalog", () => {
  it("tem um arquivo por categoria importada, manual.json, overrides.json e source.json", () => {
    for (const category of IMPORTED_CATEGORY_IDS) {
      expect(jsonFiles).toContain(importedFileName(category));
    }
    expect(jsonFiles).toEqual(expect.arrayContaining([MANUAL_FILE, OVERRIDES_FILE, SOURCE_FILE]));
  });

  it.each(productFiles)("%s: cada peça passa no schema, na categoria e na fonte certas", (name) => {
    const products = loadProducts(name);
    expect(products.length).toBeGreaterThan(0);
    for (const product of products) {
      if (name === MANUAL_FILE) {
        expect(product.fonte).toBe("manual");
      } else {
        expect(`${product.categoria}.json`).toBe(name);
        expect(product.fonte).toBe("buildcores-open-db");
      }
      if (product.modelo_3d_id !== null) {
        expect(knownModels, `${product.id} aponta para modelo desconhecido`).toContain(
          product.modelo_3d_id,
        );
      }
    }
  });

  it.each(productFiles)(
    "%s: escala e partes só usam o que o modelo publica no manifesto",
    (name) => {
      const problems: string[] = [];
      for (const product of loadProducts(name)) {
        const params =
          product.modelo_3d_id === null ? undefined : manifestParams.get(product.modelo_3d_id);
        if (!params) continue;
        for (const axis of Object.keys(product.params_3d.escala ?? {})) {
          if (!params.scale_axes.includes(axis as "x" | "y" | "z")) {
            problems.push(`${product.id}: eixo ${axis} fora de scale_axes de ${product.modelo_3d_id}`);
          }
        }
        for (const part of Object.keys(product.params_3d.partes ?? {})) {
          if (!params.parts.includes(part)) {
            problems.push(`${product.id}: parte ${part} fora de parts de ${product.modelo_3d_id}`);
          }
        }
      }
      expect(problems.slice(0, 5), `${problems.length} problema(s)`).toEqual([]);
    },
  );

  it("arquivos gerados citam a licença ODC-By com a URL", () => {
    for (const category of IMPORTED_CATEGORY_IDS) {
      const note = loadFile(importedFileName(category))._leia_me;
      expect(note, category).toBe(GENERATED_FILE_NOTE);
      expect(note, category).toContain(OPENDB_LICENSE.url);
    }
  });

  it("gabinetes que só diferem no painel continuam separados", () => {
    const names = loadProducts(importedFileName("pc_case")).map((p) => p.nome);
    expect(names).toEqual(
      expect.arrayContaining([
        "Fractal Design North XL ATX Full Tower Black (Mesh)",
        "Fractal Design North XL ATX Full Tower Black (Tinted Tempered Glass)",
        "be quiet! Silent Base 601 ATX Mid Tower Black / Silver (Solid)",
        "be quiet! Silent Base 601 ATX Mid Tower Black / Silver (Tempered Glass)",
      ]),
    );
  });

  it("não repete id entre arquivos", () => {
    const seen = new Map<string, string>();
    for (const name of productFiles) {
      for (const { id } of loadProducts(name)) {
        expect(seen.get(id), `id ${id} repetido`).toBeUndefined();
        seen.set(id, name);
      }
    }
  });

  it("overrides.json segue o formato documentado", () => {
    expect(OverridesFileSchema.safeParse(readJson(OVERRIDES_FILE)).success).toBe(true);
  });

  it("source.json registra o commit fixo ODC-By e as contagens", () => {
    const source = CatalogSourceSchema.parse(readJson(SOURCE_FILE));
    expect(source.commit).toBe(OPENDB_COMMIT);
    expect(source.data_commit < "2026-10-05").toBe(true);
    expect(source.licenca).toEqual({ nome: OPENDB_LICENSE.name, url: OPENDB_LICENSE.url });
    for (const category of IMPORTED_CATEGORY_IDS) {
      expect(source.contagens[category].importados).toBe(loadProducts(importedFileName(category)).length);
    }
  });

  it("source.json fecha as contas e descreve os filtros em vigor", () => {
    const source = CatalogSourceSchema.parse(readJson(SOURCE_FILE));
    expect(source.filtros).toEqual(FILTER_DESCRIPTION);
    expect(source.atribuicao).toContain("ODC-By");
    expect(source.atribuicao).toContain(OPENDB_LICENSE.url);
    for (const category of IMPORTED_CATEGORY_IDS) {
      const counts = source.contagens[category];
      expect(counts.importados + counts.filtrados + counts.invalidos + counts.excluidos, category).toBe(
        counts.lidos,
      );
      expect(total(counts.motivos_filtro), category).toBe(counts.filtrados);
      expect(total(counts.motivos_invalido), category).toBe(counts.invalidos);
    }
  });

  it("fica dentro do limite de tamanho", () => {
    let total = 0;
    for (const name of jsonFiles) {
      const bytes = readFileSync(path.join(dir, name)).byteLength;
      expect(bytes, name).toBeLessThan(MAX_FILE_BYTES);
      total += bytes;
    }
    expect(total).toBeLessThan(MAX_CATALOG_BYTES);
  });
});
