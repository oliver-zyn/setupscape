import { describe, expect, it } from "vitest";
import { IMPORTED_CATEGORY_IDS } from "./categories";
import fixtures from "./fixtures/opendb-records.json";
import {
  type CategoryReport,
  DUPLICATE_NAME_REASON,
  OVERSIZED_REASON,
  buildCounts,
  byCategory,
  dedupeByName,
  importCategory,
  serializeCatalogFile,
  sortProducts,
  total,
} from "./importer";
import { OverridesFileSchema, applyOverrides } from "./overrides";
import { CatalogFileSchema, type Product } from "./product";

function source(data: unknown, name = "registro.json") {
  return { name, text: JSON.stringify(data) };
}

function product(id: string, nome: string, specs: Product["specs"] = {}): Product {
  return {
    id,
    categoria: "mouse",
    nome,
    marca: "Exemplo",
    specs,
    modelo_3d_id: "mouse_basic",
    params_3d: {},
    fonte: "buildcores-open-db",
  };
}

const ID_A = "00000000-0000-4000-8000-00000000000a";
const ID_B = "00000000-0000-4000-8000-00000000000b";
const ID_C = "00000000-0000-4000-8000-00000000000c";

describe("importCategory", () => {
  it("conta lidos, importados, filtrados e inválidos com o motivo", () => {
    const [newCpu, noYearCpu, oldCpu] = fixtures.cpu;
    const { products, report } = importCategory("cpu", [
      source(newCpu),
      source(noYearCpu),
      source(oldCpu),
      { name: "quebrado.json", text: "{ não é json" },
      source({ opendb_id: "sem-campos" }),
    ]);

    expect(products.map((p) => p.nome)).toEqual([
      "AMD Ryzen 7 5800X3D 3.4 GHz 8-Core AM4",
      "AMD Ryzen 7 7800X3D",
    ]);
    expect(report).toEqual({
      lidos: 5,
      importados: 2,
      filtrados: { "sem ano de lançamento": 1 },
      invalidos: { "JSON inválido": 1, "campo ausente ou inválido: opendb_id": 1 },
    });
  });

  it("mantém uma peça por nome e conta as repetidas como filtradas", () => {
    const [mouse] = fixtures.mouse;
    const copy = { ...mouse, opendb_id: ID_A };
    const { products, report } = importCategory("mouse", [source(mouse), source(copy)]);
    expect(products).toHaveLength(1);
    expect(report.filtrados).toEqual({ [DUPLICATE_NAME_REASON]: 1 });
  });
});

describe("dedupeByName e sortProducts", () => {
  it("prefere a peça com mais specs e, no empate, o menor id, sem depender da ordem", () => {
    const rich = product(ID_B, "Mouse X", { dpi_max: 26000 });
    const poor = product(ID_A, "mouse x");
    expect(dedupeByName([poor, rich]).products).toEqual([rich]);
    expect(dedupeByName([rich, poor]).products).toEqual([rich]);
    expect(dedupeByName([product(ID_B, "Y"), product(ID_A, "Y")]).products[0]?.id).toBe(ID_A);
  });

  it("ordena por nome com números em ordem natural", () => {
    const sorted = sortProducts([
      product(ID_A, "RTX 5070"),
      product(ID_B, "RTX 4090"),
      product(ID_C, "rtx 4060"),
    ]);
    expect(sorted.map((p) => p.nome)).toEqual(["rtx 4060", "RTX 4090", "RTX 5070"]);
  });
});

describe("serializeCatalogFile", () => {
  it("grava uma peça por linha e volta igual pelo schema", () => {
    const file = { _leia_me: "nota", produtos: [product(ID_A, "A"), product(ID_B, "B")] };
    const text = serializeCatalogFile(file);
    expect(text.split("\n").filter((line) => line.includes('"id"'))).toHaveLength(2);
    expect(CatalogFileSchema.parse(JSON.parse(text))).toEqual(file);
    expect(JSON.parse(serializeCatalogFile({ produtos: [] }))).toEqual({ produtos: [] });
  });
});

describe("applyOverrides", () => {
  const base = [
    product(ID_A, "Mouse A", { dpi_max: 1000, peso_g: 80 }),
    product(ID_B, "Mouse B"),
  ];

  it("corrige campos, mescla specs, remove spec com null e exclui peça", () => {
    const result = applyOverrides(base, {
      [ID_A]: {
        nome: "Mouse A corrigido",
        specs: { dpi_max: 26000, peso_g: null, sensor: "HERO" },
        params_3d: { cor: "#f1f1f1" },
      },
      [ID_B]: { excluir: true },
      [ID_C]: { nome: "não existe" },
    });

    expect(result.products).toEqual([
      {
        ...base[0],
        nome: "Mouse A corrigido",
        specs: { dpi_max: 26000, sensor: "HERO" },
        params_3d: { cor: "#f1f1f1" },
      },
    ]);
    expect(result.applied).toEqual([ID_A]);
    expect(result.excluded).toEqual([ID_B]);
    expect(result.unknown).toEqual([ID_C]);
  });

  it("não aplica override que deixe a peça inválida", () => {
    expect(() => applyOverrides(base, { [ID_A]: { specs: { "Chave Ruim": 1 } } })).toThrow(
      /override de/,
    );
  });

  it("sem overrides devolve as peças iguais", () => {
    expect(applyOverrides(base, {}).products).toEqual(base);
  });
});

describe("importCategory: casos de borda", () => {
  const [mouse] = fixtures.mouse;
  const ID_D = "00000000-0000-4000-8000-00000000000d";

  it("sem arquivos devolve relatório zerado", () => {
    expect(importCategory("chair", [])).toEqual({
      products: [],
      report: { lidos: 0, importados: 0, filtrados: {}, invalidos: {} },
    });
  });

  it("texto vazio, JSON que não é objeto e null são inválidos e não param a importação", () => {
    const { products, report } = importCategory("mouse", [
      { name: "vazio.json", text: "" },
      source([]),
      source(42),
      source(null),
      source(mouse),
    ]);
    expect(products).toHaveLength(1);
    expect(report.lidos).toBe(5);
    expect(report.importados).toBe(1);
    expect(report.invalidos["JSON inválido"]).toBe(1);
    expect(total(report.invalidos)).toBe(4);
    expect(report.lidos).toBe(report.importados + total(report.filtrados) + total(report.invalidos));
  });

  it("nomes iguais depois da limpeza (maiúsculas, espaços, ™) viram uma peça só, a mais completa", () => {
    const name = mouse?.metadata.name ?? "";
    const copies = [
      mouse,
      { ...mouse, opendb_id: ID_B },
      { ...mouse, opendb_id: ID_C, max_dpi: 25600 },
      { ...mouse, opendb_id: ID_A, metadata: { ...mouse?.metadata, name: name.toUpperCase() } },
      { ...mouse, opendb_id: ID_D, metadata: { ...mouse?.metadata, name: `${name.replace(" ", "  ")}™` } },
    ];
    const { products, report } = importCategory("mouse", copies.map((copy) => source(copy)));
    expect(products.map((p) => p.id)).toEqual([ID_C]);
    expect(products[0]?.specs).toEqual({ dpi_max: 25600 });
    expect(report.filtrados).toEqual({ [DUPLICATE_NAME_REASON]: 4 });
  });

  it("o resultado não depende da ordem dos arquivos", () => {
    const records = [
      ...fixtures.gpu,
      { ...fixtures.gpu[0], opendb_id: ID_B },
      { ...fixtures.gpu[1], opendb_id: ID_A },
      { ...fixtures.gpu[0], opendb_id: ID_C, metadata: { name: "Outra GeForce RTX 4070 SUPER", manufacturer: "ASUS" } },
    ];
    const sources = records.map((r, i) => source(r, `${i}.json`));
    const forward = importCategory("gpu", sources);
    const backward = importCategory("gpu", [...sources].reverse());
    expect(backward).toEqual(forward);
    expect(JSON.stringify(backward.products)).toBe(JSON.stringify(forward.products));
  });
});

describe("applyOverrides: casos de borda", () => {
  const styled: Product = {
    ...product(ID_A, "Mouse A", { dpi_max: 1000, peso_g: 80 }),
    params_3d: { cor: "#111111", escala: { x: 1.2 }, partes: { part_glass_panel: true } },
  };

  it("params_3d substitui o valor inteiro, não mescla", () => {
    const [corrected] = applyOverrides([styled], { [ID_A]: { params_3d: { cor: "#f1f1f1" } } }).products;
    expect(corrected?.params_3d).toEqual({ cor: "#f1f1f1" });
  });

  it("troca marca e tira o modelo 3D com null, mantendo id, categoria e fonte", () => {
    const [corrected] = applyOverrides([styled], {
      [ID_A]: { marca: "Outra", modelo_3d_id: null },
    }).products;
    expect(corrected).toEqual({ ...styled, marca: "Outra", modelo_3d_id: null });
  });

  it("não altera as peças de entrada", () => {
    const before = structuredClone(styled);
    applyOverrides([styled], { [ID_A]: { specs: { peso_g: null, sensor: "HERO" }, nome: "Novo" } });
    expect(styled).toEqual(before);
  });

  it("mantém a ordem e só conta como aplicado o que existe", () => {
    const result = applyOverrides([product(ID_B, "B"), product(ID_A, "A")], {
      [ID_A]: { nome: "A2" },
      [ID_C]: { excluir: true },
    });
    expect(result.products.map((p) => p.nome)).toEqual(["B", "A2"]);
    expect(result.applied).toEqual([ID_A]);
    expect(result.excluded).toEqual([]);
    expect(result.unknown).toEqual([ID_C]);
  });

  it("excluir vence os outros campos", () => {
    const result = applyOverrides([styled], { [ID_A]: { excluir: true, nome: "Ignorado" } });
    expect(result.products).toEqual([]);
    expect(result.excluded).toEqual([ID_A]);
    expect(result.applied).toEqual([]);
  });

  it.each([
    ["escala fora de 0,25 a 4", { params_3d: { escala: { x: 4.01 } } }],
    ["id de modelo inválido", { modelo_3d_id: "Monitor 27" }],
    ["nome longo demais", { nome: "x".repeat(201) }],
    ["spec com objeto", { specs: { medidas: { a: 1 } } }],
  ])("override com %s dá erro com o id da peça", (_, override) => {
    expect(() =>
      applyOverrides([styled], { [ID_A]: override as Parameters<typeof applyOverrides>[1][string] }),
    ).toThrow(`override de ${ID_A} deixa a peça inválida`);
  });
});

describe("OverridesFileSchema", () => {
  const parse = (overrides: unknown) => OverridesFileSchema.safeParse({ overrides }).success;

  it("aceita o exemplo documentado no _leia_me", () => {
    expect(
      parse({
        "0a1b2c3d-0000-4000-8000-000000000000": {
          nome: "Nome corrigido",
          specs: { tdp_w: 105, ano: null },
        },
      }),
    ).toBe(true);
    expect(parse({ [ID_A]: { modelo_3d_id: null, excluir: true } })).toBe(true);
  });

  it.each([
    ["id fora do formato UUID", { "logitech-g502": { nome: "x" } }],
    ["UUID em maiúsculas", { [ID_A.toUpperCase()]: { nome: "x" } }],
    ["campo que não é de override (categoria)", { [ID_A]: { categoria: "gpu" } }],
    ["campo que não é de override (fonte)", { [ID_A]: { fonte: "manual" } }],
    ["campo desconhecido", { [ID_A]: { preco: 100 } }],
    ["excluir false", { [ID_A]: { excluir: false } }],
    ["nome em branco", { [ID_A]: { nome: "   " } }],
    ["cor fora do formato", { [ID_A]: { params_3d: { cor: "branco" } } }],
  ])("recusa %s", (_, overrides) => {
    expect(parse(overrides)).toBe(false);
  });
});

describe("importCategory: gabinetes com o mesmo nome depois de cortar o 'with'", () => {
  const [base] = fixtures.pc_case;
  const PORTS = "and USB 3.2 Gen 2 Type-C, USB 3.2 Gen 1 Type-A";
  const northXl = (id: string, panel: string, glass: boolean) => ({
    ...base,
    opendb_id: id,
    metadata: {
      name: `Fractal Design North XL ATX Full Tower Black with ${panel} Side Panel ${PORTS}`,
      manufacturer: "Fractal Design",
    },
    side_panel: panel,
    has_transparent_side_panel: glass,
  });

  it("mantém as variantes de painel separadas e só junta a cópia de verdade", () => {
    const { products, report } = importCategory("pc_case", [
      source(northXl(ID_A, "Mesh", false)),
      source(northXl(ID_B, "Tinted Tempered Glass", true)),
      source({ ...northXl(ID_C, "Mesh", false), metadata: { name: "Fractal Design North XL ATX Full Tower Black", manufacturer: "Fractal Design" } }),
    ]);
    expect(products.map((p) => [p.nome, p.params_3d.partes?.part_glass_panel])).toEqual([
      ["Fractal Design North XL ATX Full Tower Black (Mesh)", false],
      ["Fractal Design North XL ATX Full Tower Black (Tinted Tempered Glass)", true],
    ]);
    expect(products[0]?.id).toBe(ID_A);
    expect(report.filtrados).toEqual({ [DUPLICATE_NAME_REASON]: 1 });
  });

  it("nome curto sem colisão continua sem parênteses", () => {
    const { products } = importCategory("pc_case", [source(northXl(ID_A, "Mesh", false))]);
    expect(products.map((p) => p.nome)).toEqual(["Fractal Design North XL ATX Full Tower Black"]);
  });

  it("as pistas do nome cru não decidem qual cópia fica: o id de antes continua", () => {
    const plain = { ...base, opendb_id: ID_A, metadata: { name: "Exemplo L2 Micro ATX Mini Tower", manufacturer: "Exemplo" } };
    const withFans = {
      ...plain,
      opendb_id: ID_B,
      metadata: { name: "Exemplo L2 Micro ATX Mini Tower with Mesh Front and 3 ARGB Fans", manufacturer: "Exemplo" },
    };
    const { products } = importCategory("pc_case", [source(withFans), source(plain)]);
    expect(products.map((p) => p.id)).toEqual([ID_A]);
  });
});

describe("importCategory: GPUs e monitores com o mesmo nome e cores diferentes", () => {
  const ID_D = "00000000-0000-4000-8000-00000000000d";
  const records = {
    gpu: { ...fixtures.gpu[0], metadata: { name: "Placa X 12GB", manufacturer: "Exemplo" } },
    monitor: { ...fixtures.monitor[0], metadata: { name: 'Monitor X 27"', manufacturer: "Exemplo" } },
  };

  it.each(["gpu", "monitor"] as const)(
    "%s: cada cor vira uma peça com a cor no nome; a mesma cor repetida é juntada",
    (category) => {
      const record = (id: string, color: string[]) => source({ ...records[category], opendb_id: id, color });
      const base = records[category].metadata.name;
      const { products, report } = importCategory(category, [
        record(ID_A, ["BLACK"]),
        record(ID_B, ["WHITE"]),
        record(ID_C, ["BLACK"]),
      ]);
      expect(products.map((p) => [p.nome, p.params_3d.cor])).toEqual([
        [`${base} (Black)`, "#1e1f24"],
        [`${base} (White)`, "#f1f1f1"],
      ]);
      expect(products[0]?.id).toBe(ID_A);
      expect(report).toMatchObject({ lidos: 3, importados: 2, filtrados: { [DUPLICATE_NAME_REASON]: 1 } });
    },
  );

  it.each(["gpu", "monitor"] as const)(
    "%s: registro sem cor reconhecida fica com o nome da base ao lado da variante com cor",
    (category) => {
      const record = (id: string, color: string[]) => source({ ...records[category], opendb_id: id, color });
      const base = records[category].metadata.name;
      const { products, report } = importCategory(category, [record(ID_A, []), record(ID_D, ["BLACK"])]);
      expect(products.map((p) => p.nome)).toEqual([base, `${base} (Black)`]);
      expect(report.filtrados).toEqual({});
    },
  );
});

describe("importCategory: arquivo grande demais", () => {
  it("conta com motivo próprio, não como JSON inválido", () => {
    const [mouse] = fixtures.mouse;
    const { products, report } = importCategory("mouse", [
      { name: "enorme.json", oversized: true },
      source(mouse),
    ]);
    expect(products).toHaveLength(1);
    expect(report.invalidos).toEqual({ [OVERSIZED_REASON]: 1 });
  });
});

describe("buildCounts", () => {
  const empty: CategoryReport = { lidos: 0, importados: 0, filtrados: {}, invalidos: {} };
  const keyboardProduct = (id: string): Product => ({
    ...product(id, `Teclado ${id}`),
    categoria: "keyboard",
    modelo_3d_id: "keyboard_full",
  });

  it("separa corrigidos e excluídos por categoria e fecha a conta de cada uma", () => {
    const reports = byCategory(() => empty);
    reports.mouse = {
      lidos: 5,
      importados: 2,
      filtrados: { "sem linha gamer no nome nem dados técnicos": 2 },
      invalidos: { "JSON inválido": 1 },
    };
    reports.keyboard = { lidos: 1, importados: 1, filtrados: {}, invalidos: {} };
    const imported = [product(ID_A, "A"), product(ID_B, "B"), keyboardProduct(ID_C)];

    const counts = buildCounts(reports, imported, { applied: [ID_A, ID_C], excluded: [ID_B] });

    expect(counts.mouse).toEqual({
      lidos: 5,
      importados: 1,
      filtrados: 2,
      invalidos: 1,
      corrigidos: 1,
      excluidos: 1,
      motivos_filtro: { "sem linha gamer no nome nem dados técnicos": 2 },
      motivos_invalido: { "JSON inválido": 1 },
    });
    expect(counts.keyboard).toMatchObject({ importados: 1, corrigidos: 1, excluidos: 0 });
    for (const category of IMPORTED_CATEGORY_IDS) {
      const c = counts[category];
      expect(c.importados + c.filtrados + c.invalidos + c.excluidos, category).toBe(c.lidos);
    }
  });

  it("byCategory tem uma chave por categoria importada, na ordem da lista", () => {
    expect(Object.keys(byCategory((category) => category))).toEqual([...IMPORTED_CATEGORY_IDS]);
  });
});
