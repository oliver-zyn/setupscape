import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATEGORY_IDS, IMPORTED_CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE, importedFileName } from "@/lib/catalog/files";
import { CatalogFileSchema, SPEC_TEXT_MAX, type SpecValue } from "@/lib/catalog/product";
import { MAX_SHORT_SPECS, shortSpecs } from "./specs";

type Specs = Record<string, SpecValue>;

const specsOf = (categoria: CategoryId, specs: Specs) => shortSpecs({ categoria, specs });

/** Texto que nunca pode aparecer numa linha da lista. */
const BROKEN_TEXT = /undefined|NaN|Infinity|\[object Object\]|\bnull\b|\bfunction\b/;

function expectClean(specs: readonly string[]) {
  expect(specs.length).toBeLessThanOrEqual(MAX_SHORT_SPECS);
  for (const spec of specs) {
    expect(spec).not.toMatch(BROKEN_TEXT);
    expect(spec.trim()).toBe(spec);
    expect(spec.length).toBeGreaterThan(0);
  }
}

describe("shortSpecs", () => {
  it("formata números em pt-BR; o monitor mostra tamanho, resolução pelo nome, taxa e painel", () => {
    expect(
      shortSpecs({ categoria: "monitor", specs: { tamanho_pol: 23.6, resolucao: "1920x1080", taxa_hz: 144, painel: "VA" } }),
    ).toEqual(['23,6"', "Full HD", "144 Hz", "VA"]);
  });

  it("monitor curvo termina em 'curvo' só quando specs.curvo é true (T94)", () => {
    const specs = { tamanho_pol: 34, resolucao: "3440x1440", taxa_hz: 180, painel: "IPS" };
    expect(specsOf("monitor", { ...specs, curvo: true })).toEqual(['34"', "UWQHD", "180 Hz", "IPS", "curvo"]);
    expect(specsOf("monitor", { ...specs, curvo: false })).toEqual(['34"', "UWQHD", "180 Hz", "IPS"]);
    expect(specsOf("monitor", specs)).toEqual(['34"', "UWQHD", "180 Hz", "IPS"]);
  });

  it.each([
    ["1920x1080", "Full HD"],
    ["2560x1440", "QHD"],
    ["3840x2160", "4K"],
    ["2560x1080", "UW-FHD"],
    ["3440x1440", "UWQHD"],
    ["3840x1600", "UW4K"],
    ["5120x1440", "DQHD"],
    ["1920x1200", "WUXGA"],
    ["2560x1600", "WQXGA"],
    ["5120x2160", "5120 × 2160"],
    ["1980x1080", "1980 × 1080"],
  ])("resolução %s sai como %s (sem nome conhecido, largura × altura)", (resolucao, expected) => {
    expect(specsOf("monitor", { resolucao })).toEqual([expected]);
  });

  it("ignora spec de tipo inesperado e traduz valores conhecidos da base", () => {
    expect(shortSpecs({ categoria: "psu", specs: { potencia_w: "750", modular: "total" } })).toEqual([
      "modular",
    ]);
    expect(shortSpecs({ categoria: "pc_case", specs: { painel_lateral: "Holographic" } })).toEqual([
      "lateral Holographic",
    ]);
  });

  it("usa o clock base quando não há boost e TB a partir de 1.000 GB", () => {
    expect(shortSpecs({ categoria: "cpu", specs: { nucleos: 1, clock_base_ghz: 3.5 } })).toEqual([
      "1 núcleo",
      "3,5 GHz",
    ]);
    expect(shortSpecs({ categoria: "storage", specs: { capacidade_gb: 2000 } })).toEqual(["2 TB"]);
  });

  it("não decide a conexão só por USB (pode ser o receptor)", () => {
    expect(shortSpecs({ categoria: "headset", specs: { conexao: ["USB-A"] } })).toEqual([]);
  });

  it.each(CATEGORY_IDS)("%s sem specs devolve lista vazia", (categoria) => {
    expect(specsOf(categoria, {})).toEqual([]);
  });
});

describe("shortSpecs por categoria: completo e parcial", () => {
  it("gabinete: formato e painel lateral traduzido", () => {
    expect(specsOf("pc_case", { formato: "Mini ITX Tower", painel_lateral: "Mesh" })).toEqual([
      "Mini ITX Tower",
      "lateral de tela",
    ]);
    expect(specsOf("pc_case", { painel_lateral: "Solid" })).toEqual(["lateral fechada"]);
    expect(specsOf("pc_case", { formato: "ATX Mid Tower", gpu_max_mm: 400 })).toEqual(["ATX Mid Tower"]);
  });

  it("processador: núcleos com threads, boost antes do base, socket", () => {
    expect(
      specsOf("cpu", { nucleos: 16, threads: 32, clock_base_ghz: 4.5, clock_boost_ghz: 5.7, socket: "AM5" }),
    ).toEqual(["16 núcleos/32 threads", "até 5,7 GHz", "AM5"]);
    expect(specsOf("cpu", { nucleos: 6, socket: "LGA1700" })).toEqual(["6 núcleos", "LGA1700"]);
    // Threads sem núcleos não vira spec solto.
    expect(specsOf("cpu", { threads: 8, socket: "AM4" })).toEqual(["AM4"]);
    expect(specsOf("cpu", { nucleos: 1, threads: 2 })).toEqual(["1 núcleo/2 threads"]);
  });

  it("placa de vídeo: memória com o tipo, comprimento e slots (o chip vai no nome curto)", () => {
    expect(
      specsOf("gpu", {
        chipset: "Radeon RX 7800 XT",
        memoria_gb: 16,
        tipo_memoria: "GDDR6",
        comprimento_mm: 267,
        slots: 2.5,
      }),
    ).toEqual(["16 GB GDDR6", "267 mm", "2,5 slots"]);
    expect(specsOf("gpu", { memoria_gb: 8 })).toEqual(["8 GB"]);
    expect(specsOf("gpu", { slots: 1 })).toEqual(["1 slot"]);
    // Tipo sem quantidade não aparece sozinho.
    expect(specsOf("gpu", { chipset: "GeForce RTX 4060", tipo_memoria: "GDDR6" })).toEqual([]);
  });

  it("memória: capacidade com módulos, velocidade e latência (o tipo vai no nome curto)", () => {
    expect(specsOf("ram", { capacidade_gb: 16, modulos: "2 x 8 GB" })).toEqual(["16 GB (2 × 8 GB)"]);
    expect(specsOf("ram", { capacidade_gb: 16 })).toEqual(["16 GB"]);
    expect(specsOf("ram", { tipo: "DDR4" })).toEqual([]);
    expect(specsOf("ram", { velocidade_mts: 3200 })).toEqual(["3.200 MT/s"]);
    expect(specsOf("ram", { latencia_cas: 16 })).toEqual(["CL16"]);
    // Módulos sem a capacidade total ficam de fora.
    expect(specsOf("ram", { modulos: "2 x 8 GB", velocidade_mts: 3200 })).toEqual(["3.200 MT/s"]);
  });

  it("armazenamento: capacidade, tipo e interface", () => {
    expect(specsOf("storage", { tipo: "SSD NVMe", interface: "M.2 PCIe 5.0 x4" })).toEqual([
      "SSD NVMe",
      "M.2 PCIe 5.0 x4",
    ]);
    expect(specsOf("storage", { capacidade_gb: 500, interface: "M.2 PCIe 3.0 x4" })).toEqual([
      "500 GB",
      "M.2 PCIe 3.0 x4",
    ]);
  });

  it("fonte: potência, eficiência e modularidade", () => {
    expect(specsOf("psu", { potencia_w: 650, eficiencia: "80+ Platinum", modular: "não" })).toEqual([
      "650 W",
      "80+ Platinum",
      "não modular",
    ]);
    expect(specsOf("psu", { modular: "semi" })).toEqual(["semimodular"]);
    // Valor fora do mapa sai com o rótulo, sem sumir nem virar outra coisa.
    expect(specsOf("psu", { modular: "parcial" })).toEqual(["modular: parcial"]);
  });

  it("monitor: tamanho, resolução e taxa", () => {
    expect(specsOf("monitor", { tamanho_pol: 34, resolucao: "3440 x 1440", taxa_hz: 59.94 })).toEqual([
      '34"',
      "UWQHD",
      "59,94 Hz",
    ]);
    expect(specsOf("monitor", { resolucao: "3840X2160" })).toEqual(["4K"]);
    expect(specsOf("monitor", { taxa_hz: 240 })).toEqual(["240 Hz"]);
  });

  it("teclado: formato, switch e conexão", () => {
    expect(specsOf("keyboard", { formato: "75%", switch: "Linear", conexao: ["Bluetooth", "Wired USB-C"] })).toEqual([
      "formato 75%",
      "switch linear",
      "com e sem fio",
    ]);
    expect(specsOf("keyboard", { formato: "Completo" })).toEqual(["tamanho completo"]);
    expect(specsOf("keyboard", { switch: "Magnetic" })).toEqual(["switch magnético"]);
    expect(specsOf("keyboard", { switch: "Optical" })).toEqual(["switch Optical"]);
  });

  it("mouse: conexão, DPI e peso", () => {
    expect(specsOf("mouse", { conexao: ["Wireless 2.4GHz"], dpi_max: 32000, peso_g: 54.5 })).toEqual([
      "sem fio",
      "32.000 DPI",
      "54,5 g",
    ]);
    expect(specsOf("mouse", { peso_g: 80 })).toEqual(["80 g"]);
  });

  it("cadeira: nunca mostra specs, mesmo se houver", () => {
    expect(specsOf("chair", { material: "tecido", altura_cm: 120 })).toEqual([]);
  });

  it("headset: conexão e microfone (booleano)", () => {
    expect(specsOf("headset", { conexao: ["Wired 3.5mm"], microfone: false })).toEqual([
      "com fio",
      "sem microfone",
    ]);
    expect(specsOf("headset", { microfone: true })).toEqual(["com microfone"]);
    expect(specsOf("headset", { microfone: "sim" })).toEqual([]);
  });

  it("luminária, planta e pôster: specs do cadastro manual", () => {
    expect(specsOf("lamp", { tipo: "de mesa", altura_cm: 42.5 })).toEqual(["de mesa", "42,5 cm"]);
    expect(specsOf("lamp", { altura_cm: 30 })).toEqual(["30 cm"]);
    expect(specsOf("plant", { porte: "grande" })).toEqual(["porte grande"]);
    expect(specsOf("poster", { moldura: "madeira" })).toEqual(["moldura madeira"]);
    expect(specsOf("poster", { formato: "A2" })).toEqual(["A2"]);
  });
});

describe("shortSpecs com valores estranhos", () => {
  it("NaN e infinito ficam de fora, sem esconder os outros specs", () => {
    expect(specsOf("psu", { potencia_w: Number.NaN, eficiencia: "80+ Gold" })).toEqual(["80+ Gold"]);
    expect(specsOf("monitor", { tamanho_pol: Number.POSITIVE_INFINITY, taxa_hz: 75 })).toEqual(["75 Hz"]);
    expect(specsOf("cpu", { nucleos: Number.NaN, threads: 8, socket: "AM4" })).toEqual(["AM4"]);
    expect(specsOf("cpu", { nucleos: 4, threads: Number.NaN })).toEqual(["4 núcleos"]);
    expect(specsOf("ram", { latencia_cas: Number.NaN })).toEqual([]);
  });

  it("boost inválido cai no clock base", () => {
    expect(specsOf("cpu", { clock_boost_ghz: Number.NaN, clock_base_ghz: 3.6 })).toEqual(["3,6 GHz"]);
    expect(specsOf("cpu", { clock_boost_ghz: "5.0", clock_base_ghz: 3.6 })).toEqual(["3,6 GHz"]);
  });

  it("número negativo não quebra a formatação", () => {
    const results = [
      specsOf("psu", { potencia_w: -750, eficiencia: "80+ Gold" }),
      specsOf("storage", { capacidade_gb: -2000 }),
      specsOf("cpu", { nucleos: -4, clock_base_ghz: -1 }),
      specsOf("mouse", { dpi_max: -1600 }),
    ];
    results.forEach(expectClean);
    expect(results[0]).toContain("80+ Gold");
  });

  it("texto vazio ou só espaços conta como ausente; espaços nas pontas saem", () => {
    expect(specsOf("pc_case", { formato: "", painel_lateral: "   " })).toEqual([]);
    expect(specsOf("gpu", { chipset: "  RTX 4090  ", memoria_gb: 24, tipo_memoria: " " })).toEqual([
      "24 GB",
    ]);
    expect(specsOf("psu", { modular: "  total  " })).toEqual(["modular"]);
    expect(specsOf("ram", { tipo: "", velocidade_mts: 3600 })).toEqual(["3.600 MT/s"]);
    expect(specsOf("ram", { capacidade_gb: 32, modulos: "" })).toEqual(["32 GB"]);
  });

  it("lista vazia ou com textos vazios não vira conexão", () => {
    expect(specsOf("mouse", { conexao: [] })).toEqual([]);
    expect(specsOf("keyboard", { conexao: ["", "  "] })).toEqual([]);
  });

  it("conexão em texto solto (não lista) também é lida", () => {
    expect(specsOf("headset", { conexao: "Bluetooth" })).toEqual(["sem fio"]);
  });

  it("tipo trocado (lista, número, booleano) fica de fora em vez de virar texto", () => {
    const specs = [
      ...specsOf("pc_case", { formato: ["ATX", "Mid"], painel_lateral: 3 }),
      ...specsOf("cpu", { nucleos: "8", socket: true }),
      ...specsOf("monitor", { tamanho_pol: true, resolucao: ["1920", "1080"], taxa_hz: "144" }),
      ...specsOf("headset", { conexao: 5, microfone: 1 }),
      ...specsOf("plant", { porte: false, altura_cm: "25" }),
    ];
    expect(specs).toEqual([]);
  });

  it("valor igual a chave do protótipo não traduz para função nem objeto", () => {
    expect(specsOf("pc_case", { painel_lateral: "constructor" })).toEqual(["lateral constructor"]);
    expect(specsOf("psu", { modular: "toString" })).toEqual(["modular: toString"]);
    expect(specsOf("keyboard", { switch: "__proto__", formato: "hasOwnProperty" })).toEqual([
      "formato hasOwnProperty",
      "switch __proto__",
    ]);
  });

  it("string enorme passa inteira, sem travar nem estourar o limite de specs", () => {
    const huge = `M.2 ${"PCIe ".repeat(2000)}x4`;
    const atLimit = "A".repeat(SPEC_TEXT_MAX);
    const specs = specsOf("storage", { capacidade_gb: 1000, tipo: atLimit, interface: huge });
    expect(specs).toEqual(["1 TB", atLimit, huge.trim()]);
  });
});

describe("shortSpecs: formatação pt-BR", () => {
  it("milhar com ponto e decimal com vírgula", () => {
    expect(specsOf("psu", { potencia_w: 1600 })).toEqual(["1.600 W"]);
    expect(specsOf("mouse", { dpi_max: 1234567.891 })).toEqual(["1.234.567,89 DPI"]);
    expect(specsOf("ram", { velocidade_mts: 10000 })).toEqual(["10.000 MT/s"]);
    expect(specsOf("monitor", { tamanho_pol: 15.6 })).toEqual(['15,6"']);
    expect(specsOf("lamp", { altura_cm: 0.5 })).toEqual(["0,5 cm"]);
  });

  it.each([
    [999, "999 GB"],
    [999.5, "999,5 GB"],
    [1000, "1 TB"],
    [1024, "1 TB"],
    [1500, "1,5 TB"],
    [1920, "1,9 TB"],
    [2048, "2 TB"],
    [4000, "4 TB"],
    [8000, "8 TB"],
    [1_000_000, "1.000 TB"],
  ])("armazenamento de %d GB sai %s", (capacidade_gb, expected) => {
    expect(specsOf("storage", { capacidade_gb })).toEqual([expected]);
  });

  it("resolução com x maiúsculo ou espaços: pelo nome, ou com o sinal × se não tem nome", () => {
    expect(specsOf("monitor", { resolucao: "2560 X 1440" })).toEqual(["QHD"]);
    expect(specsOf("monitor", { resolucao: "5120 X 2160" })).toEqual(["5120 × 2160"]);
    expect(specsOf("monitor", { resolucao: "3840x1080" })).toEqual(["3840 × 1080"]);
  });
});

describe("shortSpecs: conexão sem inferir", () => {
  it.each<[string, readonly string[], string | null]>([
    ["só USB-A", ["USB-A"], null],
    ["só USB-C", ["USB-C"], null],
    ["USB-A e USB-C", ["USB-A", "USB-C"], null],
    ["sem fio com receptor USB", ["Wireless 2.4GHz", "USB-A"], "sem fio"],
    ["sem fio com USB-C (pode ser só carga)", ["USB-C", "Bluetooth"], "sem fio"],
    ["cabo USB declarado", ["Wired USB-A"], "com fio"],
    ["cabo USB-C declarado", ["Wired USB-C"], "com fio"],
    ["P2 3,5 mm", ["Wired 3.5mm"], "com fio"],
    ["P2 escrito com vírgula", ["3,5 mm"], "com fio"],
    ["RF", ["Wireless RF"], "sem fio"],
    ["texto em pt-BR", ["sem fio"], "sem fio"],
    ["os dois", ["Wireless 2.4GHz", "Wired"], "com e sem fio"],
    ["os dois com USB no meio", ["USB-C", "Wireless 2.4GHz", "Wired 3.5mm"], "com e sem fio"],
  ])("%s", (_, conexao, expected) => {
    const specs = specsOf("headset", { conexao: [...conexao] });
    expect(specs).toEqual(expected === null ? [] : [expected]);
  });

  it("mouse com só USB segue mostrando DPI e peso", () => {
    expect(specsOf("mouse", { conexao: ["USB-C"], dpi_max: 8000, peso_g: 99 })).toEqual(["8.000 DPI", "99 g"]);
  });
});

/** Cópias de peças reais de data/catalog (specs como estão no arquivo). */
const REAL_PRODUCTS: readonly [string, CategoryId, Specs, string[]][] = [
  [
    "Anidees AI Crystal Cube (vidro fumê)",
    "pc_case",
    { formato: "ATX Mid Tower", painel_lateral: "Tinted Tempered Glass", gpu_max_mm: 335 },
    ["ATX Mid Tower", "lateral de vidro fumê"],
  ],
  [
    "Fractal Design Pop 2 Vision (sem painel)",
    "pc_case",
    { formato: "ATX Mid Tower", gpu_max_mm: 412 },
    ["ATX Mid Tower"],
  ],
  [
    "AMD EPYC 4464P",
    "cpu",
    {
      socket: "AM5",
      nucleos: 12,
      threads: 24,
      clock_base_ghz: 3.7,
      clock_boost_ghz: 5.4,
      tdp_w: 65,
      memoria: ["DDR5"],
      video_integrado: true,
      ano: 2024,
    },
    ["12 núcleos/24 threads", "até 5,4 GHz", "AM5"],
  ],
  [
    "AMD Athlon 3000G (sem boost)",
    "cpu",
    {
      socket: "AM4",
      nucleos: 2,
      threads: 4,
      clock_base_ghz: 3.5,
      tdp_w: 35,
      memoria: ["DDR4"],
      video_integrado: true,
      ano: 2019,
    },
    ["2 núcleos/4 threads", "3,5 GHz", "AM4"],
  ],
  [
    "Acer Arc A770 Predator BiFrost",
    "gpu",
    {
      fabricante_chipset: "Intel",
      chipset: "Arc A770",
      memoria_gb: 16,
      tipo_memoria: "GDDR6",
      comprimento_mm: 267,
      slots: 2,
      tdp_w: 225,
      ventoinhas: 2,
    },
    ["16 GB GDDR6", "267 mm", "2 slots"],
  ],
  [
    "KINGBANK Dark Soarblade (sem CAS)",
    "ram",
    { tipo: "DDR5", capacidade_gb: 32, modulos: "2 x 16 GB", velocidade_mts: 6000, rgb: true },
    ["32 GB (2 × 16 GB)", "6.000 MT/s"],
  ],
  [
    "Acer Predator Hera 64 GB",
    "ram",
    { tipo: "DDR5", capacidade_gb: 64, modulos: "2 x 32 GB", velocidade_mts: 6400, latencia_cas: 32, rgb: true },
    ["64 GB (2 × 32 GB)", "6.400 MT/s", "CL32"],
  ],
  [
    "Acer FA100 2TB",
    "storage",
    { tipo: "SSD NVMe", formato: "M.2-2280", interface: "M.2 PCIe 3.0 x4", capacidade_gb: 2000 },
    ["2 TB", "SSD NVMe", "M.2 PCIe 3.0 x4"],
  ],
  [
    "Samsung 970 PRO 1TB (1.024 GB)",
    "storage",
    { tipo: "SSD NVMe", formato: "M.2-2280", interface: "M.2 PCIe 3.0 x4", capacidade_gb: 1024 },
    ["1 TB", "SSD NVMe", "M.2 PCIe 3.0 x4"],
  ],
  [
    "ADATA XPG KYBER 750W",
    "psu",
    { potencia_w: 750, eficiencia: "80+ Gold", modular: "não", formato: "ATX" },
    ["750 W", "80+ Gold", "não modular"],
  ],
  [
    "1STPLAYER NGDP 1000W",
    "psu",
    { potencia_w: 1000, eficiencia: "80+ Gold", modular: "total", formato: "ATX" },
    ["1.000 W", "80+ Gold", "modular"],
  ],
  [
    "Acer AOpen 24HC1QR",
    "monitor",
    { tamanho_pol: 23.6, resolucao: "1920x1080", taxa_hz: 144, painel: "VA", proporcao: "16:9" },
    ['23,6"', "Full HD", "144 Hz", "VA"],
  ],
  [
    "Amazon Basics Wired QWERTY",
    "keyboard",
    { formato: "Completo", switch: "Membrane", conexao: ["Wired"] },
    ["tamanho completo", "membrana", "com fio"],
  ],
  ["1STPLAYER FIRE ROSE MK3 (só formato)", "keyboard", { formato: "Completo" }, ["tamanho completo"]],
  [
    "ATTACK SHARK X3",
    "mouse",
    { conexao: ["Bluetooth", "Wired USB-C", "Wireless 2.4GHz"], dpi_max: 26000, peso_g: 49, sensor: "Pixart PAW3395" },
    ["com e sem fio", "26.000 DPI", "49 g"],
  ],
  ["A4Tech Bloody TL8 (sem specs)", "mouse", {}, []],
  ["Logitech G502 Proteus Core", "mouse", { conexao: ["Wired USB-A"] }, ["com fio"]],
  [
    "ASUS TUF Gaming H1 Wireless (USB não vira com fio)",
    "headset",
    { conexao: ["Wireless 2.4GHz", "USB-C", "USB-A", "Wireless RF"], microfone: true },
    ["sem fio", "com microfone"],
  ],
  [
    "Razer Kraken Kitty V2 (só USB-A)",
    "headset",
    { conexao: ["USB-A"], microfone: true },
    ["com microfone"],
  ],
  [
    "HyperX Cloud Stinger 2",
    "headset",
    { conexao: ["USB-C", "Wireless 2.4GHz", "Wired 3.5mm"], microfone: true },
    ["com e sem fio", "com microfone"],
  ],
  ["BLACKLYTE Athena", "chair", {}, []],
  ["Luminária articulada preta", "lamp", { tipo: "articulada", altura_cm: 45 }, ["articulada", "45 cm"]],
  ["Planta média em vaso cinza", "plant", { porte: "médio", altura_cm: 35 }, ["porte médio", "35 cm"]],
  ["Pôster com moldura branca", "poster", { formato: "A3", moldura: "branca" }, ["A3", "moldura branca"]],
];

describe("shortSpecs com peças reais do catálogo", () => {
  it.each(REAL_PRODUCTS)("%s", (_, categoria, specs, expected) => {
    const result = specsOf(categoria, specs);
    expect(result).toEqual(expected);
    expectClean(result);
  });
});

describe("shortSpecs no catálogo inteiro (data/catalog)", () => {
  const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
  const files = [...IMPORTED_CATEGORY_IDS.map(importedFileName), MANUAL_FILE];
  const products = files.flatMap(
    (name) =>
      CatalogFileSchema.parse(JSON.parse(readFileSync(path.resolve(projectRoot, CATALOG_DIR, name), "utf8")))
        .produtos,
  );

  it("nenhuma peça gera spec quebrado, vazio ou acima do limite", () => {
    expect(products.length).toBeGreaterThan(0);
    const broken = products
      .map((product) => ({ id: product.id, specs: shortSpecs(product) }))
      .filter(
        ({ specs }) =>
          specs.length > MAX_SHORT_SPECS ||
          specs.some((spec) => BROKEN_TEXT.test(spec) || spec.trim() !== spec || spec.length === 0),
      );
    expect(broken).toEqual([]);
  });

  it.each(["pc_case", "cpu", "gpu", "ram", "storage", "psu", "monitor", "keyboard"] as const)(
    "toda peça de %s mostra ao menos um spec",
    (categoria) => {
      const empty = products
        .filter((product) => product.categoria === categoria)
        .filter((product) => shortSpecs(product).length === 0)
        .map((product) => product.id);
      expect(empty).toEqual([]);
    },
  );
});

describe("shortSpecs: ajustes da revisão", () => {
  it("zero e negativo contam como ausentes", () => {
    expect(specsOf("psu", { potencia_w: -750, eficiencia: "80+ Gold" })).toEqual(["80+ Gold"]);
    expect(specsOf("storage", { capacidade_gb: 0 })).toEqual([]);
  });

  it("só troca o x entre dois números da resolução", () => {
    expect(specsOf("monitor", { resolucao: "Max 2560x1440" })).toEqual(["Max 2560 × 1440"]);
  });
});
