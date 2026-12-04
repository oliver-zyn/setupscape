import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { IMPORTED_CATEGORY_IDS } from "./categories";
import {
  CHAIR_TYPES,
  applyChairTypeOverride,
  chairModelId,
  chairTypeFields,
  chairTypeOf,
  formatChairSurvey,
  inferChairType,
  surveyChairTypes,
} from "./chair-type";
import { CATALOG_DIR, MANUAL_FILE, OVERRIDES_FILE, importedFileName } from "./files";
import { mapRecord } from "./mappers";
import { createMemoryCatalogRepository } from "./memory-repository";
import { PLANNED_MODEL_IDS } from "./models3d";
import { OverridesFileSchema, applyOverrides } from "./overrides";
import { CatalogFileSchema, type Product } from "./product";

describe("inferChairType: nome", () => {
  it.each([
    "BLACKLYTE Athena Gaming Chair Fabric Black",
    "Corsair T3 RUSH Fabric Gaming Chair (2023) Charcoal",
    "CORSAIR TC500 LUXE Gaming Chair - Shadow",
    "GTPLAYER PU Leather Gaming Chair GTP6002 - BLACK",
    "IKEA STYRSPEL Gaming chair 27 1/8 \\",
    "Iskur V2 Gaming Chair - Black",
    "ThunderX3 CORE Racer Black Gaming Chair",
    "Cadeira Gamer Pro",
    "Cadeira para gamers",
    "Racing Chair Speed",
    "e-Sports Chair",
  ])("%s é gamer", (name) => {
    expect(inferChairType(name)).toBe("gamer");
  });

  it.each([
    "Elgato Embrace Ergonomic Studio Chair",
    "GTPLAYER Ergonomic Office Chair with Lumbar Support CH226 - BLACK",
    "LiberNovo Omni 45 cm Midnight Black Ergonomic Chair",
    "IKEA MARKUS Office chair 23 5/8 \\",
    "IKEA CENTERHALV Office Chair 26",
    "GTPLAYER Mesh Series Ergo12",
    "Cadeira Ergonômica Plus",
    "Cadeira de escritório",
    "Steelcase Task Chair",
  ])("%s é ergonômica", (name) => {
    expect(inferChairType(name)).toBe("ergonomica");
  });

  it("gamer vence a malha e o ergonômico no mesmo nome", () => {
    expect(inferChairType("ThunderX3 CORE Mesh Mesh Black Gaming Chair")).toBe("gamer");
    expect(inferChairType("Ergonomic Gaming Chair")).toBe("gamer");
    // A Razer Fujin tem cara de cadeira de escritório: vai corrigida em overrides.json.
    expect(inferChairType("Razer Fujin Pro - Mesh Gaming Chair")).toBe("gamer");
  });

  it("não confunde palavras parecidas", () => {
    expect(inferChairType("Programmer Chair")).toBeNull();
    expect(inferChairType("Ergotron Stool")).toBeNull();
    expect(inferChairType("Officeworks Stool")).toBeNull();
    expect(inferChairType("Corsair Pro Series Stool")).toBeNull();
  });
});

describe("inferChairType: linha de produto e pistas fracas", () => {
  it.each([
    "Razer Iskur V2 X - Light Gray - Fabric",
    "Razer Iskur V2 NewGen - Quartz",
    "BLACKLYTE Kraken Pro Black Leather",
    "GTPLAYER Ace Series Dragon - Black",
    "GTPLAYER ACE SERIES // PRO Musical Chair - IVORY",
    "GTPLAYER Footrest Series GT800A - BLACK",
    "GTPlayer Footrest Series GT800A Fabric Pink",
    "GTPLAYER FOOTREST SERIES LR002 - Azure",
    "GTPLAYER Music Series // GT890MF - RED",
    "GTPLAYER PRO SERIES // GT002 - BLACK",
    "GTPLAYER 2022 Wrath of the Lich King Limited Edition - FROSTMOURNE",
  ])("%s é gamer pela linha", (name) => {
    expect(inferChairType(name)).toBe("gamer");
  });

  it.each([
    "Fractal Refine Alcantara",
    "Fractal Refine Fabric Dark",
    "Fractal Refine Mesh Light",
    "GTPLAYER Mesh Series // Luft 310 - BLACK",
    "IKEA MILLBERGET Swivel chair 27 1/2 \\",
    "IKEA LÄKTARE Conference chair 19 5/8 \\",
    "IKEA LOBERGET / MALSKÄR swivel chair + pad Computer chair 26 3/8 \\",
  ])("%s é ergonômica pela linha ou pela pista fraca", (name) => {
    expect(inferChairType(name)).toBe("ergonomica");
  });

  // Em overrides.json, a HBADA X7 vira ergonômica e o monobloco, o futon e a reclinável saem.
  it.each([
    "Generic Monobloc Chair",
    "HBADA X7 Black",
    "GTPLAYER Cozy Series GT205 - Black",
    "GTPLAYER Aegis Series LR408 - Pink(Linen)",
    "GTPLAYER Futon-Sofa B001 - BLACK",
    "GTPLAYER Recliner Chair H7134 - Beige",
    "Secretlab Titan Evo",
  ])("%s fica sem tipo", (name) => {
    expect(inferChairType(name)).toBeNull();
  });
});

describe("tipo, specs e modelo", () => {
  it("cada tipo tem o próprio modelo, planejado no catálogo", () => {
    expect(chairModelId("gamer")).toBe("chair_gaming");
    expect(chairModelId("ergonomica")).toBe("chair_ergonomic");
    for (const type of CHAIR_TYPES) {
      expect(PLANNED_MODEL_IDS, type).toContain(chairModelId(type));
    }
  });

  it("specs com o tipo; sem tipo, modelo gamer sem specs.tipo", () => {
    expect(chairTypeFields("ergonomica")).toEqual({
      specs: { tipo: "ergonomica" },
      modelo_3d_id: "chair_ergonomic",
    });
    expect(chairTypeFields("gamer")).toEqual({ specs: { tipo: "gamer" }, modelo_3d_id: "chair_gaming" });
    expect(chairTypeFields(null)).toEqual({ specs: {}, modelo_3d_id: "chair_gaming" });
  });

  it("chairTypeOf ignora valores fora da lista", () => {
    expect(chairTypeOf({ tipo: "gamer" })).toBe("gamer");
    expect(chairTypeOf({ tipo: "escritorio" })).toBeNull();
    expect(chairTypeOf({})).toBeNull();
  });
});

describe("importação das cadeiras", () => {
  function importChair(name: string) {
    const result = mapRecord("chair", {
      opendb_id: "31C84520-0000-4000-8000-000000000000",
      metadata: { name, manufacturer: "Marca" },
    });
    if (result.kind !== "ok") throw new Error(result.reason);
    return result.product;
  }

  it("grava o tipo e o modelo do tipo, mantendo a cor do nome", () => {
    expect(importChair("LiberNovo Omni 45 cm Space Grey Ergonomic Chair")).toMatchObject({
      specs: { tipo: "ergonomica" },
      modelo_3d_id: "chair_ergonomic",
      params_3d: { cor: "#8a8d93" },
    });
    expect(importChair("BLACKLYTE Athena Gaming Chair Fabric Black")).toMatchObject({
      specs: { tipo: "gamer" },
      modelo_3d_id: "chair_gaming",
    });
  });

  it("sem pista, fica sem tipo e com o modelo gamer", () => {
    const product = importChair("Generic Monobloc Chair");
    expect(product.specs).toEqual({});
    expect(product.modelo_3d_id).toBe("chair_gaming");
  });
});

const ID = "11111111-1111-4111-8111-111111111111";

function chair(specs: Product["specs"], modelo = "chair_gaming"): Product {
  return {
    id: ID,
    categoria: "chair",
    nome: "Cadeira",
    marca: "Marca",
    specs,
    modelo_3d_id: modelo,
    params_3d: { cor: "#1e1f24" },
    fonte: "buildcores-open-db",
  };
}

describe("correção de tipo em overrides.json", () => {
  it("specs.tipo troca o modelo e mantém a cor", () => {
    const [fixed] = applyOverrides([chair({ tipo: "gamer" })], {
      [ID]: { specs: { tipo: "ergonomica" } },
    }).products;
    expect(fixed).toMatchObject({
      specs: { tipo: "ergonomica" },
      modelo_3d_id: "chair_ergonomic",
      params_3d: { cor: "#1e1f24" },
    });
  });

  it("tipo null deixa sem tipo e volta ao modelo gamer", () => {
    const [fixed] = applyOverrides([chair({ tipo: "ergonomica" }, "chair_ergonomic")], {
      [ID]: { specs: { tipo: null } },
    }).products;
    expect(fixed?.specs).toEqual({});
    expect(fixed?.modelo_3d_id).toBe("chair_gaming");
  });

  it.each<[string, string | number | boolean]>([
    ["acento", "ergonômica"],
    ["maiúsculas", "Gamer"],
    ["outro tipo", "escritorio"],
    ["número", 1],
    ["booleano", true],
  ])("tipo inválido (%s) é erro com o id e a lista do que vale", (_, tipo) => {
    const run = () => applyOverrides([chair({})], { [ID]: { specs: { tipo } } });
    expect(run).toThrow(`override de ${ID}: tipo de cadeira inválido "${String(tipo)}"`);
    expect(run).toThrow(/gamer, ergonomica ou null/);
  });

  it("modelo_3d_id trazido pela correção vale mais que o do tipo", () => {
    const [fixed] = applyOverrides([chair({})], {
      [ID]: { specs: { tipo: "ergonomica" }, modelo_3d_id: "chair_gaming" },
    }).products;
    expect(fixed).toMatchObject({ specs: { tipo: "ergonomica" }, modelo_3d_id: "chair_gaming" });
  });

  it("correção sem specs.tipo não mexe no modelo da cadeira", () => {
    const original = chair({ tipo: "ergonomica" }, "chair_ergonomic");
    const [fixed] = applyOverrides([original], { [ID]: { nome: "Cadeira corrigida" } }).products;
    expect(fixed).toMatchObject({ nome: "Cadeira corrigida", modelo_3d_id: "chair_ergonomic" });
  });

  it("fora das cadeiras, tipo é uma spec comum (a RAM tem tipo DDR5)", () => {
    const ram = { ...chair({ tipo: "DDR4" }), categoria: "ram" as const, modelo_3d_id: null };
    expect(applyChairTypeOverride(ram, { specs: { tipo: "DDR5" } })).toBe(ram);
    const [fixed] = applyOverrides([ram], { [ID]: { specs: { tipo: "DDR5" } } }).products;
    expect(fixed).toMatchObject({ specs: { tipo: "DDR5" }, modelo_3d_id: null });
  });

  it("o mesmo tipo aplicado de novo dá o mesmo resultado (seed repetido)", () => {
    const override = { [ID]: { specs: { tipo: "ergonomica" } } };
    const [once] = applyOverrides([chair({})], override).products;
    const [twice] = applyOverrides(once ? [once] : [], override).products;
    expect(twice).toEqual(once);
  });
});

function readCatalog(name: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), CATALOG_DIR, name), "utf8"));
}

const CATALOG_FILES = [...IMPORTED_CATEGORY_IDS.map((category) => importedFileName(category)), MANUAL_FILE];

describe("varredura das cadeiras do catálogo", () => {
  const catalog = CATALOG_FILES.flatMap((name) => CatalogFileSchema.parse(readCatalog(name)).produtos);
  const chairs = catalog.filter((product) => product.categoria === "chair");
  const survey = surveyChairTypes(catalog);
  const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));

  it("passa pelo catálogo inteiro e conta toda cadeira, por tipo ou sem tipo", () => {
    expect(chairs.length).toBeGreaterThan(0);
    const counted = Object.values(survey.porTipo).reduce((sum, n) => sum + n, 0);
    expect(counted + survey.semTipo.length).toBe(chairs.length);
    for (const type of CHAIR_TYPES) {
      expect(survey.porTipo[type], type).toBeGreaterThan(0);
    }
    expect(formatChairSurvey(survey)).toMatch(/^gamer: \d+, ergonomica: \d+, sem tipo: \d+$/);
  });

  it("toda cadeira usa chair_gaming ou chair_ergonomic, conforme o tipo", () => {
    const wrong = chairs.filter(
      (product) => product.modelo_3d_id !== chairModelId(chairTypeOf(product.specs) ?? "gamer"),
    );
    expect(wrong.map((product) => product.nome)).toEqual([]);
  });

  it("chair.json está em dia com as regras e com overrides.json", () => {
    const stale = chairs.filter((product) => {
      const fixed = overrides[product.id]?.specs;
      const expected = fixed && Object.hasOwn(fixed, "tipo") ? fixed.tipo : inferChairType(product.nome);
      return chairTypeOf(product.specs) !== expected;
    });
    expect(stale.map((product) => product.nome)).toEqual([]);
  });

  it("todo tipo de cadeira em overrides.json está na lista", () => {
    const chairIds = new Set(chairs.map((product) => product.id));
    const invalid = Object.entries(overrides).filter(([id, override]) => {
      const specs = override.specs;
      if (!chairIds.has(id) || !specs || !Object.hasOwn(specs, "tipo")) return false;
      return specs.tipo !== null && !(CHAIR_TYPES as readonly unknown[]).includes(specs.tipo);
    });
    expect(invalid.map(([id]) => id)).toEqual([]);
  });

  it("Razer Fujin vai para a ergonômica pela correção, e a Iskur V2 X fica gamer", () => {
    const byExactName = (nome: string) => chairs.find((product) => product.nome === nome);
    expect(byExactName("Razer Fujin Pro - Mesh Gaming Chair")).toMatchObject({
      specs: { tipo: "ergonomica" },
      modelo_3d_id: "chair_ergonomic",
    });
    expect(byExactName("Razer Iskur V2 X - Light Gray - Fabric")).toMatchObject({
      specs: { tipo: "gamer" },
      modelo_3d_id: "chair_gaming",
    });
  });

  it("as três HBADA X7 vão para a ergonômica pela correção", () => {
    const hbada = chairs.filter((product) => product.nome.startsWith("HBADA X7 "));
    expect(hbada.map((product) => product.nome).sort()).toEqual([
      "HBADA X7 Air",
      "HBADA X7 Black",
      "HBADA X7 Grey",
    ]);
    for (const product of hbada) {
      expect(product, product.nome).toMatchObject({
        specs: { tipo: "ergonomica" },
        modelo_3d_id: "chair_ergonomic",
      });
    }
  });
});

/** Nomes que não são de cadeira de mesa: saem com `excluir: true` em overrides.json. */
const NOT_DESK_CHAIR = /\b(sofa|futon|recliner|lounge|easy chair|monobloc|pouf|ottoman|bean ?bag|stool|bench)\b/i;

describe("só cadeira de mesa no catálogo", () => {
  const catalog = CATALOG_FILES.flatMap((name) => CatalogFileSchema.parse(readCatalog(name)).produtos);
  const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));
  const excludedIds = Object.entries(overrides)
    .filter(([, override]) => override.excluir)
    .map(([id]) => id);

  it("nenhuma cadeira tem nome de sofá, futon, reclinável, lounge, monobloco, pufe ou banco", () => {
    const chairs = catalog.filter((product) => product.categoria === "chair");
    expect(chairs.filter((product) => NOT_DESK_CHAIR.test(product.nome)).map((product) => product.nome)).toEqual(
      [],
    );
  });

  it("a regra pega os nomes que saíram", () => {
    for (const name of [
      "Generic Monobloc Chair",
      "GTPLAYER 3-in-1 Folding Floor Sofa Bed B002 - Beige",
      "GTPLAYER Futon-Sofa B001 - BLACK",
      "GTPLAYER Recliner Chair H7134 - Beige",
      "IKEA BRÄNNBOLL Gaming easy chair",
      "IKEA BRÄNNBOLL Gaming lounge chair",
      "IKEA BRÄNNBOLL Inflatable gaming lounge chair",
    ]) {
      expect(NOT_DESK_CHAIR.test(name), name).toBe(true);
    }
    for (const name of ["GTPLAYER Footrest Series GT800A - BLACK", "IKEA LÄKTARE Conference chair"]) {
      expect(NOT_DESK_CHAIR.test(name), name).toBe(false);
    }
  });

  it("peça com excluir: true não está no catálogo nem na busca de cadeira", async () => {
    expect(excludedIds.length).toBeGreaterThan(0);
    const repo = createMemoryCatalogRepository(catalog);
    expect(await repo.getByIds(excludedIds)).toEqual([]);
    for (const texto of ["sofa", "futon", "recliner", "lounge", "easy chair", "monobloc"]) {
      const { produtos } = await repo.search({ categoria: "chair", texto });
      expect(produtos.map((product) => product.nome), texto).toEqual([]);
    }
  });
});
