import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { CATALOG_DIR, MANUAL_FILE } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { deskmatSizeKey, deskmatSizes, productForSize } from "./deskmat";
import { sceneProductIds } from "./scene-products";

function mat(id: string, width: unknown, depth: unknown, cor?: string): PublicProduct {
  return {
    id,
    categoria: "deskmat",
    nome: id,
    marca: "Genérica",
    specs: { largura_cm: width as number, profundidade_cm: depth as number },
    modelo_3d_id: "deskmat",
    params_3d: cor ? { cor } : {},
  };
}

const CATALOG_DESKMATS = CatalogFileSchema.parse(
  JSON.parse(readFileSync(path.join(process.cwd(), CATALOG_DIR, MANUAL_FILE), "utf8")),
)
  .produtos.filter((item) => item.categoria === "deskmat")
  .map(toPublicProduct);

describe("tamanhos de tapete", () => {
  it("lê o tamanho das specs; sem as duas medidas, ou em outra categoria, não tem tamanho", () => {
    expect(deskmatSizeKey(mat("a", 90, 40))).toBe("90x40");
    expect(deskmatSizeKey(mat("b", 90, undefined))).toBeNull();
    expect(deskmatSizeKey(mat("c", "90", 40))).toBeNull();
    expect(deskmatSizeKey(mat("d", 0, 40))).toBeNull();
    expect(deskmatSizeKey({ ...mat("e", 90, 40), categoria: "mouse" })).toBeNull();
  });

  it("agrupa as cores por tamanho, do menor para o maior", () => {
    const sizes = deskmatSizes([
      mat("grande", 120, 60),
      mat("medio-preto", 90, 40, "#1e1f24"),
      mat("mousepad", 25, 21),
      mat("medio-cinza", 90, 40, "#8a8d93"),
      mat("sem-medida", 90, undefined),
    ]);
    expect(sizes.map((size) => [size.key, size.label, size.products.map((item) => item.id)])).toEqual([
      ["25x21", "25 × 21 cm", ["mousepad"]],
      ["90x40", "90 × 40 cm", ["medio-preto", "medio-cinza"]],
      ["120x60", "120 × 60 cm", ["grande"]],
    ]);
  });

  it("o catálogo tem os quatro tamanhos, cada um em três cores", () => {
    const sizes = deskmatSizes(CATALOG_DESKMATS);
    expect(sizes.map((size) => size.label)).toEqual([
      "25 × 21 cm",
      "80 × 30 cm",
      "90 × 40 cm",
      "120 × 60 cm",
    ]);
    for (const size of sizes) {
      expect(size.products, size.key).toHaveLength(3);
    }
  });

  it("troca de tamanho pela peça da mesma cor; sem ela, pela primeira", () => {
    const [size] = deskmatSizes([
      mat("grande-preto", 120, 60, "#1e1f24"),
      mat("grande-cinza", 120, 60, "#8a8d93"),
    ]);
    if (!size) throw new Error("sem tamanho");
    expect(productForSize(size, mat("medio-cinza", 90, 40, "#8A8D93")).id).toBe("grande-cinza");
    expect(productForSize(size, mat("medio-rosa", 90, 40, "#ec8fb0")).id).toBe("grande-preto");
    expect(productForSize(size, undefined).id).toBe("grande-preto");
  });
});

describe("peças da cena com tapete", () => {
  it("o tapete entra na lista de ids para carregar", () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [
        { slot: "teclado", produto_id: "teclado" },
        { slot: "tapete", produto_id: "desk-mat-90x40-preto" },
      ],
    };
    expect(sceneProductIds(scene)).toEqual(["teclado", "desk-mat-90x40-preto"]);
  });
});

describe("trocar o tamanho no catálogo de verdade", () => {
  const sizes = deskmatSizes(CATALOG_DESKMATS);

  it.each(CATALOG_DESKMATS.map((item) => [item.id, item] as const))(
    "%s: cada outro tamanho mantém a cor do catálogo",
    (_id, current) => {
      for (const size of sizes) {
        const next = productForSize(size, current);
        expect(deskmatSizeKey(next), `${current.id} → ${size.key}`).toBe(size.key);
        expect(next.params_3d.cor, `${current.id} → ${size.key}`).toBe(current.params_3d.cor);
      }
      const own = sizes.find((size) => size.key === deskmatSizeKey(current));
      expect(own && productForSize(own, current).id).toBe(current.id);
    },
  );

  it("tamanho sem a cor escolhida cai na cor padrão do tamanho (a primeira do catálogo, preto)", () => {
    const pink = mat("mousepad-rosa", 25, 21, "#ec8fb0");
    for (const size of sizes) {
      const next = productForSize(size, pink);
      expect(next).toBe(size.products[0]);
      expect(next.params_3d.cor, size.key).toBe("#1e1f24");
    }
  });

  it("tapete atual sem cor de catálogo também cai na cor padrão", () => {
    const [size] = sizes;
    if (!size) throw new Error("sem tamanho");
    expect(productForSize(size, mat("sem-cor", 25, 21)).id).toBe(size.products[0]?.id);
  });

  it("tamanho vazio é erro de programação, não uma peça inventada", () => {
    expect(() => productForSize({ key: "1x1", label: "1 × 1 cm", products: [] }, undefined)).toThrow(
      "tamanho sem peças: 1x1",
    );
  });
});
