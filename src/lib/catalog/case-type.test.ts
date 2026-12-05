import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifestJson from "../../../public/models/manifest.json";
import { CASE_MODEL_IDS } from "../models/case-models";
import { parseModelManifest } from "../models/manifest";
import {
  CASE_FRONTS,
  CASE_TYPES,
  type CaseClass,
  applyCaseTypeOverride,
  caseClassOf,
  caseModelFields,
  caseModelId,
  caseParts,
  classifyCase,
  formatCaseSurvey,
  hasPanoramicHint,
  inferCaseFront,
  inferFrontFans,
  isCaseType,
  surveyCaseTypes,
} from "./case-type";
import { CATALOG_DIR, OVERRIDES_FILE, importedFileName } from "./files";
import { mapRecord } from "./mappers";
import { PLANNED_MODEL_IDS } from "./models3d";
import { OverridesFileSchema, applyOverrides } from "./overrides";
import { CatalogFileSchema, type Product } from "./product";

const ATX = ["ATX", "Micro ATX", "Mini-ITX"];
const EATX = [...ATX, "EATX"];
const MICRO = ["Micro ATX", "Mini-ITX"];

/** Nomes crus e campos de registros reais da buildcores-open-db. */
function classify(name: string, formFactor = "ATX Mid Tower", motherboards: readonly string[] = ATX): CaseClass {
  return classifyCase({ name, formFactor, motherboards });
}

describe("tipo do gabinete", () => {
  it.each<[string, string, readonly string[]]>([
    ["Lian Li PC-O11 Dynamic ATX Full Tower Black Tempered Glass Side Panel", "ATX Full Tower", EATX],
    ["Lian Li O11 Dynamic EVO ATX Mid Tower Black Tinted Tempered Glass Side Panel", "ATX Mid Tower", EATX],
    ["LIAN LI O11 EVO RGB White Aluminum / Steel / Tempered Glass ATX Mid Tower Computer Case", "ATX Mid Tower", ATX],
    ["Lian Li O11D XL-A ATX Full Tower Silver / Black Tempered Glass", "ATX Full Tower", EATX],
    ["HYTE Y60 ATX Mid Tower Red / Black with Tempered Glass Side Panel and USB 3.2 Gen 2 Type-C, USB 3.2 Gen 1 Type-A", "ATX Mid Tower", EATX],
    ["HYTE - Y70 touch infinite Dual Chamber ATX Mid Tower Modern Aesthetic Case With Integrated 2.5K IPS Touchscreen - Pitch Black", "ATX Mid Tower", EATX],
    ["Corsair 2500X Micro ATX Mini Tower Walnut with Tempered Glass Side Panel", "Micro ATX Mini Tower", MICRO],
    ["Corsair FRAME 4500X RS-R ARGB Panoramic Glass Mid-Tower PC Case White", "ATX Mid Tower", EATX],
    ["NZXT H6 Flow ATX Mid Tower Black with Tempered Glass Side Panel", "ATX Mid Tower", ATX],
    ["Phanteks NV7 ATX Full Tower Black", "ATX Full Tower", EATX],
    ["Montech KING 95 PRO ATX Mid Tower Black Tempered Glass Side Panel", "ATX Mid Tower", EATX],
    ["Thermaltake View 380 XL WS ARGB Mid Tower Chassis Wood Edition Black", "ATX Mid Tower", ATX],
    ["TRYX Luca L70 ATX PC Case Panoramic Glass with Front Panel ATX Case Bottom Mount PSU Black", "ATX Mid Tower", EATX],
  ])("panorâmico antes do tamanho, com frente de vidro: %s", (name, formFactor, boards) => {
    expect(classify(name, formFactor, boards)).toMatchObject({ tipo: "panoramico", frente: "vidro" });
  });

  it("Dual Chamber e Panoramic valem sozinhos; o 360 do radiador não", () => {
    expect(hasPanoramicHint("Exemplo Z9 Dual-Chamber ATX Mid Tower")).toBe(true);
    expect(hasPanoramicHint("Gigabyte C500 PANORAMIC STEALTH ATX Mid Tower White")).toBe(true);
    expect(classify("Cooler Master Elite 360 ATX Mini Tower Black", "ATX Mini Tower")).toEqual({ tipo: "torre_media" });
    expect(classify("HAVN BF 360 Flow White")).toEqual({ tipo: "torre_media_malha", frente: "malha" });
  });

  it("o Lian Li O11 Air não é panorâmico: frente de malha", () => {
    expect(classify("Lian Li O11 Air Mini ATX Mid Tower Black with Tempered Glass Side Panel", "ATX Mid Tower", EATX)).toEqual({
      tipo: "torre_media_malha",
      frente: "malha",
    });
    expect(classify("Lian Li PC-O11 Air ATX Full Tower Black Tempered Glass", "ATX Full Tower")).toEqual({
      tipo: "torre_completa",
      frente: "malha",
    });
  });

  it("compacto pelo Mini ITX Tower ou pela placa até Mini-ITX; Mini-ITX no nome não prova nada", () => {
    expect(classify("Cooler Master MasterBox NR200 Mini-ITX Desktop Black", "Mini ITX Tower", ["Mini-ITX"])).toEqual({
      tipo: "compacto",
    });
    expect(classify("Jonsbo NV10 Mini-ITX Desktop Black / Brown", "Mini ITX Tower", ["Mini-ITX", "Flex ATX"]).tipo).toBe(
      "compacto",
    );
    expect(classify("Exemplo SFF ATX Mini Tower", "ATX Mini Tower", ["Mini-ITX", "Mini DTX"]).tipo).toBe("compacto");
    const fighter =
      "MONTECH Fighter 500 Black ATX Mid-Tower Computer Gaming Case, Pre-Installed Four Rainbow LED Fans, " +
      "High Airflow Mesh 3D Front Panel, Tempered Glass, Magnetic Dust Filter, ATX / Micro ATX / Mini ITX";
    expect(classify(fighter)).toEqual({ tipo: "torre_media_malha", frente: "malha", ventoinhas_frontais: 4 });
  });

  it("mini torre pela placa até Micro ATX; sem placas, pelo começo do formato", () => {
    expect(classify("Fractal Design Meshify C Mini Micro ATX Mini Tower Black", "Micro ATX Mini Tower", MICRO)).toEqual({
      tipo: "mini_torre",
      frente: "malha",
    });
    expect(classify("1STPLAYER T3 Micro ATX Mid Tower Black", "Micro ATX Mid Tower", MICRO).tipo).toBe("mini_torre");
    expect(classify("Exemplo Micro ATX Mini Tower", "Micro ATX Mini Tower", []).tipo).toBe("mini_torre");
    // Micro ATX Mid Tower que aceita ATX: a placa manda.
    expect(classify("Exemplo M ATX", "Micro ATX Mid Tower", ATX).tipo).toBe("torre_media");
  });

  it("torre completa pelo Full Tower, com a frente que o nome disser", () => {
    expect(classify("Cougar DarkBlader-G ATX Full Tower Black / Silver with Tempered Glass Side Panel and USB 3.2 Gen 1 Type-A Front Panel", "ATX Full Tower")).toEqual({
      tipo: "torre_completa",
    });
    expect(classify("Corsair iCUE 7000X RGB ATX Full Tower Case", "ATX Full Tower", EATX)).toEqual({
      tipo: "torre_completa",
      frente: "vidro",
    });
  });

  it("torre média: malha pelo nome cru, vidro pela frente de vidro, madeira no modelo de malha", () => {
    expect(classify("Fractal Design Meshify C ATX Mid Tower Black")).toEqual({ tipo: "torre_media_malha", frente: "malha" });
    expect(classify("Corsair 4000D Airflow ATX Mid Tower Black Tempered Glass Side Panel, w/750 W Power Supply", "ATX Mid Tower", EATX).tipo).toBe(
      "torre_media_malha",
    );
    expect(classify("Phanteks Eclipse P400A ATX Mid Tower Black with Tempered Glass Side Panel and USB 3.2 Gen 1 Type-A").frente).toBe(
      "malha",
    );
    expect(classify("Corsair iCUE 5000X RGB ATX Mid Tower Black Tempered Glass Side Panel", "ATX Mid Tower", EATX)).toEqual({
      tipo: "torre_media_vidro",
      frente: "vidro",
    });
    expect(classify("NZXT H510 Elite ATX Mid Tower Black with Tempered Glass Side Panel and Front I/O: USB 3.2 Gen 2 Type-C")).toEqual({
      tipo: "torre_media_vidro",
      frente: "vidro",
    });
    expect(classify("Fractal Design North ATX Mid Tower Charcoal Black with Mesh Side Panel and USB 3.2 Gen 2 Type-C")).toEqual({
      tipo: "torre_media",
      frente: "madeira",
    });
  });

  it("torre média sem pista fica torre_media, sem frente nem ventoinhas", () => {
    expect(classify("be quiet! Silent Base 802 ATX Mid Tower Black with Tempered Glass Side Panel and USB 3.2 Gen 2 Type-C")).toEqual({
      tipo: "torre_media",
    });
  });
});

describe("frente pelo nome", () => {
  it.each<[string, string | undefined]>([
    ["Fractal Design North ATX Mid Tower PC Case - Chalk White with Walnut Front and Mesh Side Panel", "madeira"],
    ["Fractal Design Terra Jade Mini-ITX Desktop Green / Brown Mesh Side Panel", "madeira"],
    ["Fractal Design North XL Momentum Edition Black ATX Full TowerChassis with Blackened Oak Front", "madeira"],
    // Só a lateral de malha: a frente do North XL continua de madeira.
    ["Fractal Design North XL ATX Full Tower Black with Mesh Side Panel and USB 3.2 Gen 2 Type-C", "madeira"],
    ["Lian Li A3-mATX Micro ATX Mini Tower Black / Brown Wood Mesh Side Panel", "madeira"],
    // Mesh dito no nome vence a madeira.
    ["Asus ProArt PA401 Wood Edition ATX Mid Tower Black Mesh", "malha"],
    ["Exemplo Fractal Design North Mesh ATX Mid Tower", "malha"],
    // Lancool 207, 216 e III têm frente de malha; os outros Lancool não dizem.
    ["Lian Li LANCOOL 216 EATX Mid Tower Black Tempered Glass Side Panel", "malha"],
    ["Lian Li LANCOOL III ATX Mid Tower Black RGB Tempered Glass Side Panel", "malha"],
    ["Lian Li Lancool 207 Digital ATX Mid Tower Black with Tempered Glass Side Panel", "malha"],
    ["Lian Li LANCOOL II-W ATX Mid Tower White / Black Tempered Glass Side Panel", undefined],
    ["Lian Li LANCOOL 205 ATX Mid Tower White Tempered Glass Side Panel", undefined],
    ["Lian Li LANCOOL 217 ATX Mid Tower Black / Brown with Tempered Glass Side Panel", undefined],
    // Solid desfaz a pista do Air e do Airflow, mas não a do Mesh.
    ["Fractal Design Pop Air Black ATX High-Airflow Solid Panel Mid Tower Computer Case", undefined],
    ["Fractal Design Pop 2 Air Black Solid - ATX Mid Tower", undefined],
    ["Fractal Design Pop Air ATX Mid Tower Black", "malha"],
    ["Exemplo Solid Mesh ATX Mid Tower", "malha"],
    ["Cooler Master MasterBox MB500 ATX Mid-Tower with Three 120mm RGB Fans, Front Semi-Meshed Ventilation", "malha"],
    ["Cougar Archon 2 ATX Mid Tower White Mesh RGB Tempered Glass Side Panel", "malha"],
    ["Corsair iCUE 220T RGB Airflow ATX Mid Tower Black Tempered Glass Side Panel", "malha"],
    ["Deepcool MATREXX 55 MESH ADD-RGB 4F ATX Mid Tower Black Tempered Glass", "malha"],
    ["Corsair iCUE 220T RGB ATX Mid Tower Black Tempered Glass Side Panel", "vidro"],
    ["Deepcool MATREXX 55 V3 ADD-RGB 3F ATX Mid Tower Black Tempered Glass Side Panel", "vidro"],
    ["Exemplo X ATX Mid Tower Tempered Glass Front", "vidro"],
    ["Exemplo X ATX Mid Tower Black Front Tempered Glass", "vidro"],
    ["AMANSON PC CASE ATX Gaming PC Cases ,Mid-Tower USB 3.0 with Double Tempered Glass Full View Computer Cases Black", "vidro"],
    // A lateral de malha e a porta USB da frente não dizem nada da frente.
    ["Jonsbo N10 Mini-ITX Tower Silver with Mesh Side Panel and USB 3.2 Gen 2 Type-C Front Panel", undefined],
    ["Exemplo X ATX Mid Tower with Dual Tempered Glass Side Panels", undefined],
    ["Exemplo X ATX Mid Tower Front Panel Tempered Glass Side Panel", undefined],
    ["Thermaltake S300 ATX Mid Tower Black Tempered Glass Edition, Front USB 3.2 Gen 1 & USB 2.0", undefined],
  ])("%s → %s", (name, front) => {
    expect(inferCaseFront(name)).toBe(front);
  });

  it("nunca chuta frente sólida", () => {
    expect(inferCaseFront("ADATA XPG DEFENDER ATX Mid Tower Black")).toBeUndefined();
  });
});

describe("ventoinhas frontais pelo nome", () => {
  it.each<[string, number | undefined]>([
    ["LIAN LI Mesh Airflow ATX PC Case Gaming Computer Case Mid-Tower Chassis with 3 ARGB PWM Fans Pre-Installed", 3],
    ["Lian Li Vector V100 ATX Mid Tower Black with 4x ARGB Fans Tempered Glass Side Panel - V100RX", 4],
    ["darkFlash DY460 ATX PC Case BLACK 4× ARGB PWM Fans Included", 4],
    ["CoolerMaster MasterBox TD500 Mesh Airflow ATX Mid-Tower with Polygonal Mesh Front Panel, Three 120mm ARGB Lighting Fans", 3],
    ["Phanteks Eclipse G300A (3 Fan) ATX Mid Tower Black Tempered Glass Side Panel", 3],
    ["darkFlash DY470 ATX Mid Tower White Tempered Glass Side Panel (1 PWM ARGB Fans)", 1],
    ["darkFlash DS900 ATX Mid-Tower PC Case, Pre-Install 1Non-LED PWM ARGB Fans Computer Case", 1],
    ["Exemplo X ATX Mid Tower with 3 x 120mm ARGB Fans", 3],
    ["Deepcool MATREXX 55 ATX Mid Tower Black Tempered Glass Side Panel A-RGB 3F", 3],
    // Mais que 4 é o total do gabinete: fica em 4.
    ["FOIFKIN F600 PC Case - Pre-Installed 7 PWM ARGB Fan, ATX Mid-Tower, FOIFKIN (White, F600)", 4],
    ["Phanteks ECLIPSE G500A DRGB (Fanless) ATX Mid Tower Black Tempered Glass Side Panel", 0],
    ["AMANSON PC CASE ATX Gaming PC Cases (Fans are not Included) (H6)", 0],
    ["Micro ATX case Gaming PC Computer case, PSU and HDD/SSD Installed at The top, Without Fan Black", 0],
    ["Thermaltake S300 Tempered Glass Edition ATX Mid-Tower Computer Case with 120mm Rear Fan Pre-Installed", undefined],
    ["ASUS ROG Hyperion GR701 EATX full-tower computer case, supports up to 2 x 420mm radiators", undefined],
    ["Lian Li Vector V100R Mini With ARGB Fans", undefined],
    ["GAMDIAS ATLAS M1 ATX Mid Tower White with Tempered Glass Side Panel, USB 3.2 Gen 1 Type-A, and 420 x 210 x 465 mm", undefined],
  ])("%s → %s", (name, fans) => {
    expect(inferFrontFans(name)).toBe(fans);
  });
});

describe("modelo 3D e partes", () => {
  it.each<[CaseClass, string]>([
    [{ tipo: "panoramico", frente: "vidro" }, "case_panoramic"],
    [{ tipo: "compacto" }, "case_compact"],
    [{ tipo: "mini_torre", frente: "madeira" }, "case_mini"],
    [{ tipo: "torre_completa" }, "case_full"],
    [{ tipo: "torre_media_malha", frente: "malha" }, "case_mid_mesh"],
    [{ tipo: "torre_media_vidro", frente: "vidro" }, "case_mid_glass"],
    [{ tipo: "torre_media" }, "pc_case_mid"],
    [{ tipo: "torre_media", frente: "madeira" }, "case_mid_mesh"],
  ])("%o usa %s", (classe, model) => {
    expect(caseModelId(classe.tipo, classe.frente)).toBe(model);
  });

  it("torre média sem pista sai igual a antes: pc_case_mid só com a lateral", () => {
    expect(caseModelFields({ tipo: "torre_media", glass: true })).toEqual({
      modelo_3d_id: "pc_case_mid",
      partes: { part_glass_panel: true },
    });
  });

  it("ventoinhas visíveis pela quantidade, até 3; sem quantidade, as 3", () => {
    const fans = (ventoinhas?: number) => caseParts("case_mid_glass", { glass: true, ventoinhas });
    expect(fans()).toEqual({ part_glass_panel: true, part_fan_1: true, part_fan_2: true, part_fan_3: true });
    expect(fans(1)).toEqual({ part_glass_panel: true, part_fan_1: true, part_fan_2: false, part_fan_3: false });
    expect(fans(0)).toMatchObject({ part_fan_1: false, part_fan_2: false, part_fan_3: false });
    expect(fans(4)).toMatchObject({ part_fan_1: true, part_fan_2: true, part_fan_3: true });
    expect(caseParts("case_compact", { glass: false, ventoinhas: 2 })).toEqual({ part_glass_panel: false });
  });

  it("madeira só no modelo de malha, e escondida quando a frente não é de madeira", () => {
    expect(caseModelFields({ tipo: "torre_media", frente: "madeira", glass: false })).toEqual({
      modelo_3d_id: "case_mid_mesh",
      partes: { part_glass_panel: false, part_front_wood: true },
    });
    expect(caseParts("case_mid_mesh", { glass: true, frente: "malha" })).toEqual({
      part_glass_panel: true,
      part_front_wood: false,
    });
    expect(caseParts("case_full", { glass: true, frente: "madeira" })).not.toHaveProperty("part_front_wood");
  });

  it("todo modelo da família está planejado e publica no manifesto as partes que o catálogo usa", () => {
    const parsed = parseModelManifest(manifestJson);
    if (!parsed.ok) throw new Error(parsed.error);
    const parts = new Map(parsed.manifest.models.map((model) => [model.id, model.params.parts]));
    for (const tipo of CASE_TYPES) {
      for (const frente of [undefined, ...CASE_FRONTS]) {
        const { modelo_3d_id, partes } = caseModelFields({ tipo, frente, glass: true });
        expect(CASE_MODEL_IDS, modelo_3d_id).toContain(modelo_3d_id);
        expect(PLANNED_MODEL_IDS, modelo_3d_id).toContain(modelo_3d_id);
        for (const part of Object.keys(partes)) expect(parts.get(modelo_3d_id), modelo_3d_id).toContain(part);
      }
    }
  });
});

const ID = "33333333-3333-4333-8333-333333333333";

function pcCase(specs: Product["specs"], modelo = "pc_case_mid", partes: Record<string, boolean> = { part_glass_panel: true }): Product {
  return {
    id: ID,
    categoria: "pc_case",
    nome: "Gabinete",
    marca: "Marca",
    specs: { formato: "ATX Mid Tower", tipo: "torre_media", ...specs },
    modelo_3d_id: modelo,
    params_3d: { cor: "#1e1f24", partes },
    fonte: "buildcores-open-db",
  };
}

describe("correção de tipo em overrides.json", () => {
  const fix = (product: Product, override: Parameters<typeof applyOverrides>[1][string]) =>
    applyOverrides([product], { [ID]: override }).products[0];

  it("specs.tipo troca o modelo e as partes, mantendo a cor e a lateral", () => {
    expect(fix(pcCase({}, "pc_case_mid", { part_glass_panel: false }), { specs: { tipo: "panoramico" } })).toMatchObject({
      specs: { tipo: "panoramico" },
      modelo_3d_id: "case_panoramic",
      params_3d: {
        cor: "#1e1f24",
        partes: { part_glass_panel: false, part_fan_1: true, part_fan_2: true, part_fan_3: true },
      },
    });
  });

  it("specs.frente madeira numa torre média leva ao modelo de malha com as ripas", () => {
    expect(fix(pcCase({}), { specs: { frente: "madeira" } })).toMatchObject({
      modelo_3d_id: "case_mid_mesh",
      params_3d: { partes: { part_glass_panel: true, part_front_wood: true } },
    });
  });

  it("frente null tira a spec e volta ao modelo de antes", () => {
    const wood = pcCase({ frente: "madeira" }, "case_mid_mesh", { part_glass_panel: true, part_front_wood: true });
    const fixed = fix(wood, { specs: { frente: null } });
    expect(fixed?.specs).not.toHaveProperty("frente");
    expect(fixed).toMatchObject({ modelo_3d_id: "pc_case_mid", params_3d: { partes: { part_glass_panel: true } } });
    expect(fixed?.params_3d.partes).toEqual({ part_glass_panel: true });
  });

  it("specs.ventoinhas_frontais esconde as ventoinhas que sobram", () => {
    const glass = pcCase({ tipo: "torre_media_vidro", frente: "vidro" }, "case_mid_glass");
    expect(fix(glass, { specs: { ventoinhas_frontais: 1 } })?.params_3d.partes).toEqual({
      part_glass_panel: true,
      part_fan_1: true,
      part_fan_2: false,
      part_fan_3: false,
    });
  });

  it("modelo_3d_id e params_3d trazidos pela correção valem mais", () => {
    const fixed = fix(pcCase({}), {
      specs: { tipo: "torre_completa" },
      modelo_3d_id: "case_mini",
      params_3d: { cor: "#f1f1f1" },
    });
    expect(fixed).toMatchObject({ modelo_3d_id: "case_mini", params_3d: { cor: "#f1f1f1" } });
    expect(fixed?.params_3d.partes).toBeUndefined();
    const onlyModel = fix(pcCase({}), { specs: { tipo: "torre_completa" }, modelo_3d_id: "case_mid_glass" });
    expect(onlyModel?.params_3d.partes).toMatchObject({ part_fan_1: true });
  });

  it.each<[string, Record<string, string | number | boolean | null>, RegExp]>([
    ["tipo fora da lista", { tipo: "aquario" }, /tipo de gabinete inválido "aquario": use panoramico, /],
    ["tipo null", { tipo: null }, /tipo de gabinete inválido "null"/],
    ["frente fora da lista", { frente: "acrilico" }, /frente de gabinete inválido "acrilico"/],
    ["ventoinhas demais", { ventoinhas_frontais: 5 }, /ventoinhas_frontais de gabinete inválido "5": use um inteiro de 0 a 4 ou null/],
    ["ventoinhas em texto", { ventoinhas_frontais: "três" }, /ventoinhas_frontais de gabinete inválido "três"/],
  ])("%s é erro com o id da peça", (_, specs, message) => {
    const run = () => applyOverrides([pcCase({})], { [ID]: { specs } });
    expect(run).toThrow(`override de ${ID}: `);
    expect(run).toThrow(message);
  });

  it("correção sem spec de tipo não mexe no modelo; fora dos gabinetes, frente é uma spec comum", () => {
    const glass = pcCase({ tipo: "torre_media_vidro" }, "case_mid_glass", { part_glass_panel: true, part_fan_1: false });
    expect(fix(glass, { nome: "Gabinete corrigido", specs: { gpu_max_mm: 380 } })).toMatchObject({
      nome: "Gabinete corrigido",
      modelo_3d_id: "case_mid_glass",
      params_3d: { partes: { part_glass_panel: true, part_fan_1: false } },
    });
    const chair = { ...pcCase({}), categoria: "chair" as const, modelo_3d_id: "chair_gaming" };
    expect(applyCaseTypeOverride(chair, { specs: { frente: "aquario" } })).toBe(chair);
  });

  it("a mesma correção aplicada de novo dá o mesmo resultado (seed repetido)", () => {
    const override = { [ID]: { specs: { tipo: "torre_media_vidro", ventoinhas_frontais: 2 } } };
    const [once] = applyOverrides([pcCase({})], override).products;
    const [twice] = applyOverrides(once ? [once] : [], override).products;
    expect(twice).toEqual(once);
  });
});

describe("importação dos gabinetes", () => {
  function importCase(name: string, fields: Record<string, unknown>) {
    const result = mapRecord("pc_case", {
      opendb_id: ID,
      metadata: { name, manufacturer: "Marca" },
      form_factor: "ATX Mid Tower",
      supported_motherboard_form_factors: ATX,
      side_panel: "Tempered Glass",
      color: ["BLACK"],
      ...fields,
    });
    if (result.kind !== "ok") throw new Error(result.reason);
    return result.product;
  }

  it("lê o nome cru, antes do corte em 'with', e as placas-mãe do registro", () => {
    expect(importCase("Exemplo Q1 ATX Mid Tower Black with Mesh Front Panel and 3 x 120mm ARGB Fans", {})).toMatchObject({
      nome: "Exemplo Q1 ATX Mid Tower Black",
      specs: { tipo: "torre_media_malha", frente: "malha", ventoinhas_frontais: 3 },
      modelo_3d_id: "case_mid_mesh",
      params_3d: { cor: "#1e1f24", partes: { part_glass_panel: true, part_front_wood: false } },
    });
    expect(importCase("Exemplo Q2 Micro ATX Mid Tower Black", { form_factor: "Micro ATX Mid Tower", supported_motherboard_form_factors: MICRO })).toMatchObject({
      specs: { tipo: "mini_torre" },
      modelo_3d_id: "case_mini",
    });
  });

  it("placas-mãe com tipo errado são ignoradas sem derrubar a peça", () => {
    expect(importCase("Exemplo Q3 Micro ATX Mini Tower", { form_factor: "Micro ATX Mini Tower", supported_motherboard_form_factors: "Micro ATX" }).specs.tipo).toBe(
      "mini_torre",
    );
  });
});

function readCatalog(name: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), CATALOG_DIR, name), "utf8"));
}

describe("varredura dos gabinetes do catálogo", () => {
  const cases = CatalogFileSchema.parse(readCatalog(importedFileName("pc_case"))).produtos;
  const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));
  const survey = surveyCaseTypes(cases);
  const byName = (nome: string) => cases.find((product) => product.nome === nome);

  it("todo gabinete tem tipo da lista e o modelo e as partes que seguem a classe", () => {
    expect(cases.length).toBeGreaterThan(3000);
    const stale = cases.filter((product) => {
      if (overrides[product.id]?.modelo_3d_id !== undefined || overrides[product.id]?.params_3d !== undefined) return false;
      const fields = caseModelFields({
        ...caseClassOf(product.specs),
        glass: product.params_3d.partes?.part_glass_panel === true,
      });
      return (
        !isCaseType(product.specs.tipo) ||
        product.modelo_3d_id !== fields.modelo_3d_id ||
        JSON.stringify(product.params_3d.partes) !== JSON.stringify(fields.partes)
      );
    });
    expect(stale.map((product) => product.nome)).toEqual([]);
  });

  it("os casos reais: panorâmicos, malha, madeira, compacto, mini torre, torre completa e o padrão", () => {
    expect(byName("Lian Li PC-O11 Dynamic ATX Full Tower Black Tempered Glass Side Panel")?.modelo_3d_id).toBe("case_panoramic");
    expect(byName("HYTE Y60 ATX Mid Tower Red / Black")?.modelo_3d_id).toBe("case_panoramic");
    expect(byName("Fractal Design Meshify C ATX Mid Tower Black")?.modelo_3d_id).toBe("case_mid_mesh");
    expect(byName("Fractal Design North ATX Mid Tower Charcoal Black")).toMatchObject({
      specs: { tipo: "torre_media", frente: "madeira" },
      modelo_3d_id: "case_mid_mesh",
      params_3d: { partes: { part_front_wood: true } },
    });
    expect(byName("Cooler Master MasterBox NR200 Mini-ITX Desktop Black")?.modelo_3d_id).toBe("case_compact");
    expect(byName("Fractal Design Meshify C Mini Micro ATX Mini Tower Black")?.modelo_3d_id).toBe("case_mini");
    expect(byName("Cougar DarkBlader-G ATX Full Tower Black / Silver")?.modelo_3d_id).toBe("case_full");
    expect(byName("Cooler Master Elite 360 ATX Mini Tower Black")?.modelo_3d_id).toBe("pc_case_mid");
    // O gabinete da Vitrine002.
    expect(byName("Lian Li O11 Air Mini ATX Mid Tower Black")).toMatchObject({
      specs: { tipo: "torre_media_malha", frente: "malha" },
      modelo_3d_id: "case_mid_mesh",
      params_3d: { partes: { part_glass_panel: true, part_front_wood: false } },
    });
  });

  it("varredura conta todo gabinete, lista os sem pista e os que trocaram de modelo", () => {
    const counted = survey.classes.reduce((sum, row) => sum + row.gabinetes, 0);
    expect(counted).toBe(cases.length);
    expect(formatCaseSurvey(survey)).toMatch(/^panoramico: \d+, compacto: \d+, /);
    expect(Object.values(survey.ventoinhas).reduce((sum, total) => sum + total, 0)).toBe(cases.length);
    for (const product of survey.semPista) {
      expect(product.id, product.nome).toBeTruthy();
      expect(byName(product.nome)?.modelo_3d_id).toBe("pc_case_mid");
    }
    expect(survey.semPista.length + survey.mudaramDeModelo.length).toBe(cases.length);
    expect(survey.mudaramDeModelo.every(({ modelo }) => modelo !== "pc_case_mid")).toBe(true);
  });
});
