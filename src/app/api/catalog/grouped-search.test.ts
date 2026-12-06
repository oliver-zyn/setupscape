import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CATALOG_PAGE_SIZE,
  CatalogSearchResponseSchema,
  toPublicProduct,
  type CatalogSearchResponse,
  type PublicProduct,
} from "@/lib/catalog/api";
import { CATEGORY_IDS, SEARCHABLE_CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import {
  DEFAULT_OPTION_LABEL,
  describeProduct,
  groupProducts,
  type DisplayableProduct,
  type ProductGroup,
} from "@/lib/catalog/display";
import { CATALOG_PRODUCT_FILES } from "@/lib/catalog/file-repository";
import { CATALOG_DIR, MANUAL_FILE } from "@/lib/catalog/files";
import { createMemoryCatalogRepository } from "@/lib/catalog/memory-repository";
import { CatalogFileSchema, type Product } from "@/lib/catalog/product";
import { appendPage } from "@/lib/panel/search";
import { createSearchHandler } from "./handlers";

/**
 * A busca agrupada de ponta a ponta com o catálogo real: o servidor pagina por
 * grupo e o navegador reagrupa com `groupProducts` (como `useCatalogSearch`).
 */
const projectRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const catalogDir = path.resolve(projectRoot, CATALOG_DIR);
const readCatalogFile = (name: string): Product[] =>
  CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(catalogDir, name), "utf8"))).produtos;
const PRODUCTS: Product[] = CATALOG_PRODUCT_FILES.flatMap(readCatalogFile);
const MANUAL: Product[] = readCatalogFile(MANUAL_FILE);

const repo = createMemoryCatalogRepository(PRODUCTS);
const search = createSearchHandler(() => repo);

const BTF = "0955b58d-7aec-40de-93c6-16c35224d97c";
const BTF_OC = "dd420741-832c-4a73-9dd2-893aac9ae124";
const BTF_NAME = "ASUS ROG Astral BTF RTX 5090";

async function page(categoria: CategoryId, texto = "", offset?: number): Promise<CatalogSearchResponse> {
  const params = new URLSearchParams({ categoria, texto });
  if (offset !== undefined) params.set("offset", String(offset));
  const response = await search(new Request(`http://localhost/api/catalog/search?${params}`));
  expect(response.status).toBe(200);
  return CatalogSearchResponseSchema.parse(await response.json());
}

/**
 * Faz o que o painel faz: primeira página e "Carregar mais" com o offset igual
 * ao número de grupos já mostrados, até mostrar o total. Devolve as peças
 * acumuladas e, de cada página, quantos grupos o cliente viu.
 */
async function browseAll(categoria: CategoryId, texto = "") {
  let produtos: PublicProduct[] = [];
  let shown = 0;
  let total = Number.POSITIVE_INFINITY;
  const pages: { offset: number; groups: number; total: number }[] = [];
  while (shown < total) {
    const result = await page(categoria, texto, shown === 0 ? undefined : shown);
    if (result.produtos.length === 0) break;
    const groups = groupProducts(result.produtos).length;
    pages.push({ offset: result.offset, groups, total: result.total });
    produtos = appendPage(produtos, result.produtos);
    shown += groups;
    total = result.total;
  }
  return { produtos, shown, total, pages };
}

/** O que o usuário vê de um grupo: nome, segunda linha e as opções com rótulo. */
function view<P extends DisplayableProduct>(groups: readonly ProductGroup<P>[]) {
  return groups.map((group) => ({
    key: group.key,
    name: group.name,
    line: group.line,
    options: group.options.map((option) => [option.product.id, option.label]),
  }));
}

const byKey = <T extends { key: string }>(list: T[]) =>
  [...list].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

describe("busca agrupada: grupo que casa só por uma variante", () => {
  it("\"astral btf oc\" traz o grupo da BTF só com a OC, como item único", async () => {
    const result = await page("gpu", "astral btf oc");
    expect(result.total).toBe(1);
    expect(result.produtos.map((item) => item.id)).toEqual([BTF_OC]);
    const [group, ...others] = groupProducts(result.produtos);
    expect(others).toEqual([]);
    expect(group?.name).toBe(BTF_NAME);
    expect(group?.options.map((option) => [option.product.id, option.label])).toEqual([
      [BTF_OC, DEFAULT_OPTION_LABEL],
    ]);
    // O item único ainda diz que é a OC na segunda linha.
    expect(group?.line[0]).toBe("OC");
  });

  it("\"astral btf\" traz o mesmo grupo com as duas opções", async () => {
    const result = await page("gpu", "astral btf");
    const [group, ...others] = groupProducts(result.produtos);
    expect(others).toEqual([]);
    expect(group?.name).toBe(BTF_NAME);
    expect(group?.options.map((option) => [option.product.id, option.label])).toEqual([
      [BTF, "Padrão"],
      [BTF_OC, "OC"],
    ]);
  });

  it("palavra que só uma cor do gabinete tem traz só essa opção do grupo", async () => {
    const tower300Bumblebee = "5ad972c0-3f07-434f-8b44-07d8a6117ac0";
    const full = groupProducts(PRODUCTS.filter((item) => item.categoria === "pc_case")).find(
      (group) => group.options.some((option) => option.product.id === tower300Bumblebee),
    );
    expect(full?.options.length).toBeGreaterThan(1);

    const result = await page("pc_case", "tower 300 bumblebee");
    const groups = groupProducts(result.produtos);
    expect(groups.map((group) => group.key)).toEqual([full?.key]);
    expect(groups[0]?.options.map((option) => option.product.id)).toEqual([tower300Bumblebee]);
    expect(groups[0]?.name).toBe(full?.name);
  });

  it("toda opção mostrada casa com o texto: as que não casam ficam fora do grupo", async () => {
    const result = await page("gpu", "astral 5090 white");
    expect(result.produtos.length).toBeGreaterThan(0);
    for (const item of result.produtos) expect(item.nome.toLowerCase()).toContain("white");
    const full = groupProducts(PRODUCTS.filter((item) => item.categoria === "gpu"));
    for (const group of groupProducts(result.produtos)) {
      const all = full.find((candidate) => candidate.key === group.key);
      expect(all?.options.length).toBeGreaterThan(group.options.length);
    }
  });
});

describe("busca agrupada: o nome do grupo é o da peça escolhida", () => {
  const DARK_BASE_BLACK = "f980eb91-19e2-4e06-8b8f-75c5eb42e011";
  const DARK_BASE_RGB = "b220eebb-614b-460d-8e7e-d2c87fa68782";

  it("be quiet! Dark Base 700: o nome não muda com o texto nem depois de escolher", async () => {
    const all = groupProducts((await page("pc_case", "dark base 700")).produtos);
    const group = all.find((candidate) =>
      candidate.options.some((option) => option.product.id === DARK_BASE_BLACK),
    );
    expect(group?.options.map((option) => option.product.id)).toContain(DARK_BASE_RGB);
    const onlyBlack = groupProducts((await page("pc_case", "dark base 700 atx black")).produtos);
    const chosen = PRODUCTS.find((item) => item.id === DARK_BASE_BLACK);
    if (!chosen) throw new Error("peça ausente do catálogo");
    // O painel, a lista de peças e o card usam `displayName` da peça escolhida.
    expect(describeProduct(chosen).name).toBe(group?.name);
    expect(onlyBlack.find((candidate) => candidate.key === group?.key)?.name).toBe(group?.name);
  });

  it.each(CATEGORY_IDS.filter((categoria) => PRODUCTS.some((item) => item.categoria === categoria)))(
    "%s: toda opção tem o mesmo nome curto do grupo onde aparece",
    (categoria) => {
      const mismatches = groupProducts(PRODUCTS.filter((item) => item.categoria === categoria)).flatMap(
        (group) =>
          group.options
            .filter((option) => describeProduct(option.product).name !== group.name)
            .map((option) => `${group.name} ≠ ${describeProduct(option.product).name} (${option.product.id})`),
      );
      expect(mismatches).toEqual([]);
    },
  );
});

describe("busca agrupada: tapete, luminária, planta e pôster", () => {
  const extras = ["deskmat", "lamp", "plant", "poster"] as const;

  it("o manual.json só tem essas categorias (e o braço do monitor, a fita de LED, a prateleira, o painel hexagonal, os acessórios, o quarto vestido e o apoio de pulso) e elas não vêm da base", () => {
    const accessories = ["clock", "speaker", "mic_arm", "webcam", "headset_stand", "gamepad", "figure"];
    const roomDecor = ["rug", "stool", "slat_panel", "dreamcatcher", "star_projector"];
    expect(new Set(MANUAL.map((item) => item.categoria))).toEqual(
      new Set([
        ...extras,
        "monitor_arm",
        "led_strip",
        "monitor_light_bar",
        "wall_shelf",
        "hex_panel",
        ...accessories,
        ...roomDecor,
        "wrist_rest",
      ]),
    );
    expect(MANUAL.every((item) => item.fonte === "manual")).toBe(true);
  });

  it("a busca recusa a categoria do braço do monitor, que entra pelo suporte", async () => {
    const response = await search(new Request("http://localhost/api/catalog/search?categoria=monitor_arm"));
    expect(response.status).toBe(400);
  });

  it.each(["led_strip", "wall_shelf", "hex_panel"])(
    "a busca recusa a categoria %s, que entra pelo painel da cena",
    async (categoria) => {
      const response = await search(new Request(`http://localhost/api/catalog/search?categoria=${categoria}`));
      expect(response.status).toBe(400);
    },
  );

  it.each(extras)("%s: cada peça do manual é um grupo, com o nome inteiro", async (categoria) => {
    const manual = createSearchHandler(() => createMemoryCatalogRepository(MANUAL));
    const response = await manual(new Request(`http://localhost/api/catalog/search?categoria=${categoria}`));
    const result = CatalogSearchResponseSchema.parse(await response.json());
    const expected = MANUAL.filter((item) => item.categoria === categoria);
    expect(result.total).toBe(expected.length);
    const groups = groupProducts(result.produtos);
    expect(groups).toHaveLength(expected.length);
    for (const group of groups) {
      expect(group.options).toHaveLength(1);
      expect(group.name).toBe(group.options[0]?.product.nome);
      expect(group.options[0]?.label).toBe(DEFAULT_OPTION_LABEL);
    }
  });

  it.each(["lamp", "deskmat"] as const)(
    "%s: as peças de cores diferentes não viram opções de um grupo",
    (categoria) => {
      const items = MANUAL.filter((item) => item.categoria === categoria);
      expect(items.length).toBeGreaterThan(1);
      expect(groupProducts(items).map((group) => group.name)).toEqual(items.map((item) => item.nome));
    },
  );

  it("os tapetes cabem numa página só da busca, para o seletor de tamanho ver todos", () => {
    const deskmats = MANUAL.filter((item) => item.categoria === "deskmat");
    expect(deskmats.length).toBeLessThanOrEqual(CATALOG_PAGE_SIZE);
  });

  it.each(extras)("%s: peças com nome e marca iguais continuam separadas", (categoria) => {
    const twin = (id: string): Product => ({
      id,
      categoria,
      nome: "Item igual preto",
      marca: "Genérica",
      specs: {},
      modelo_3d_id: null,
      params_3d: {},
      fonte: "manual",
    });
    const groups = groupProducts([twin("item-a"), twin("item-b")]);
    expect(groups.map((group) => group.options.map((option) => option.product.id))).toEqual([
      ["item-a"],
      ["item-b"],
    ]);
    expect(new Set(groups.map((group) => group.key)).size).toBe(2);
    expect(describeProduct(twin("item-a")).name).toBe("Item igual preto");
  });
});

describe("busca agrupada: o mesmo agrupamento no servidor e no navegador", () => {
  const categories = SEARCHABLE_CATEGORY_IDS.filter((categoria) =>
    PRODUCTS.some((item) => item.categoria === categoria),
  );

  it.each(categories)(
    "%s: \"Carregar mais\" até o fim mostra os mesmos grupos que agrupar a categoria inteira",
    async (categoria) => {
      const { produtos, shown, total, pages } = await browseAll(categoria);
      const all = PRODUCTS.filter((item) => item.categoria === categoria).map(toPublicProduct);

      // Cada página traz exatamente os grupos que o servidor conta para ela.
      for (const { offset, groups, total: pageTotal } of pages) {
        expect(groups).toBe(Math.min(CATALOG_PAGE_SIZE, pageTotal - offset));
      }
      expect(shown).toBe(total);
      expect(produtos).toHaveLength(all.length);

      const client = groupProducts(produtos);
      expect(client).toHaveLength(total);
      expect(byKey(view(client))).toEqual(byKey(view(groupProducts(all))));
    },
    30_000,
  );

  it.each([
    ["gpu", "astral 5090"],
    ["gpu", "rtx 4070"],
    ["pc_case", "corsair"],
    ["monitor", "27"],
    ["ram", "ddr5 32"],
  ] as const)("%s \"%s\": os grupos e a ordem do servidor são os do navegador", async (categoria, texto) => {
    const { produtos, shown, total } = await browseAll(categoria, texto);
    expect(total).toBeGreaterThan(0);
    expect(shown).toBe(total);

    // Ordem do servidor: a sequência de chaves das peças, um trecho por grupo.
    const serverKeys = produtos
      .map((item) => describeProduct(item).groupKey)
      .filter((key, index, keys) => key !== keys[index - 1]);
    expect(new Set(serverKeys).size).toBe(serverKeys.length);

    const client = groupProducts(produtos);
    expect(client.map((group) => group.key)).toEqual(serverKeys);
    // Membros de cada grupo: os mesmos ids que o servidor mandou em sequência.
    for (const group of client) {
      const sent = produtos.filter((item) => describeProduct(item).groupKey === group.key);
      expect(group.options.map((option) => option.product.id).sort()).toEqual(
        sent.map((item) => item.id).sort(),
      );
    }
  });
});
