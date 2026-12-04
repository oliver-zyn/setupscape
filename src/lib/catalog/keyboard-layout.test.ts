import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  KEYBOARD_FORMATS,
  KEYBOARD_LAYOUTS,
  type KeyboardFormat,
  layoutOf,
} from "../models/keyboard-layouts";
import { CATALOG_DIR, OVERRIDES_FILE, importedFileName } from "./files";
import {
  applyKeyboardLayoutOverride,
  formatSurvey,
  inferKeyboardFormat,
  keyboardFormatFields,
  keyboardLayoutOf,
  surveyKeyboardLayouts,
} from "./keyboard-layout";
import { OverridesFileSchema, applyOverrides } from "./overrides";
import { CatalogFileSchema, type Product } from "./product";

const byName = (name: string) => inferKeyboardFormat(null, null, name);

describe("inferKeyboardFormat: campo da base", () => {
  it.each([
    ["Full Size", "full"],
    [" full size ", "full"],
    ["96%", "96"],
    ["TKL (80%)", "tkl"],
    ["75%", "75"],
    ["65%", "65"],
    ["60%", "60"],
  ])("size %s vira %s e vence o nome", (size, format) => {
    expect(inferKeyboardFormat(size, null, "Teclado TKL 60% Mini")).toBe(format);
  });

  it("size 'Other' usa o size_other antes do nome", () => {
    expect(inferKeyboardFormat("Other", "Compact (75%)", "Teclado TKL")).toBe("75");
    expect(inferKeyboardFormat("Other", "None", "Razer Huntsman Tenkeyless")).toBe("tkl");
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"])(
    "campo size %s (chave de Object.prototype) não vira formato",
    (size) => {
      expect(inferKeyboardFormat(size, null, "Teclado")).toBeNull();
      expect(inferKeyboardFormat(size.toUpperCase(), null, "Teclado TKL")).toBe("tkl");
    },
  );
});

describe("inferKeyboardFormat: nome do produto", () => {
  it.each<[string, KeyboardFormat]>([
    // 60%
    ["Wooting 60HE+", "60"],
    ["Ducky One 3 Mini 60% Keyboard", "60"],
    ["Logitech PRO X 60 RGB Wired/Wireless Mini Gaming Keyboard", "60"],
    ["Royal Kludge RK61 White Red Switch", "60"],
    ["Teclado Gamer 61 Keys", "60"],
    ["Corsair K65 RGB MINI Ethereal Blue Wired Gaming Keyboard", "60"],
    ["Razer Huntsman Mini RGB Wired Gaming Keyboard", "60"],
    // 65%
    ["Keychron V2 65 % Keyboard", "65"],
    ["Teclado 65% Hot-Swap", "65"],
    ["MelGeek MADE68 Ultra V2 Classic White", "65"],
    ["Teclado 68-Key RGB", "65"],
    // 75%
    ["Corsair K65 Plus 75% Wireless", "75"],
    ["Teclado Compact 75% RGB", "75"],
    ["ROG Falchion Ace 75 HE Black", "75"],
    ["Womier SK75 RGB Wired/Wireless/Bluetooth Mini Linear Mechanical Keyboard", "75"],
    ["Keycool 84 Mini Wired Cherry MX Blue Mechanical Keyboard", "75"],
    ["NZXT Function MiniTKL RGB Wired Gaming Keyboard", "75"],
    // TKL
    ["HyperX Alloy Origins Core tenkeyless", "tkl"],
    ["Razer Huntsman V3 Pro TKL White", "tkl"],
    ["Teclado Ten-Keyless", "tkl"],
    ["Qualquer 80% Keyboard", "tkl"],
    ["Keycool White Version Mini 87-Key Mechanical Wired Keyboard", "tkl"],
    ["Teclado 87 keys", "tkl"],
    ["Ducky DK9087S2 Slim Mechanical Gaming Keyboard", "tkl"],
    ["iKBC CD87 V2 Wired Standard Mechanical Keyboard", "tkl"],
    ["Topre Realforce 87U Wired Slim Keyboard", "tkl"],
    ["Velocifire TKL02 Wired Standard Outemu Brown Mechanical Keyboard", "tkl"],
    // 96% (modelo completo)
    ["Keychron K4 96% Wireless", "96"],
    ["Akko 3098 98% Keyboard", "96"],
    ["Leopold FC980M 1800 Layout", "96"],
    ["NuPhy Air96 V2 RGB Bluetooth/Wireless/Wired Mini Keyboard", "96"],
    // completo
    ["AULA S99 Tri-Mode Programmable Full Size Membrane Gaming Keyboard", "full"],
    ["Best Buy essentials Full-size Wireless Keyboard", "full"],
    ["Turtle Beach IMPACT 100 Wired Gaming Keyboard", "full"],
    ["Tecware Phantom 104 RGB Wired Gaming Keyboard", "full"],
  ])("%s vira %s", (name, format) => {
    expect(byName(name)).toBe(format);
  });

  it.each([
    "Logitech G915 Wireless",
    // Switch com número colado não é formato.
    "Wooting Two HE Lekker Linear60 RGB Wired Gaming Keyboard",
    "Wooting Two Lekker linear65 Edition RGB Wired Gaming Keyboard",
    // Números de modelo, ano e frequência não são formato.
    "A4Tech Bloody Gaming B975 RGB Wired Gaming Keyboard",
    "Trust GXT 860 Thura RGB Wired Gaming Keyboard",
    "SteelSeries Apex Pro (2023) RGB Wired Gaming Keyboard",
    "AULA Tri-Mode 2.4G Gaming Keyboard",
    "Corsair K60 Pro RGB Wired Gaming Keyboard",
    "FNATIC miniSTREAK RGB Wired Gaming Keyboard",
  ])("sem pista: %s fica sem formato", (name) => {
    expect(byName(name)).toBeNull();
  });

  it("a porcentagem vence o 'mini' e o número de teclas", () => {
    expect(byName("Teclado Mini 75%")).toBe("75");
    expect(byName("Teclado 87 Keys 60%")).toBe("60");
  });

  it("'1800' colado em letras no código é o 96%, mesmo com 'Mini' no nome", () => {
    expect(byName("Cherry G81-1800LPMUS-0 Wired Mini Cherry MY Mechanical Keyboard")).toBe("96");
    expect(byName("Cherry G81-1800LPMUS-2 Mechanical Mini Wired Keyboard")).toBe("96");
    // Outros números do código não são formato: o "Mini" decide.
    expect(byName("Cherry G80-11900LUMEU-0 Wired Mini Cherry MX Black Mechanical Keyboard")).toBe("60");
  });

  it("Corsair K68 é nome de modelo, não 68 teclas", () => {
    expect(byName("Corsair K68 RGB Wired Gaming Keyboard")).toBeNull();
    expect(byName("Corsair K68 Wired Gaming Keyboard")).toBeNull();
    expect(inferKeyboardFormat("Full Size", null, "Corsair K68 RGB Wired Gaming Keyboard")).toBe("full");
    // Fora da Corsair, o 68 colado continua sendo de teclas.
    expect(byName("Royal Kludge RK68 Wireless")).toBe("65");
  });

  it("Velocifire: TKL seguido do número de teclas segue o número; TKL01 e TKL02 são TKL", () => {
    expect(byName("Velocifire TKL68 Wired Mechanical Keyboard")).toBe("65");
    expect(byName("Velocifire TKL01 Mechanical Gaming Keyboard")).toBe("tkl");
    expect(byName("Velocifire TKL02 Wired Standard Outemu Brown Mechanical Keyboard")).toBe("tkl");
  });
});

describe("inferKeyboardFormat: linha de produto", () => {
  it.each<[string, KeyboardFormat]>([
    // Keychron, pelo código do modelo; Pro, Max, HE, V2, Plastic etc. não mudam nada.
    ["Keychron K2 Hot-swappable RGB Wireless Gaming Keyboard", "75"],
    ["Keychron K2 V2 Aluminum RGB Wireless Mechanical Gaming Keyboard", "75"],
    ["Keychron K2 Plastic Wireless Standard Gateron G Pro Red Mechanical Keyboard", "75"],
    ["Keychron K3 Max RGB Bluetooth/Wired Standard Gateron Low-Profile Brown Mechanical Keyboard", "75"],
    ["Keychron K6 Wired/Bluetooth Standard Mechanical Hot-swappable Keyboard", "65"],
    ["Keychron K7 Slim Bluetooth/Wired Optical-Mechanical Hot-Swappable Gaming Keyboard", "65"],
    ["Keychron K8 Aluminum Frame Bluetooth/Wired Standard Mechanical Keyboard", "tkl"],
    ["Keychron K12 Hot-swappable Wireless Mechanical Keyboard", "60"],
    ["Keychron Q1 Pro RGB Bluetooth/Wireless/Wired Standard Mechanical Keyboard", "75"],
    ["Keychron Q1 HE QMK ABS RGB Wireless/Bluetooth/Wired Standard Mechanical Keyboard", "75"],
    ["Keychron V1 QMK Wired Custom Mechanical Keyboard", "75"],
    ["Keychron Q2 Pro RGB Wired Mechanical Keyboard", "65"],
    ["Keychron V2 QMK Wired Custom Mechanical Keyboard", "65"],
    ["Keychron Q3 Pro Special Edition RGB Wired/Bluetooth Standard Mechanical Keyboard", "tkl"],
    ["Keychron Q3 Max QMK/VIA RGB Wireless/Bluetooth/Wired Standard Mechanical Keyboard", "tkl"],
    ["Keychron V3 QMK Wired Custom Mechanical Keyboard", "tkl"],
    ["Keychron Q4 Pro RGB Wired Mechanical Keyboard", "60"],
    ["Keychron V4 QMK Wired Custom Mechanical Keyboard", "60"],
    ["Keychron C1 Pro V1 RGB Wired Mechanical Keyboard", "tkl"],
    // O "V2" depois do C1 é revisão: vale o primeiro código depois de "Keychron".
    ["Keychron C1 Pro V2 RGB Wired Standard Mechanical Keyboard", "tkl"],
    ["Keychron C3 Pro Wired Standard Mechanical Keyboard", "tkl"],
    // Ducky One com "SF".
    ["Ducky One 2 SF RGB Wired Gaming Keyboard", "65"],
    ["Ducky PowerColor x Ducky One 2 SF RGB Wired Kailh Box Brown Mechanical Gaming Keyboard", "65"],
    // HyperX Alloy Origins Core.
    ["HP HyperX Alloy Origins Core RGB Wired Gaming Keyboard", "tkl"],
    // Razer Huntsman Tournament Edition.
    ["Razer Huntsman Tournament Edition RGB Wired Razer Red Optical Linear Gaming Keyboard", "tkl"],
    // Corsair K63 e K65 PLUS.
    ["Corsair K63 Wireless Mechanical Gaming Keyboard (Cherry MX Red Blue LED)", "tkl"],
    ["Corsair K63 Special Edition Cherry MX Red Wireless Gaming Keyboard", "tkl"],
    ["Corsair K65 PLUS RGB Wired/Wireless Gaming Keyboard", "75"],
  ])("%s vira %s", (name, format) => {
    expect(byName(name)).toBe(format);
  });

  it.each([
    // Código inteiro: Q10 não é Q1, K10 não é K1 (e K1 não está na tabela).
    "Keychron Q10 Pro RGB Wired Mechanical Keyboard",
    "Keychron K10 Bluetooth Wired Mechanical Keyboard",
    "Keychron K1 V5 Mechanical RGB Bluetooth/Wired Standard Keyboard",
    // Só a palavra logo depois da marca: o "V2" de revisão não é o modelo V2.
    "Keychron K5 QMK V2 Bluetooth/Wired Gaming Keyboard",
    "Keychron Lemokey L3 Wireless Standard Mechanical Keyboard",
    // Fora da tabela.
    "Keychron Q6 Pro RGB Bluetooth/Wireless/Wired Gaming Keyboard",
    "Ducky One 3 Matcha Wired Mechanical Gaming Keyboard Cherry MX Red",
    "HP HyperX Alloy Origins RGB Wired Gaming Keyboard",
    "Razer BlackWidow Tournament Edition Chroma RGB Wired Gaming Keyboard",
  ])("sem pista: %s fica sem formato", (name) => {
    expect(byName(name)).toBeNull();
  });

  it("as regras do nome têm prioridade sobre a linha de produto", () => {
    expect(byName("Keychron K2 TKL Wireless")).toBe("tkl");
    expect(byName("Keychron K8 75% Wireless")).toBe("75");
    expect(byName("Keychron Q1 Mini 60%")).toBe("60");
    expect(byName("Keychron K8 Mini TKL")).toBe("75");
    expect(inferKeyboardFormat("Other", "65%", "Keychron K8 Wireless")).toBe("65");
    expect(inferKeyboardFormat("Full Size", null, "Keychron K2 Wireless")).toBe("full");
  });
});

describe("inferKeyboardFormat: 'mini' sozinho", () => {
  it.each<[string, KeyboardFormat]>([
    // A linha de produto vem antes do "mini".
    ["Keychron Q1 QMK V2 Knob Wired Mini Mechanical Keyboard", "75"],
    ["Keychron Q1 QMK V2 Mechanical Wired Mini", "75"],
    ["Keychron V1 Max Mechanical Wireless Mini Keyboard", "75"],
    ["Corsair K63 Mini", "tkl"],
    // Fora das linhas da tabela, "mini" continua 60%.
    ["Ducky One 2 Mini RGB Wired Standard Mechanical Keyboard", "60"],
    ["Corsair K65 RGB Mini Wired Gaming Keyboard", "60"],
    ["Razer Huntsman V3 Pro Mini RGB Analog Optical Gen-2 Gaming Keyboard", "60"],
    ["Keychron Lemokey X4 QMK RGB Wired Mini Mechanical Keyboard", "60"],
  ])("%s vira %s", (name, format) => {
    expect(byName(name)).toBe(format);
  });

  it("vale também no size_other, depois da linha de produto do nome", () => {
    expect(inferKeyboardFormat("Other", "Mini", "Teclado")).toBe("60");
    expect(inferKeyboardFormat("Other", "Mini", "Keychron Q1 Pro")).toBe("75");
  });
});

describe("layout e modelo", () => {
  it("cada formato tem um layout da lista; 96% usa o modelo completo", () => {
    expect(layoutOf("96")).toBe("full");
    for (const layout of KEYBOARD_LAYOUTS) {
      expect(layoutOf(layout)).toBe(layout);
    }
  });

  it("specs com rótulo e layout; sem formato, rótulo do completo sem layout e keyboard_full", () => {
    expect(keyboardFormatFields("60")).toEqual({
      specs: { formato: "60%", layout: "60" },
      modelo_3d_id: "keyboard_60",
    });
    // O 96% é o keyboard_full estreitado para ~0,39 m.
    expect(keyboardFormatFields("96")).toEqual({
      specs: { formato: "96%", layout: "full" },
      modelo_3d_id: "keyboard_full",
      escala: { x: 0.88 },
    });
    expect(keyboardFormatFields(null)).toEqual({
      specs: { formato: "Completo" },
      modelo_3d_id: "keyboard_full",
    });
  });

  it("só o 96% tem escala", () => {
    for (const format of KEYBOARD_FORMATS) {
      expect(keyboardFormatFields(format).escala, format).toEqual(format === "96" ? { x: 0.88 } : undefined);
    }
    expect(keyboardFormatFields(null).escala).toBeUndefined();
  });

  it("keyboardLayoutOf ignora valores fora da lista", () => {
    expect(keyboardLayoutOf({ layout: "tkl" })).toBe("tkl");
    expect(keyboardLayoutOf({ layout: "96" })).toBeNull();
    expect(keyboardLayoutOf({})).toBeNull();
  });
});

const ID = "11111111-1111-4111-8111-111111111111";

function keyboard(specs: Product["specs"], modelo = "keyboard_full"): Product {
  return {
    id: ID,
    categoria: "keyboard",
    nome: "Teclado",
    marca: "Marca",
    specs,
    modelo_3d_id: modelo,
    params_3d: {},
    fonte: "buildcores-open-db",
  };
}

describe("correção de layout em overrides.json", () => {
  it("specs.layout troca o rótulo e o modelo", () => {
    const [fixed] = applyOverrides([keyboard({ switch: "Linear" })], {
      [ID]: { specs: { layout: "tkl" } },
    }).products;
    expect(fixed).toMatchObject({
      specs: { formato: "TKL", layout: "tkl", switch: "Linear" },
      modelo_3d_id: "keyboard_tkl",
    });
  });

  it("formato e modelo trazidos pela correção valem mais", () => {
    const [fixed] = applyOverrides([keyboard({})], {
      [ID]: { specs: { layout: "full", formato: "96%" }, modelo_3d_id: "keyboard_full" },
    }).products;
    expect(fixed).toMatchObject({ specs: { formato: "96%", layout: "full" }, modelo_3d_id: "keyboard_full" });
  });

  it("layout null deixa sem layout e volta ao modelo completo", () => {
    const [fixed] = applyOverrides([keyboard({ formato: "60%", layout: "60" }, "keyboard_60")], {
      [ID]: { specs: { layout: null } },
    }).products;
    expect(fixed?.specs).toEqual({ formato: "Completo" });
    expect(fixed?.modelo_3d_id).toBe("keyboard_full");
  });

  it("layout fora da lista é erro com o id da peça", () => {
    expect(() => applyOverrides([keyboard({})], { [ID]: { specs: { layout: "96" } } })).toThrow(
      `override de ${ID}: layout inválido "96"`,
    );
  });

  it("fora dos teclados, layout é uma spec comum", () => {
    const mouse = { ...keyboard({}), categoria: "mouse" as const, modelo_3d_id: "mouse_basic" };
    expect(applyKeyboardLayoutOverride(mouse, { specs: { layout: "qualquer" } })).toBe(mouse);
  });

  it.each<[string, string | number | boolean]>([
    ["número em vez de texto", 60],
    ["maiúsculas", "TKL"],
    ["com %", "75%"],
    ["vazio", ""],
    ["booleano", true],
  ])("layout inválido (%s) é erro com o id e a lista do que vale", (_, layout) => {
    const run = () => applyOverrides([keyboard({})], { [ID]: { specs: { layout } } });
    expect(run).toThrow(`override de ${ID}: layout inválido "${String(layout)}"`);
    expect(run).toThrow(/60, 65, 75, tkl, full ou null/);
  });

  it("o erro de layout aponta a peça certa entre várias", () => {
    const other = "22222222-2222-4222-8222-222222222222";
    const products = [keyboard({}), { ...keyboard({}), id: other }];
    expect(() =>
      applyOverrides(products, { [ID]: { specs: { layout: "tkl" } }, [other]: { specs: { layout: "40" } } }),
    ).toThrow(`override de ${other}: layout inválido "40"`);
  });

  it("layout null mantém o formato e o modelo que a correção trouxer", () => {
    const [fixed] = applyOverrides([keyboard({ formato: "60%", layout: "60" }, "keyboard_60")], {
      [ID]: { specs: { layout: null, formato: "Sem padrão" }, modelo_3d_id: "keyboard_65" },
    }).products;
    expect(fixed?.specs).toEqual({ formato: "Sem padrão" });
    expect(fixed?.modelo_3d_id).toBe("keyboard_65");
  });

  it("layout null num teclado que já estava sem layout não muda nada além do rótulo", () => {
    const [fixed] = applyOverrides([keyboard({ formato: "Completo", switch: "Tátil" })], {
      [ID]: { specs: { layout: null } },
    }).products;
    expect(fixed).toMatchObject({ specs: { formato: "Completo", switch: "Tátil" }, modelo_3d_id: "keyboard_full" });
    expect(fixed?.specs).not.toHaveProperty("layout");
  });

  it("modelo_3d_id explícito diferente do layout vale mais que o keyboard_<layout>", () => {
    const [fixed] = applyOverrides([keyboard({ formato: "Completo" })], {
      [ID]: { specs: { layout: "60" }, modelo_3d_id: "keyboard_65" },
    }).products;
    expect(fixed).toMatchObject({ specs: { formato: "60%", layout: "60" }, modelo_3d_id: "keyboard_65" });
  });

  it("modelo_3d_id null explícito deixa o teclado sem modelo, mesmo com layout", () => {
    const [fixed] = applyOverrides([keyboard({}, "keyboard_full")], {
      [ID]: { specs: { layout: "tkl" }, modelo_3d_id: null },
    }).products;
    expect(fixed).toMatchObject({ specs: { formato: "TKL", layout: "tkl" }, modelo_3d_id: null });
  });

  it("correção sem specs.layout não mexe no formato nem no modelo do teclado", () => {
    const original = keyboard({ formato: "75%", layout: "75" }, "keyboard_75");
    const [onlySpecs] = applyOverrides([original], { [ID]: { specs: { switch: "Linear" } } }).products;
    expect(onlySpecs).toMatchObject({
      specs: { formato: "75%", layout: "75", switch: "Linear" },
      modelo_3d_id: "keyboard_75",
    });
    const [onlyModel] = applyOverrides([original], { [ID]: { modelo_3d_id: "keyboard_full" } }).products;
    expect(onlyModel).toMatchObject({ specs: { formato: "75%", layout: "75" }, modelo_3d_id: "keyboard_full" });
  });

  it("layout full com rótulo 96% ganha a escala do 96%, mantendo a cor", () => {
    const original = { ...keyboard({ formato: "60%", layout: "60" }, "keyboard_60"), params_3d: { cor: "#ffffff" } };
    const [fixed] = applyOverrides([original], {
      [ID]: { specs: { layout: "full", formato: "96%" } },
    }).products;
    expect(fixed).toMatchObject({ specs: { formato: "96%", layout: "full" }, modelo_3d_id: "keyboard_full" });
    expect(fixed?.params_3d).toEqual({ cor: "#ffffff", escala: { x: 0.88 } });
  });

  it("trocar o layout de um 96% tira a escala (o modelo novo já tem a largura certa)", () => {
    const ninetySix = {
      ...keyboard({ formato: "96%", layout: "full" }),
      params_3d: { cor: "#ffffff", escala: { x: 0.88 } },
    };
    const [tkl] = applyOverrides([ninetySix], { [ID]: { specs: { layout: "tkl" } } }).products;
    expect(tkl).toMatchObject({ specs: { formato: "TKL", layout: "tkl" }, modelo_3d_id: "keyboard_tkl" });
    expect(tkl?.params_3d).toEqual({ cor: "#ffffff" });
    const [full] = applyOverrides([ninetySix], { [ID]: { specs: { layout: "full" } } }).products;
    expect(full?.specs.formato).toBe("Completo");
    expect(full?.params_3d).toEqual({ cor: "#ffffff" });
  });

  it("params_3d trazido pela correção vale mais que a escala do formato", () => {
    const [fixed] = applyOverrides([keyboard({})], {
      [ID]: { specs: { layout: "full", formato: "96%" }, params_3d: { escala: { x: 0.9 } } },
    }).products;
    expect(fixed?.params_3d).toEqual({ escala: { x: 0.9 } });
  });

  it("o mesmo layout aplicado de novo dá o mesmo resultado (seed repetido)", () => {
    const override = { [ID]: { specs: { layout: "65" } } };
    const [once] = applyOverrides([keyboard({})], override).products;
    const [twice] = applyOverrides(once ? [once] : [], override).products;
    expect(twice).toEqual(once);
  });

  it("o arquivo overrides.json é válido e todo layout dele está na lista", () => {
    const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));
    for (const [id, override] of Object.entries(overrides)) {
      if (!override.specs || !Object.hasOwn(override.specs, "layout")) continue;
      const layout = override.specs.layout;
      expect(layout === null || (KEYBOARD_LAYOUTS as readonly unknown[]).includes(layout), id).toBe(true);
    }
  });
});

function readCatalog(name: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), CATALOG_DIR, name), "utf8"));
}

describe("varredura dos teclados do catálogo", () => {
  const products = CatalogFileSchema.parse(readCatalog(importedFileName("keyboard"))).produtos;
  const survey = surveyKeyboardLayouts(products);

  it("conta todos os teclados, por layout ou sem layout", () => {
    const counted = Object.values(survey.porLayout).reduce((sum, n) => sum + n, 0);
    expect(counted + survey.semLayout.length).toBe(products.length);
    for (const layout of KEYBOARD_LAYOUTS) {
      expect(survey.porLayout[layout], layout).toBeGreaterThan(0);
    }
    expect(formatSurvey(survey)).toMatch(/^60: \d+, 65: \d+, 75: \d+, tkl: \d+, full: \d+, sem layout: \d+$/);
  });

  it("o modelo segue o layout, e quem ficou sem layout usa o keyboard_full", () => {
    const wrong = products.filter((product) => {
      const layout = keyboardLayoutOf(product.specs) ?? "full";
      return product.modelo_3d_id !== `keyboard_${layout}`;
    });
    expect(wrong.map((product) => product.nome)).toEqual([]);
  });

  it("só o 96% tem escala, e todo 96% é o keyboard_full com x 0,88", () => {
    const scaledNot96 = products.filter((p) => p.params_3d.escala && p.specs.formato !== "96%");
    expect(scaledNot96.map((p) => p.nome)).toEqual([]);
    const ninetySix = products.filter((p) => p.specs.formato === "96%");
    expect(ninetySix.length).toBeGreaterThan(0);
    for (const product of ninetySix) {
      expect(product.modelo_3d_id, product.nome).toBe("keyboard_full");
      expect(product.params_3d.escala, product.nome).toEqual({ x: 0.88 });
    }
  });

  it("Cherry G81-1800 é 96%, G80-11900 é completo e Corsair K68 é completo", () => {
    const byExactName = (nome: string) => products.find((product) => product.nome === nome);
    for (const nome of [
      "Cherry G81-1800LPMUS-0 Wired Mini Cherry MY Mechanical Keyboard",
      "Cherry G81-1800LPMUS-2 Mechanical Mini Wired Keyboard",
    ]) {
      expect(byExactName(nome), nome).toMatchObject({
        specs: { formato: "96%", layout: "full" },
        modelo_3d_id: "keyboard_full",
        params_3d: { escala: { x: 0.88 } },
      });
    }
    expect(byExactName("Cherry G80-11900LUMEU-0 Wired Mini Cherry MX Black Mechanical Keyboard")).toMatchObject({
      specs: { formato: "Completo", layout: "full" },
      modelo_3d_id: "keyboard_full",
    });
    expect(byExactName("Corsair K68 RGB Wired Gaming Keyboard")).toMatchObject({
      specs: { formato: "Completo", layout: "full" },
      modelo_3d_id: "keyboard_full",
    });
  });

  it("Wooting 60HE+ é 60%", () => {
    const wooting = products.find((product) => product.nome === "Wooting 60HE+");
    expect(wooting).toMatchObject({ modelo_3d_id: "keyboard_60", specs: { layout: "60" } });
  });

  it("as correções de layout de overrides.json apontam para teclados", () => {
    const { overrides } = OverridesFileSchema.parse(readCatalog(OVERRIDES_FILE));
    const ids = new Set(products.map((product) => product.id));
    for (const [id, override] of Object.entries(overrides)) {
      if (override.specs && Object.hasOwn(override.specs, "layout")) expect(ids, id).toContain(id);
    }
  });
});
