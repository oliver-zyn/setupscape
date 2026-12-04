import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATEGORY_IDS } from "../categories";
import { CATALOG_DIR } from "../files";
import { CATALOG_PRODUCT_FILES } from "../file-repository";
import { createMemoryCatalogRepository } from "../memory-repository";
import { CatalogFileSchema, type Product } from "../product";
import { describeProduct, groupProducts, type ProductGroup } from ".";

/**
 * Varre o catálogo real de data/catalog: toda peça cai num grupo, nenhum nome
 * ou rótulo fica vazio, o resultado não depende da ordem e a busca nunca
 * parte um grupo entre páginas.
 */
const projectRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const dir = path.resolve(projectRoot, CATALOG_DIR);
const products: Product[] = CATALOG_PRODUCT_FILES.flatMap(
  (name) => CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(dir, name), "utf8"))).produtos,
);
const categories = CATEGORY_IDS.filter((categoria) =>
  products.some((product) => product.categoria === categoria),
);

function ofCategory(categoria: string): Product[] {
  return products.filter((product) => product.categoria === categoria);
}

/** Grupos comparáveis: chave, ids e rótulos, em ordem de chave. */
function snapshot(groups: readonly ProductGroup<Product>[]) {
  return groups
    .map((group) => ({
      key: group.key,
      name: group.name,
      line: group.line,
      options: group.options.map((option) => [option.product.id, option.label]),
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

describe("varredura do catálogo inteiro (data/catalog)", () => {
  it("tem peças de todas as categorias importadas", () => {
    expect(products.length).toBeGreaterThan(1000);
    expect(categories).toEqual(expect.arrayContaining(["gpu", "monitor", "pc_case", "ram"]));
  });

  it.each(categories)("%s: toda peça cai em exatamente um grupo, com nome e rótulo", (categoria) => {
    const list = ofCategory(categoria);
    const groups = groupProducts(list);
    const ids = groups.flatMap((group) => group.options.map((option) => option.product.id));
    expect(ids).toHaveLength(list.length);
    expect(new Set(ids).size).toBe(list.length);

    const problems: string[] = [];
    for (const group of groups) {
      if (group.name.trim() === "") problems.push(`${group.key}: nome vazio`);
      const labels = group.options.map((option) => option.label);
      if (labels.some((label) => label.trim() === "")) problems.push(`${group.key}: rótulo vazio`);
      if (new Set(labels).size !== labels.length) problems.push(`${group.key}: rótulos repetidos`);
      for (const { product } of group.options) {
        if (describeProduct(product).groupKey !== group.key) problems.push(`${product.id}: fora da chave`);
        if (describeProduct(product).name.trim() === "") problems.push(`${product.id}: nome curto vazio`);
      }
    }
    expect(problems).toEqual([]);
  });

  it.each(categories)("%s: os grupos não dependem da ordem das peças", (categoria) => {
    const list = ofCategory(categoria);
    expect(snapshot(groupProducts([...list].reverse()))).toEqual(snapshot(groupProducts(list)));
  });

  it("as duas Asus ROG Astral RTX 5090 BTF (com e sem OC) são um grupo, separado da Astral comum", () => {
    const btf = "0955b58d-7aec-40de-93c6-16c35224d97c";
    const btfOc = "dd420741-832c-4a73-9dd2-893aac9ae124";
    const astral = "5b292073-e997-48f8-83c7-95f0cf71bb0c";
    const group = groupProducts(ofCategory("gpu")).find((candidate) =>
      candidate.options.some((option) => option.product.id === btf),
    );
    expect(group?.name).toBe("ASUS ROG Astral BTF RTX 5090");
    expect(group?.options.map((option) => [option.product.id, option.label])).toEqual([
      [btf, "Padrão"],
      [btfOc, "OC"],
    ]);
    expect(group?.options.map((option) => option.product.id)).not.toContain(astral);
  });

  it("Thermaltake The Tower 300: as cores sem palavra de cor aparecem pelo nome, sem número", () => {
    const labelOf = new Map(
      groupProducts(ofCategory("pc_case")).flatMap((group) =>
        group.options.map((option) => [option.product.id, option.label] as const),
      ),
    );
    expect(
      [
        "5ad972c0-3f07-434f-8b44-07d8a6117ac0",
        "a14ff72c-24d6-46cb-874f-b0eb9a6e1b65",
        "d21655d9-9b38-472c-9208-4c1e93381183",
        "2e071fa3-02bf-430c-ba13-4f0d351ddd16",
        "5509f5a5-44e2-4693-8824-9a016a48e197",
      ].map((id) => labelOf.get(id)),
    ).toEqual([
      "Micro ATX Mini Tower · Bumblebee",
      "Micro ATX Mini Tower · Gravel Sand",
      "Micro ATX Mini Tower · Limestone",
      "Micro ATX Mini Tower · Matcha Plum",
      "Micro ATX Mini Tower · Peach Fuzz",
    ]);
  });

  it("AULA V9, V9 +, V9 Pro e V9 Pro+ ficam em grupos separados", () => {
    const groupOf = new Map(
      groupProducts(ofCategory("mouse")).flatMap((group) =>
        group.options.map((option) => [option.product.id, group.name] as const),
      ),
    );
    expect(
      [
        "6356738b-8962-45aa-ba60-721a5f088eb1",
        "3982a815-8d4f-4963-b217-05e38b449545",
        "75dca155-49e6-482a-9ed4-cf5523c03f2f",
        "09fc6590-e682-4c25-b1fc-696f2f4c8a3f",
      ].map((id) => groupOf.get(id)),
    ).toEqual(["AULA V9", "AULA V9 +", "AULA V9 Pro", "AULA V9 Pro+"]);
  });

  it.each(["gpu", "monitor", "pc_case", "ram"])(
    "%s: a busca pagina por grupo e nunca parte um grupo entre páginas",
    async (categoria) => {
      const repo = createMemoryCatalogRepository(ofCategory(categoria));
      const pageOfKey = new Map<string, number>();
      const seen = new Set<string>();
      let total = Number.POSITIVE_INFINITY;
      for (let offset = 0, page = 0; offset < total; offset += 50, page += 1) {
        const result = await repo.search({ categoria: categoria as Product["categoria"], limite: 50, offset });
        total = result.total;
        for (const product of result.produtos) {
          const key = describeProduct(product).groupKey;
          expect(pageOfKey.get(key) ?? page).toBe(page);
          pageOfKey.set(key, page);
          seen.add(product.id);
        }
      }
      expect(pageOfKey.size).toBe(total);
      expect(seen.size).toBe(ofCategory(categoria).length);
    },
  );
});
