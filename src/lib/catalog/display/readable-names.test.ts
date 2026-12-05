import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG_DIR } from "../files";
import { CatalogFileSchema, type Product, type SpecValue } from "../product";
import {
  describeProduct,
  displayName,
  groupProducts,
  officialName,
  productLine,
  type DisplayableProduct,
} from ".";
import {
  isIdentifier,
  isLongCode,
  isShortSuffixCode,
  isSuffixCode,
  isVariantLetter,
  withoutColorSuffix,
  withoutPartNumbers,
} from "./codes";

/** T94: nome de exibição legível, sem código de fabricante, e a linha de características. */

let nextId = 0;

function monitor(nome: string, specs: Record<string, SpecValue>, marca = "Acer"): DisplayableProduct {
  nextId += 1;
  return { id: `m${String(nextId).padStart(3, "0")}`, categoria: "monitor", nome, marca, specs };
}

const VA_27_FHD = { tamanho_pol: 27, resolucao: "1920x1080", painel: "VA", curvo: true };

// Os nomes que o dono citou, como estão na base (data/catalog/monitor.json).
const ED270R_SBIIPX = monitor('Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor', { ...VA_27_FHD, taxa_hz: 165 });
const ED270R_PBIIPX = monitor('Acer ED270R PBIIPX 27" 1080p 165Hz VA Curved Monitor', { ...VA_27_FHD, taxa_hz: 165 });
const ED270R_S3 = monitor('Acer ED270R S3 27" 1080p 180Hz VA Curved Monitor', { ...VA_27_FHD, taxa_hz: 180 });
const ED270U_P = monitor('Acer ED270U P 31.5" 1440p 165Hz VA Curved Monitor', {
  tamanho_pol: 31.5,
  resolucao: "2560x1440",
  taxa_hz: 165,
  painel: "VA",
  curvo: true,
});
const ED270U_PBMIIPX = monitor('Acer ED270U Pbmiipx 27" 1440p 165Hz VA Curved Monitor', {
  tamanho_pol: 27,
  resolucao: "2560x1440",
  taxa_hz: 165,
  painel: "VA",
  curvo: true,
});
const AOPEN_25XV2Q = monitor('Acer AOPEN 25XV2Q Fbmiiprx 24.5" 1080p 390Hz IPS Monitor', {
  tamanho_pol: 24.5,
  resolucao: "1920x1080",
  taxa_hz: 390,
  painel: "IPS",
});
const AOPEN_34HC5CUR = monitor('Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor', {
  tamanho_pol: 34,
  resolucao: "3440x1440",
  taxa_hz: 144,
  painel: "VA",
  curvo: true,
});

describe("monitor: nome principal sem código de fabricante", () => {
  it.each([
    [ED270R_SBIIPX, "Acer ED270R"],
    [ED270R_PBIIPX, "Acer ED270R"],
    [ED270R_S3, "Acer ED270R"],
    [ED270U_P, "Acer ED270U"],
    [AOPEN_25XV2Q, "Acer AOPEN 25XV2Q"],
    [AOPEN_34HC5CUR, "Acer AOPEN 34HC5CUR"],
    [monitor('Acer ED242QR Abidpx 23.6" 1080p 144Hz VA Curved Monitor', {}), "Acer ED242QR"],
    [monitor('Acer VG272U W2 27" 1440p 240Hz IPS Monitor', {}), "Acer VG272U"],
    [monitor('Acer Nitro XV1 XV271U M3bmiiprx 27" 1440p 180Hz IPS Monitor', {}), "Acer Nitro XV1 XV271U"],
    [
      monitor("Samsung 27-inch Odyssey OLED G5 G50SF QHD 180Hz Gaming Monitor LS27FG500SNXZA", {}, "Samsung"),
      "Samsung Odyssey OLED G5 G50SF",
    ],
    [monitor('LG 27GN950-B UltraGear Gaming Monitor 27" 144Hz 4K', {}, "LG"), "LG 27GN950 UltraGear"],
    [monitor('AOC 24G2SAE/BK 23.8" 1080p 165Hz VA Monitor', {}, "AOC"), "AOC 24G2SAE"],
    [monitor('AOC U34G3XM/EU 34" 3440x1440 144Hz VA Monitor', {}, "AOC"), "AOC U34G3XM"],
    [monitor('iiyama G-Master GB3266QSU-B1 31.5" 1440p 144Hz VA Curved Monitor', {}, "iiyama"), "iiyama G-Master GB3266QSU"],
    [monitor('Philips 242E1GAJ/75 23.8" 1080p 144Hz VA Monitor', {}, "Philips"), "Philips 242E1GAJ"],
    [monitor('Lenovo Y27gq-25 27" 1440p 240Hz TN Monitor', {}, "Lenovo"), "Lenovo Y27gq-25"],
    [monitor('Asus ROG Strix XG27AQM 27" 1440p 270Hz IPS Monitor', {}, "ASUS"), "ASUS ROG Strix XG27AQM"],
    [monitor('LG UltraGear OLED 27GS93QE-B 26.5" 1440p 240Hz OLED Monitor', {}, "LG"), "LG UltraGear OLED 27GS93QE"],
    [monitor('Acer Predator X32 X3bmiiphuzx 31.5" 4K 240Hz OLED Monitor', {}), "Acer Predator X32"],
    [monitor("KTC 1500R 27-inch QHD 144Hz Monitor Curved, Adaptive Sync", {}, "KTC"), "KTC Monitor"],
    [monitor("Asus TUF Gaming VG27VQM 27 1080p 240Hz VA Curved Monitor", { tamanho_pol: 27 }, "ASUS"), "ASUS TUF VG27VQM"],
    [monitor("MSI MAG 271QP QD-OLED X28 27", { tamanho_pol: 26.5 }, "MSI"), "MSI MAG 271QP QD-OLED X28"],
    // O 27 solto é do modelo quando o nome também traz o tamanho com as aspas.
    [monitor('HP OMEN X 27 27" 1440p 240Hz TN Monitor', { tamanho_pol: 27 }, "HP"), "HP OMEN X 27"],
    // Sufixos curtos da Acer, só com as letras de recursos, depois do código.
    [monitor('Acer XB270HU bprz 27" 1440p 144Hz IPS Monitor', {}), "Acer XB270HU"],
    [monitor('Acer GN276HL bid 27" 1080p 144Hz TN Monitor', {}), "Acer GN276HL"],
    [monitor('Acer XFA240 bmjdpr 24" 1080p 144Hz TN Monitor', {}), "Acer XFA240"],
    // QD-VA e QD-IPS depois do código são painel, como o QD-OLED.
    [monitor('AOC Q27G40XMN 27" 1440p 180Hz QD-VA Monitor', {}, "AOC"), "AOC Q27G40XMN"],
    [monitor('Marca X27Q QD-IPS 27" 1440p 180Hz Monitor', {}, "Marca"), "Marca X27Q"],
  ])("%#: %o", (product, expected) => {
    expect(displayName(product)).toBe(expected);
  });

  it("part number que é o único identificador fica: é o modelo", () => {
    expect(displayName(monitor('Lenovo 65D9GAC4EU 24.5" 1080p 144Hz TN Monitor', {}, "Lenovo"))).toBe("Lenovo 65D9GAC4EU");
  });

  it("o nome oficial continua com o código e as specs", () => {
    expect(officialName(ED270R_SBIIPX)).toBe('Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor');
    const handmade: DisplayableProduct = {
      id: "luminaria",
      categoria: "lamp",
      nome: "Luminária articulada preta",
      marca: "Genérica",
      specs: {},
    };
    expect(officialName(handmade)).toBeUndefined();
  });
});

describe("monitor: linha de características", () => {
  it.each([
    [ED270R_SBIIPX, ['27"', "Full HD", "165 Hz", "VA", "curvo"]],
    [ED270R_S3, ['27"', "Full HD", "180 Hz", "VA", "curvo"]],
    [ED270U_P, ['31,5"', "QHD", "165 Hz", "VA", "curvo"]],
    [AOPEN_25XV2Q, ['24,5"', "Full HD", "390 Hz", "IPS"]],
    [AOPEN_34HC5CUR, ['34"', "UWQHD", "144 Hz", "VA", "curvo"]],
  ])("%#", (product, expected) => {
    expect(productLine(product)).toEqual(expected);
  });
});

describe("monitor: grupos e rótulos das opções", () => {
  it("ED270R Sbiipx, PBIIPX e S3 são um grupo; o código só aparece onde as características empatam", () => {
    const groups = groupProducts([ED270R_S3, ED270R_SBIIPX, ED270R_PBIIPX]);
    expect(groups).toHaveLength(1);
    const [group] = groups;
    expect(group?.name).toBe("Acer ED270R");
    expect(group?.line).toEqual(['27"', "Full HD", "VA", "curvo", "3 opções"]);
    expect(group?.options.map((option) => [option.product.id, option.label])).toEqual([
      [ED270R_PBIIPX.id, "165 Hz · PBIIPX"],
      [ED270R_SBIIPX.id, "165 Hz · Sbiipx"],
      [ED270R_S3.id, "180 Hz"],
    ]);
  });

  it("ED270U de 27\" e de 31,5\" ficam no mesmo grupo, separados pelo tamanho", () => {
    const [group, ...rest] = groupProducts([ED270U_P, ED270U_PBMIIPX]);
    expect(rest).toEqual([]);
    expect(group?.name).toBe("Acer ED270U");
    expect(group?.options.map((option) => option.label)).toEqual(['27"', '31,5"']);
  });

  it("AOPEN 25XV2Q e 34HC5CUR são grupos de uma peça, com o nome sem sufixo", () => {
    const groups = groupProducts([AOPEN_25XV2Q, AOPEN_34HC5CUR]);
    expect(groups.map((group) => [group.name, group.options.map((option) => option.label)])).toEqual([
      ["Acer AOPEN 25XV2Q", ["Padrão"]],
      ["Acer AOPEN 34HC5CUR", ["Padrão"]],
    ]);
  });
});

describe("gabinete: sem formato, vidro, portas, fonte inclusa nem part number", () => {
  const pcCase = (nome: string, marca: string): DisplayableProduct => ({
    id: nome,
    categoria: "pc_case",
    nome,
    marca,
    specs: {},
  });

  it.each([
    [pcCase("Corsair Crystal Series 570X RGB CC-9011098-WW Steel / Tempered Glass ATX Mid Tower Case", "Corsair"), "Corsair Crystal Series 570X RGB Steel"],
    [pcCase("HYTE Y70 CS-HYTE-Y70-WW Dual Chamber Mid-Tower ATX Case", "HYTE"), "HYTE Y70 Dual Chamber"],
    [pcCase("Apex TX-606-U3 Micro ATX Mid Tower Black w/300 W Power Supply", "Apex"), "Apex TX-606-U3"],
    [pcCase("Fractal Design Define R6 USB-C ATX Mid Tower Black", "Fractal Design"), "Fractal Design Define R6"],
    [pcCase("SSUPD Meshroom S w/PCIe 4.0 Riser Mini-ITX Desktop", "SSUPD"), "SSUPD Meshroom S"],
    [pcCase("AMANSON PC CASE ATX Gaming PC Cases ,Mid-Tower USB 3.0", "AMANSON"), "AMANSON Gabinete"],
  ])("%#", (product, expected) => {
    expect(displayName(product)).toBe(expected);
  });
});

describe("memória, armazenamento e fonte: só o part number sai, e só com outro identificador", () => {
  it.each([
    [{ categoria: "ram", marca: "G.SKILL", nome: "G.SKILL Ripjaws S5 Series 32GB (2 x 16GB) DDR5 5600 CL28 F5-5600J2834F16GX2-RS5K", specs: { tipo: "DDR5" } }, "G.SKILL Ripjaws S5 Series DDR5"],
    [{ categoria: "psu", marca: "SeaSonic", nome: "Seasonic PRIME Ultra 650 Platinum SSR-650PD2", specs: {} }, "SeaSonic PRIME Ultra 650 Platinum"],
    [{ categoria: "storage", marca: "Crucial", nome: "Crucial CT1000E100SSD8 1TB M.2-2280 SSD PCIe 4.0 X4 NVMe", specs: {} }, "Crucial CT1000E100SSD8"],
  ] as const)("%#", (product, expected) => {
    expect(displayName({ id: product.nome, ...product })).toBe(expected);
  });
});

describe("codes", () => {
  it("reconhece o sufixo de recursos da Acer e da AOPEN", () => {
    for (const code of ["Sbiipx", "PBIIPX", "Fbmiiprx", "Abidpx", "M3biiph", "bmjdpr", "Pbmiiphx", "KVBMIIPRUZX"]) {
      expect(isSuffixCode(code), code).toBe(true);
    }
    for (const word of ["MOBIUZ", "ED270R", "Bump", "S3", "UltraGear"]) {
      expect(isSuffixCode(word), word).toBe(false);
    }
  });

  it("sufixo curto ('bprz', 'bid') só conta logo depois de um código de modelo", () => {
    expect(isShortSuffixCode("bprz", "XB270HU")).toBe(true);
    expect(isShortSuffixCode("bid", "GN276HL")).toBe(true);
    expect(isShortSuffixCode("bid", "Nitro")).toBe(false);
    expect(isShortSuffixCode("bid", undefined)).toBe(false);
    expect(isShortSuffixCode("Bid", "GN276HL")).toBe(false);
    expect(isShortSuffixCode("blue", "GN276HL")).toBe(false);
  });

  it("tira cor e região coladas, mas não a geração nem o que não é código", () => {
    expect(["27GN950-B", "38WN95CP-W", "24G2SAE/BK", "U34G3XM/EU", "GB2470HSU-B5", "GB2773HS-GB1", "242E1GAJ/75", "ES-G24C1-US"].map(withoutColorSuffix)).toEqual([
      "27GN950", "38WN95CP", "24G2SAE", "U34G3XM", "GB2470HSU", "GB2773HS", "242E1GAJ", "ES-G24C1",
    ]);
    expect(["Y27gq-25", "XL-W", "II-W", "ED270R"].map(withoutColorSuffix)).toEqual(["Y27gq-25", "XL-W", "II-W", "ED270R"]);
  });

  it("letra de variante só depois de um código de modelo", () => {
    expect(isVariantLetter("S3", "ED270R")).toBe(true);
    expect(isVariantLetter("P", "ED270U")).toBe(true);
    expect(isVariantLetter("G5", "OLED")).toBe(false);
    expect(isVariantLetter("S3", undefined)).toBe(false);
  });

  it("part number sai só quando há outro identificador", () => {
    expect(isLongCode("LS27FG500SNXZA")).toBe(true);
    expect(isIdentifier("G50SF")).toBe(true);
    expect(isIdentifier("650")).toBe(true);
    expect(isIdentifier("X32")).toBe(true);
    expect(withoutPartNumbers(["Odyssey", "G50SF", "LS27FG500SNXZA"])).toEqual(["Odyssey", "G50SF"]);
    expect(withoutPartNumbers(["65D9GAC4EU"])).toEqual(["65D9GAC4EU"]);
  });
});

/**
 * Varredura do catálogo real: nenhum nome principal de monitor ou gabinete
 * tem sufixo de código, part number ao lado de outro identificador, cor ou
 * região colada ao código, nem fica vazio; nenhum grupo repete rótulo.
 */
describe("varredura de monitores e gabinetes (data/catalog)", () => {
  const projectRoot = fileURLToPath(new URL("../../../../", import.meta.url));
  const load = (file: string): Product[] =>
    CatalogFileSchema.parse(JSON.parse(readFileSync(path.resolve(projectRoot, CATALOG_DIR, file), "utf8"))).produtos;
  const monitors = load("monitor.json");
  const cases = load("pc_case.json");

  it.each([
    ["monitor", monitors],
    ["pc_case", cases],
  ] as const)("%s: nome principal limpo e nunca vazio", (_, products) => {
    expect(products.length).toBeGreaterThan(100);
    const problems = products.flatMap((product) => {
      const name = displayName(product);
      const words = name.split(/\s+/u);
      const found: string[] = [];
      if (name.trim() === "") found.push("vazio");
      const suffix = words.filter(
        (word, index) => isSuffixCode(word) || isShortSuffixCode(word, words[index - 1]),
      );
      if (suffix.length > 0) found.push(`sufixo ${suffix.join(",")}`);
      const longCodes = words.filter(isLongCode);
      if (longCodes.length > 0 && words.some((word) => isIdentifier(word) && !isLongCode(word))) {
        found.push(`part number ${longCodes.join(",")}`);
      }
      if (product.categoria === "monitor") {
        const colored = words.filter((word) => withoutColorSuffix(word) !== word);
        if (colored.length > 0) found.push(`cor colada ${colored.join(",")}`);
      }
      return found.length > 0 ? [`${product.nome} => ${name}: ${found.join("; ")}`] : [];
    });
    expect(problems).toEqual([]);
  });

  it.each([
    ["monitor", monitors],
    ["pc_case", cases],
  ] as const)("%s: duas opções do mesmo grupo nunca têm o mesmo rótulo", (_, products) => {
    const repeated = groupProducts(products)
      .filter((group) => new Set(group.options.map((option) => option.label)).size !== group.options.length)
      .map((group) => group.name);
    expect(repeated).toEqual([]);
  });

  it("os monitores citados pelo dono saem com o nome legível", () => {
    const named = (nome: string) => {
      const product = monitors.find((candidate) => candidate.nome === nome);
      if (!product) throw new Error(`peça "${nome}" saiu do catálogo`);
      return describeProduct(product).name;
    };
    expect(
      [
        'Acer AOPEN 25XV2Q Fbmiiprx 24.5" 1080p 390Hz IPS Monitor',
        'Acer ED270R PBIIPX 27" 1080p 165Hz VA Curved Monitor',
        'Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor',
        'Acer ED242QR Abidpx 23.6" 1080p 144Hz VA Curved Monitor',
      ].map(named),
    ).toEqual(["Acer AOPEN 25XV2Q", "Acer ED270R", "Acer ED270R", "Acer ED242QR"]);
  });
});
