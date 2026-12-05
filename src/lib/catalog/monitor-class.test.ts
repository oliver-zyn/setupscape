import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MONITOR_MODEL_IDS, MONITOR_MODELS } from "../models/monitor-models";
import { IMPORTED_CATEGORY_IDS } from "./categories";
import { CATALOG_DIR, MANUAL_FILE, OVERRIDES_FILE, importedFileName } from "./files";
import { mapRecord } from "./mappers";
import { PLANNED_MODEL_IDS, monitorScale } from "./models3d";
import {
  type AspectClass,
  applyMonitorClassOverride,
  aspectClass,
  aspectClassOfRatio,
  classifyMonitor,
  curLookalikes,
  curvedHints,
  formatMonitorSurvey,
  inferMonitorCurved,
  monitorModelFields,
  monitorModelId,
  monitorProportion,
  parseDeclaredRatio,
  parseResolution,
  radiusLookalikes,
  surveyMonitorClasses,
} from "./monitor-class";
import { OverridesFileSchema, applyOverrides } from "./overrides";
import { CatalogFileSchema, type Product } from "./product";

describe("proporção do monitor", () => {
  it.each([
    [1920, 1080, "16:9"],
    [2560, 1440, "16:9"],
    [3840, 2160, "16:9"],
    [1366, 768, "16:9"],
    [1920, 1200, "16:10"],
    [2560, 1600, "16:10"],
    [1680, 1050, "16:10"],
    [2560, 1080, "21:9"],
    [3440, 1440, "21:9"],
    [3840, 1600, "21:9"],
    [5120, 2160, "21:9"],
    [3840, 1080, "32:9"],
    [5120, 1440, "32:9"],
    [1280, 1024, "outra"],
    [1024, 768, "outra"],
    [4096, 2160, "outra"],
    [1080, 1920, "16:9"],
  ] as const)("%ix%i é %s", (width, height, expected) => {
    expect(aspectClass(width, height)).toBe(expected);
  });

  it("lê a proporção declarada pelas mesmas faixas", () => {
    const declared = (text: string) => {
      const ratio = parseDeclaredRatio(text);
      return ratio === undefined ? undefined : aspectClassOfRatio(ratio);
    };
    expect(declared("16:9")).toBe("16:9");
    expect(declared("16:10")).toBe("16:10");
    expect(declared("64:27")).toBe("21:9");
    expect(declared("12:5")).toBe("21:9");
    expect(declared("32:9")).toBe("32:9");
    expect(declared("5:4")).toBe("outra");
    expect(declared("wide")).toBeUndefined();
    expect(declared("0:9")).toBeUndefined();
  });
});

describe("monitor curvo pelo nome", () => {
  it.each([
    ['Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor', ["nome"]],
    ["KTC H24S17 24-inch FHD 180Hz Monitor Curved, FreeSync", ["nome"]],
    ["SANSUI 1500R 24-inch FHD 240Hz Monitor Curved, FreeSync", ["nome", "raio"]],
    ['Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor', ["nome", "codigo_cur"]],
    ['Acer CB382CUR bmiiphuzx 37.5" 3840x1600 60Hz IPS Monitor', ["codigo_cur"]],
    ["Monitor gamer curvo 27", ["nome"]],
    ['Dell U2412M 24" 1920x1200 60Hz IPS Monitor', []],
  ] as const)("%s", (name, expected) => {
    expect(curvedHints(name)).toEqual(expected);
  });

  it("raio na série conta à parte", () => {
    expect(curvedHints("KOORUI 24-inch FHD 100Hz VA Monitor", "1500R")).toEqual(["serie_raio"]);
    expect(curvedHints("KOORUI 24-inch FHD 100Hz VA Monitor", "HX1AA")).toEqual([]);
  });

  it("não lê como raio o R colado ao código", () => {
    const sceptre = 'Sceptre U275W-4000R 27" 4K 60Hz IPS Monitor';
    expect(curvedHints(sceptre)).toEqual([]);
    expect(radiusLookalikes(sceptre)).toEqual(["U275W-4000R"]);
    expect(radiusLookalikes('BenQ MOBIUZ EX3415R 34" 3440x1440 144Hz IPS Curved Monitor')).toEqual(["EX3415R"]);
    // 271 não é raio: fica de fora das duas listas.
    expect(radiusLookalikes('MSI Optix MAG271R 27" 1080p 165Hz VA Monitor')).toEqual([]);
    expect(curvedHints("Monitor 240R")).toEqual([]);
  });

  it('"cur" dentro de outra palavra não é pista', () => {
    expect(curvedHints("Secure Mount Monitor Arm")).toEqual([]);
    expect(curLookalikes("Secure Mount Monitor Arm")).toEqual(["Secure"]);
    expect(curLookalikes("Acer CB382CUR Curved")).toEqual([]);
  });
});


/** Classe completa de um monitor da base, como o importador a grava. */
function classOf(name: string, resolucao: string, tamanho_pol: number, declared?: string) {
  const resolution = parseResolution(resolucao);
  if (!resolution) throw new Error(`resolução inválida: ${resolucao}`);
  const specs = { tamanho_pol, resolucao, ...classifyMonitor({ name, resolution, declaredProportion: declared }) };
  return { specs, ...monitorModelFields(specs) };
}

describe("proporção gravada em specs.proporcao", () => {
  it("é a classe pela resolução; fora das faixas, a declarada pela base", () => {
    expect(monitorProportion({ width: 3440, height: 1440 }, "12:5")).toBe("21:9");
    expect(monitorProportion({ width: 2560, height: 1440 }, "21:9")).toBe("16:9");
    expect(monitorProportion({ width: 1920, height: 1200 }, undefined)).toBe("16:10");
    expect(monitorProportion({ width: 1980, height: 1080 }, "11:6")).toBe("11:6");
    expect(monitorProportion({ width: 1280, height: 1024 }, undefined)).toBeUndefined();
  });

  it("lê a resolução do catálogo", () => {
    expect(parseResolution("3440x1440")).toEqual({ width: 3440, height: 1440 });
    expect(parseResolution(" 1920 X 1080 ")).toEqual({ width: 1920, height: 1080 });
    for (const text of ["4K", "0x1080", "1920x"]) expect(parseResolution(text)).toBeUndefined();
  });
});

describe("curvo pelo nome e pela linha de produto", () => {
  it.each<[string, AspectClass, boolean, string]>([
    ['Acer AOpen 24HC1QR 23.6" 1080p 144Hz VA Curved Monitor', "16:9", true, "nome"],
    ["SANSUI 1500R 24-inch FHD 240Hz Monitor", "16:9", true, "nome"],
    ['Acer CB382CUR bmiiphuzx 37.5" 3840x1600 60Hz IPS Monitor', "21:9", true, "nome"],
    ["Monitor gamer curvo 34", "21:9", true, "nome"],
    ["Exemplo X34 Flat 34 Monitor", "21:9", false, "nome"],
    // O "R" colado ao código não é raio: BenQ EX3415R e Sceptre U275W-4000R.
    ['BenQ MOBIUZ EX3415R 34" 3440x1440 144Hz IPS Monitor', "21:9", false, "padrao"],
    ['Sceptre U275W-4000R 27" 4K 60Hz IPS Monitor', "16:9", false, "padrao"],
    ["Samsung Odyssey G9 G93SC 49\" 5120x1440 240Hz QD-OLED Monitor", "32:9", true, "linha"],
    ["Samsung Odyssey G9 49-inch G95C DQHD 240Hz Gaming Monitor", "32:9", true, "linha"],
    ['Samsung C49J890DKE 48.9" 3840x1080 144Hz VA Monitor', "32:9", true, "linha"],
    ['Dell Alienware AW3821DW 37.5" 3840x1600 144Hz IPS Monitor', "21:9", true, "linha"],
    ['LG UltraGear 38GN950-B 38" 3840x1600 160Hz IPS Monitor', "21:9", true, "linha"],
    ["LG 34UC80-B UltraWide", "21:9", true, "linha"],
    ['Gigabyte M34WQ 34" 1440p 144Hz IPS Monitor', "21:9", false, "linha"],
    ['MSI MAG401QR 40" 1440p 155Hz IPS Monitor', "21:9", false, "linha"],
    ['HP X34 34" 3440x1440 165Hz IPS Monitor', "21:9", false, "padrao"],
    ['LG 27GN950-B UltraGear Gaming Monitor 27" 144Hz 4K', "16:9", false, "padrao"],
  ])("%s (%s): curvo %s pelo %s", (name, classe, curvo, fonte) => {
    expect(inferMonitorCurved(name, classe)).toEqual({ curvo, fonte });
  });

  it("a tabela de linhas só vale para ultrawide: o LG 27GS95QE (16:9) é plano", () => {
    expect(inferMonitorCurved('LG 27GS95QE-B 27" 1440p 240Hz OLED Monitor', "16:9")).toEqual({
      curvo: false,
      fonte: "padrao",
    });
    expect(inferMonitorCurved('LG UltraGear 34GS95QE-B 34" 1440p 240Hz OLED Monitor', "21:9").curvo).toBe(true);
  });
});

describe("modelo 3D pela classe", () => {
  it.each<[AspectClass, boolean, string]>([
    ["16:9", false, "monitor_27_flat"],
    ["16:9", true, "monitor_27_curved"],
    ["16:10", false, "monitor_27_flat"],
    ["16:10", true, "monitor_27_curved"],
    ["outra", false, "monitor_27_flat"],
    ["21:9", false, "monitor_ultrawide_flat"],
    ["21:9", true, "monitor_ultrawide_curved"],
    // Não há modelo 32:9 plano.
    ["32:9", false, "monitor_superwide_curved"],
    ["32:9", true, "monitor_superwide_curved"],
  ])("%s, curvo %s: %s", (classe, curvo, modelo) => {
    expect(monitorModelId(classe, curvo)).toBe(modelo);
  });

  it("todo modelo da família está entre os planejados", () => {
    for (const id of MONITOR_MODEL_IDS) expect(PLANNED_MODEL_IDS).toContain(id);
  });

  it("Acer AOPEN 34HC5CUR 34\" 3440x1440: 21:9 curvo, no tamanho nominal do ultrawide (sem escala)", () => {
    expect(classOf('Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor', "3440x1440", 34, "21:9")).toEqual({
      specs: { tamanho_pol: 34, resolucao: "3440x1440", proporcao: "21:9", curvo: true },
      modelo_3d_id: "monitor_ultrawide_curved",
      escala: undefined,
    });
  });

  it("Acer AOpen 24HC1QR \"Curved\" 16:9: o 27\" curvo, com a escala de antes", () => {
    expect(classOf('Acer AOpen 24HC1QR 23.6" 1080p 144Hz VA Curved Monitor', "1920x1080", 23.6, "16:9")).toMatchObject({
      specs: { proporcao: "16:9", curvo: true },
      modelo_3d_id: "monitor_27_curved",
      escala: { x: 0.87, y: 0.87 },
    });
  });

  it("49\" 5120x1440 e 3840x1080: o superwide, sem escala; o 48,8\" fica igual", () => {
    for (const resolucao of ["5120x1440", "3840x1080"]) {
      expect(classOf("Samsung Odyssey G9 49 Monitor", resolucao, 49)).toMatchObject({
        specs: { proporcao: "32:9", curvo: true },
        modelo_3d_id: "monitor_superwide_curved",
        escala: undefined,
      });
    }
    expect(classOf("Samsung Odyssey G9 C49G97T Curved", "5120x1440", 48.8).escala).toBeUndefined();
  });

  it("Gigabyte M34WQ: ultrawide plano; 37,5\" 3840x1600 cresce sobre o 34\"", () => {
    expect(classOf('Gigabyte M34WQ 34" 1440p 144Hz IPS Monitor', "3440x1440", 34)).toMatchObject({
      specs: { curvo: false },
      modelo_3d_id: "monitor_ultrawide_flat",
      escala: undefined,
    });
    expect(classOf("LG 38GN95B-B 37.5 Monitor", "3840x1600", 37.5)).toMatchObject({
      modelo_3d_id: "monitor_ultrawide_curved",
      escala: { x: 1.1, y: 1.1 },
    });
    expect(classOf("Monitor 34 WFHD", "2560x1080", 34).escala).toEqual({ y: 1.01 });
  });

  it("16:9 plano sai igual a antes da família: monitor_27_flat com a escala sobre 27\"", () => {
    for (const [tamanho, width, height] of [[24, 1920, 1080], [27, 2560, 1440], [31.5, 3840, 2160]] as const) {
      const before = monitorScale(tamanho, { width, height });
      const fields = classOf(`LG ${tamanho} UltraGear IPS Monitor`, `${width}x${height}`, tamanho);
      expect(fields.modelo_3d_id).toBe("monitor_27_flat");
      expect(fields.escala ?? { x: 1, y: 1 }).toEqual(before);
    }
  });

  it("16:10 sintético (1920x1200) fica na faixa certa e no 27\" plano, mais alto que o 16:9", () => {
    expect(classOf("Monitor 24 WUXGA", "1920x1200", 24)).toEqual({
      specs: { tamanho_pol: 24, resolucao: "1920x1200", proporcao: "16:10", curvo: false },
      modelo_3d_id: "monitor_27_flat",
      escala: { x: 0.86, y: 0.96 },
    });
  });

  it("a escala vale sobre a tela nominal de cada modelo", () => {
    for (const id of MONITOR_MODEL_IDS) {
      const { diagonalIn, aspect } = MONITOR_MODELS[id];
      expect(monitorScale(diagonalIn, aspect, id), id).toEqual({ x: 1, y: 1 });
    }
    expect(monitorScale(49, { width: 32, height: 9 })).toEqual({ x: 2, y: 1 });
  });
});

const ID = "22222222-2222-4222-8222-222222222222";

function monitor(specs: Product["specs"], modelo = "monitor_ultrawide_flat", escala?: { x: number; y: number }): Product {
  return {
    id: ID,
    categoria: "monitor",
    nome: "Monitor",
    marca: "Marca",
    specs: { tamanho_pol: 34, resolucao: "3440x1440", proporcao: "21:9", curvo: false, ...specs },
    modelo_3d_id: modelo,
    params_3d: escala ? { cor: "#1e1f24", escala } : { cor: "#1e1f24" },
    fonte: "buildcores-open-db",
  };
}

describe("correção de classe em overrides.json", () => {
  const fix = (product: Product, override: Parameters<typeof applyOverrides>[1][string]) =>
    applyOverrides([product], { [ID]: override }).products[0];

  it("specs.curvo troca o modelo e mantém a cor", () => {
    expect(fix(monitor({}), { specs: { curvo: true } })).toMatchObject({
      specs: { curvo: true },
      modelo_3d_id: "monitor_ultrawide_curved",
      params_3d: { cor: "#1e1f24" },
    });
    expect(fix(monitor({ curvo: true }, "monitor_ultrawide_curved"), { specs: { curvo: false } })?.modelo_3d_id).toBe(
      "monitor_ultrawide_flat",
    );
  });

  it("specs.proporcao e a resolução corrigidas trocam o modelo e a escala (o MSI MAG 272QP X24)", () => {
    const wrong = monitor({ tamanho_pol: 26.5, resolucao: "2560x1080" }, "monitor_ultrawide_flat", { x: 0.78, y: 0.8 });
    expect(fix(wrong, { specs: { proporcao: "16:9", resolucao: "2560x1440" } })).toMatchObject({
      specs: { proporcao: "16:9", resolucao: "2560x1440" },
      modelo_3d_id: "monitor_27_flat",
      params_3d: { cor: "#1e1f24", escala: { x: 0.98, y: 0.98 } },
    });
  });

  it("proporção corrigida sem a resolução: a escala segue a proporção corrigida", () => {
    const fixed = fix(monitor({ tamanho_pol: 27, resolucao: "2560x1080" }), { specs: { proporcao: "16:9" } });
    expect(fixed?.modelo_3d_id).toBe("monitor_27_flat");
    expect(fixed?.params_3d.escala).toBeUndefined();
  });

  it("modelo_3d_id e params_3d trazidos pela correção valem mais", () => {
    const fixed = fix(monitor({}), {
      specs: { curvo: true },
      modelo_3d_id: "monitor_27_flat",
      params_3d: { escala: { x: 1.33 } },
    });
    expect(fixed).toMatchObject({ modelo_3d_id: "monitor_27_flat", params_3d: { escala: { x: 1.33 } } });
  });

  it.each<[string, Record<string, string | number | boolean | null>, RegExp]>([
    ["curvo em texto", { curvo: "sim" }, /curvo de monitor inválido "sim": use true ou false/],
    ["curvo null", { curvo: null }, /curvo de monitor inválido "null"/],
    ["proporção sem números", { proporcao: "wide" }, /proporcao de monitor inválido "wide"/],
    ["resolução sem x", { resolucao: "4K" }, /resolucao de monitor inválido "4K"/],
    ["tamanho zero", { tamanho_pol: 0 }, /tamanho_pol de monitor inválido "0"/],
  ])("%s é erro com o id da peça", (_, specs, message) => {
    const run = () => applyOverrides([monitor({})], { [ID]: { specs } });
    expect(run).toThrow(`override de ${ID}: `);
    expect(run).toThrow(message);
  });

  it("correção sem spec de classe não mexe no modelo; fora dos monitores, curvo é uma spec comum", () => {
    const original = monitor({}, "monitor_ultrawide_flat", { x: 1.1, y: 1.1 });
    expect(fix(original, { nome: "Monitor corrigido", specs: { painel: "IPS" } })).toMatchObject({
      nome: "Monitor corrigido",
      modelo_3d_id: "monitor_ultrawide_flat",
      params_3d: { escala: { x: 1.1, y: 1.1 } },
    });
    const mouse = { ...monitor({}), categoria: "mouse" as const, modelo_3d_id: "mouse_basic" };
    expect(applyMonitorClassOverride(mouse, { specs: { curvo: true } })).toBe(mouse);
  });

  it("a mesma correção aplicada de novo dá o mesmo resultado (seed repetido)", () => {
    const override = { [ID]: { specs: { curvo: true } } };
    const [once] = applyOverrides([monitor({})], override).products;
    const [twice] = applyOverrides(once ? [once] : [], override).products;
    expect(twice).toEqual(once);
  });
});

describe("importação dos monitores", () => {
  function importMonitor(name: string, horizontalRes: number, verticalRes: number, screen_size: number) {
    const result = mapRecord("monitor", {
      opendb_id: ID,
      metadata: { name, manufacturer: "Marca" },
      screen_size,
      refresh_rate: 165,
      resolution: { horizontalRes, verticalRes },
      aspect_ratio: "16:9",
      panel_type: "VA",
    });
    if (result.kind !== "ok") throw new Error(result.reason);
    return result.product;
  }

  it("grava proporção pela resolução e curvo, com o modelo e a escala da classe", () => {
    expect(importMonitor('Acer AOPEN 34HC5CUR Pbmiiphx 34" Curved Monitor', 3440, 1440, 34)).toMatchObject({
      specs: { proporcao: "21:9", curvo: true, painel: "VA" },
      modelo_3d_id: "monitor_ultrawide_curved",
      params_3d: {},
    });
    expect(importMonitor("Samsung Odyssey G9 G93SC 49 Monitor", 5120, 1440, 49)).toMatchObject({
      specs: { proporcao: "32:9", curvo: true },
      modelo_3d_id: "monitor_superwide_curved",
    });
  });
});

function readCatalog(name: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), CATALOG_DIR, name), "utf8"));
}

const CATALOG_FILES = [...IMPORTED_CATEGORY_IDS.map((category) => importedFileName(category)), MANUAL_FILE];

describe("varredura dos monitores do catálogo", () => {
  const catalog = CATALOG_FILES.flatMap((name) => CatalogFileSchema.parse(readCatalog(name)).produtos);
  const monitors = catalog.filter((product) => product.categoria === "monitor");
  const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));
  const curvoCorrigido = new Set(
    Object.entries(overrides)
      .filter(([, override]) => override.specs && Object.hasOwn(override.specs, "curvo"))
      .map(([id]) => id),
  );
  const survey = surveyMonitorClasses(catalog, curvoCorrigido);
  const byName = (nome: string) => monitors.find((product) => product.nome === nome);

  it("todo monitor importado tem proporção e curvo, e o modelo e a escala da classe", () => {
    const imported = monitors.filter((product) => product.fonte === "buildcores-open-db");
    expect(imported.length).toBeGreaterThan(1000);
    const stale = imported.filter((product) => {
      const fields = monitorModelFields(product.specs);
      return (
        typeof product.specs.curvo !== "boolean" ||
        product.modelo_3d_id !== fields.modelo_3d_id ||
        JSON.stringify(product.params_3d.escala) !== JSON.stringify(fields.escala)
      );
    });
    expect(stale.map((product) => product.nome)).toEqual([]);
  });

  it("monitor.json está em dia com as regras de curvo e com overrides.json", () => {
    const stale = monitors.filter((product) => {
      const fixed = overrides[product.id]?.specs;
      const ratio = parseDeclaredRatio(String(product.specs.proporcao));
      const classe = ratio === undefined ? "outra" : aspectClassOfRatio(ratio);
      const expected = fixed && Object.hasOwn(fixed, "curvo") ? fixed.curvo : inferMonitorCurved(product.nome, classe).curvo;
      return product.specs.curvo !== expected;
    });
    expect(stale.map((product) => product.nome)).toEqual([]);
  });

  it("os casos reais: 34\" 3440x1440 e 49\" 32:9 com o modelo ultrawide certo", () => {
    expect(byName('Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor')?.modelo_3d_id).toBe(
      "monitor_ultrawide_curved",
    );
    expect(byName('Gigabyte M34WQ 34" 1440p 144Hz IPS Monitor')?.modelo_3d_id).toBe("monitor_ultrawide_flat");
    expect(byName('Samsung Odyssey G9 G93SC 49" 5120x1440 240Hz QD-OLED Monitor')?.modelo_3d_id).toBe(
      "monitor_superwide_curved",
    );
    expect(byName('Acer AOpen 24HC1QR 23.6" 1080p 144Hz VA Curved Monitor')?.modelo_3d_id).toBe("monitor_27_curved");
    expect(byName('LG 27GN950-B UltraGear Gaming Monitor 27" 144Hz 4K')).toMatchObject({
      modelo_3d_id: "monitor_27_flat",
      params_3d: {},
    });
    // Resolução errada na base (2560x1080): corrigida em overrides.json para 16:9.
    expect(byName("MSI MAG 272QP QD-OLED X24")).toMatchObject({
      specs: { proporcao: "16:9", resolucao: "2560x1440" },
      modelo_3d_id: "monitor_27_flat",
    });
  });

  it("varredura conta todo monitor e lista os ultrawides decididos só pelo padrão", () => {
    const counted = survey.classes.reduce((sum, row) => sum + row.monitores, 0);
    expect(counted).toBe(monitors.length);
    expect(formatMonitorSurvey(survey)).toMatch(/^16:9 plano: \d+, /);
    for (const { nome } of survey.ultrawidesPeloPadrao) {
      expect(curvedHints(nome), nome).toEqual([]);
    }
    expect(survey.ultrawidesPeloPadrao.map(({ nome }) => nome)).toContain('HP X34 34" 3440x1440 165Hz IPS Monitor');
    expect(survey.mudaramDeModelo.length).toBeGreaterThan(400);
  });

  it("monitor sem resolução legível nem proporção usa o 27\" plano", () => {
    expect(monitorModelFields({ tamanho_pol: 27 })).toEqual({ modelo_3d_id: "monitor_27_flat", escala: undefined });
  });

  it("proporcao é a classe pela resolução; fora das faixas, a declarada", () => {
    const wrong = monitors.filter((product) => {
      const resolution = parseResolution(String(product.specs.resolucao));
      const classe = resolution ? aspectClass(resolution.width, resolution.height) : "outra";
      return classe !== "outra" && product.specs.proporcao !== classe;
    });
    expect(wrong.map((product) => product.nome)).toEqual([]);
  });
});
