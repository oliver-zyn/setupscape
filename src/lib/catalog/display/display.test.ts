import { afterEach, describe, expect, it } from "vitest";
import type { CategoryId } from "../categories";
import type { SpecValue } from "../product";
import {
  DEFAULT_OPTION_LABEL,
  describeProduct,
  displayName,
  groupProducts,
  productLine,
  registerGroupNames,
  type DisplayableProduct,
} from ".";
import { colorLabel } from "./colors";
import { clearGroupNamesForTests, pickGroupName } from "./names";

let nextId = 0;

function item(
  categoria: CategoryId,
  marca: string,
  nome: string,
  specs: Record<string, SpecValue> = {},
): DisplayableProduct {
  nextId += 1;
  return { id: `p${String(nextId).padStart(3, "0")}`, categoria, nome, marca, specs };
}

const RTX_5090 = {
  fabricante_chipset: "NVIDIA",
  chipset: "GeForce RTX 5090",
  memoria_gb: 32,
  tipo_memoria: "GDDR7",
  comprimento_mm: 358,
  slots: 4,
};

// Os nomes abaixo são os da base, como chegam em data/catalog.
const ASTRAL_BTF = item("gpu", "ASUS", "Asus ROG Astral BTF GeForce RTX 5090 32GB GDDR7 Black / Silver", RTX_5090);
const ASTRAL_BTF_OC = item("gpu", "ASUS", "Asus ROG Astral BTF OC GeForce RTX 5090 32GB GDDR7 Black Silver", RTX_5090);
const ASTRAL = item("gpu", "ASUS", "ASUS ROG Astral GeForce RTX 5090 32GB GDDR7", RTX_5090);

describe("nome curto: marca + série + chip", () => {
  it.each([
    [ASTRAL_BTF, "ASUS ROG Astral BTF RTX 5090"],
    [ASTRAL_BTF_OC, "ASUS ROG Astral BTF RTX 5090"],
    [ASTRAL, "ASUS ROG Astral RTX 5090"],
    [item("gpu", "ASUS", "ROG Astral GeForce RTX 5090 32GB GDDR7 OC Edition", RTX_5090), "ASUS ROG Astral RTX 5090"],
    [item("gpu", "MSI", "MSI GeForce RTX 4060 Ti VENTUS 2X BLACK 16G OC GDDR6", { chipset: "GeForce RTX 4060 Ti" }), "MSI VENTUS 2X RTX 4060 Ti"],
    [item("gpu", "Sapphire", "PULSE AMD Radeon RX 6800", { chipset: "Radeon RX 6800" }), "Sapphire PULSE RX 6800"],
    [item("gpu", "EVGA", "EVGA GeForce RTX 3080 FTW3 ULTRA GAMING 10GB GDDR6X", { chipset: "GeForce RTX 3080 10 GB" }), "EVGA FTW3 ULTRA GAMING RTX 3080"],
    [item("gpu", "Zotac", "Zotac Twin Edge RTX4070 12GB", { chipset: "GeForce RTX 4070" }), "Zotac Twin Edge RTX 4070"],
    [item("monitor", "ASUS", 'Asus ROG Strix XG27AQM 27" 1440p 270Hz IPS Monitor'), "ASUS ROG Strix XG27AQM"],
    [item("monitor", "Samsung", "Samsung 27-inch Odyssey OLED G6 G60SF QHD 500Hz Gaming Monitor (LS27FG602SNXZA)"), "Samsung Odyssey OLED G6 G60SF"],
    // T94: o painel depois do código sai do nome (fica na linha de características).
    [item("monitor", "Alienware", 'Alienware AW2725DF 26.7" 1440p 360Hz QD-OLED Monitor'), "Alienware AW2725DF"],
    [item("monitor", "KOORUI", "KOORUI G2511XC 24.5-inch FHD 240Hz Monitor Curved, FreeSync Premium"), "KOORUI G2511XC"],
    // T94: a cor colada ao código ("-B") sai do nome.
    [item("monitor", "LG", 'LG 34WP65C-B 34" 3440x1440 160Hz VA Curved Monitor'), "LG 34WP65C"],
    [item("pc_case", "Fractal Design", "Fractal Design North XL ATX Full Tower Black (Mesh)"), "Fractal Design North XL"],
    [item("pc_case", "DeepCool", "Deepcool CH270 DIGITAL MicroATX Mini Tower White Tempered Glass Side Panel"), "DeepCool CH270 DIGITAL"],
    [item("pc_case", "Corsair", "5000D Tempered Glass Mid-Tower ATX PC Case — White"), "Corsair 5000D"],
    [item("pc_case", "PC Cooler", "PCCooler C3 T700 White ARGB"), "PC Cooler C3 T700 ARGB"],
    [item("ram", "Corsair", "Corsair Vengeance LPX Black DDR4-4000 CL18 16GB (2x8GB)", { tipo: "DDR4" }), "Corsair Vengeance LPX DDR4"],
    [item("ram", "Silicon Power", "Silicon Power DDR5 16GB (2x8GB) Zenith RGB 6800MHz CL34 Black", { tipo: "DDR5" }), "Silicon Power Zenith RGB DDR5"],
    [item("ram", "G.SKILL", "G.Skill Trident Z5 RGB Matte Black DDR5-5600 CL28 32GB (2x16GB)", { tipo: "DDR5" }), "G.SKILL Trident Z5 RGB DDR5"],
    [item("psu", "Corsair", "Corsair RM850 850W Fully Modular 80+ Gold"), "Corsair RM850"],
    [item("psu", "NZXT", "NZXT C1000 Fully Modular ATX Power Supply - 1000 Watts ATX 3.1 - White"), "NZXT C1000"],
    [item("psu", "Cooler Master", "Cooler Master MWE GOLD 750 V2 FULL MODULAR"), "Cooler Master MWE GOLD 750 V2"],
    [item("psu", "be quiet!", "be quiet! Dark Power 12 1000W 80+ Titanium Certified Fully Modular ATX"), "be quiet! Dark Power 12"],
    [item("pc_case", "be quiet!", "DARK BASE 900 ATX Mid Tower Black"), "be quiet! DARK BASE 900"],
    [item("ram", "Corsair", "Corsair Vengeance RGB 32GB (2x16GB) DDR5 6000 CL36 Black", { tipo: "DDR5" }), "Corsair Vengeance RGB DDR5"],
    [item("mouse", "AULA", "AULA V9 +"), "AULA V9 +"],
    [item("mouse", "AULA", "AULA V9 Pro+"), "AULA V9 Pro+"],
    [item("storage", "Samsung", "970 PRO NVMe M.2 SSD 1TB"), "Samsung 970 PRO"],
    [item("keyboard", "Ducky", "Ducky One 2 MX Blue Wired Mechanical Gaming Keyboard"), "Ducky One 2 MX Blue"],
    [item("keyboard", "Mad Catz", "Mad Catz S.T.R.I.K.E. 3 White Wired Gaming Keyboard"), "Mad Catz S.T.R.I.K.E. 3"],
    [item("headset", "acer", "Acer Nitro Closed-Back Gaming Headset"), "Acer Nitro"],
    [item("chair", "Fractal Design", "Fractal Refine Alcantara"), "Fractal Design Refine Alcantara"],
    [item("chair", "GTPLAYER", "GTPLAYER Aegis Series LR408 - Pink(Linen)"), "GTPLAYER Aegis Series LR408"],
    [item("cpu", "AMD", "AMD Ryzen 7 9800X3D"), "AMD Ryzen 7 9800X3D"],
    [item("lamp", "Genérica", "Luminária articulada preta"), "Luminária articulada preta"],
  ])("%#: %o", (product, expected) => {
    expect(displayName(product)).toBe(expected);
  });

  it("nome que as regras esvaziam cai no nome da base sem a marca", () => {
    expect(displayName(item("headset", "Razer", "Razer Gaming Headset"))).toBe("Razer Gaming Headset");
    expect(displayName(item("mouse", "Logitech", "Wireless Mouse"))).toBe("Logitech Wireless Mouse");
  });
});

describe("cores normalizadas", () => {
  it("'Black / Silver', 'Black Silver' e 'BLACK SILVER' são a mesma cor", () => {
    expect(colorLabel(["Black", "/", "Silver"])).toBe("Black / Silver");
    expect(colorLabel(["Black", "Silver"])).toBe("Black / Silver");
    expect(colorLabel(["BLACK", "SILVER"])).toBe("Black / Silver");
    expect(colorLabel(["Black", "Black"])).toBe("Black");
    expect(colorLabel(["Grey"])).toBe("Gray");
    expect(colorLabel(["Matte", "Black"])).toBe("Matte Black");
    expect(colorLabel(["Phantom"])).toBeUndefined();
  });

  it("as duas Astral BTF ficam com a mesma etiqueta de cor", () => {
    expect(describeProduct(ASTRAL_BTF).tags).toEqual(["Black / Silver"]);
    expect(describeProduct(ASTRAL_BTF_OC).tags).toEqual(["OC", "Black / Silver"]);
  });

  it("cor de switch não é a cor do teclado", () => {
    expect(describeProduct(item("keyboard", "Ducky", "Ducky One 2 MX Blue Wired Keyboard")).tags).toEqual([]);
  });

  it("'80+ Gold' e '80+ Silver' da fonte não são cor", () => {
    const thor = item("psu", "Asus", "Asus ROG Thor P2 1000W Fully Modular 80+ Silver / Black");
    expect(describeProduct(thor).tags).toEqual(["Black"]);
    expect(describeProduct(item("psu", "Corsair", "Corsair RM850 850W Fully Modular 80+ Gold")).tags).toEqual([]);
  });
});

describe("segunda linha: o que diferencia, sem repetir o nome", () => {
  it("placa de vídeo: OC, cor, memória, comprimento e slots", () => {
    expect(productLine(ASTRAL_BTF_OC)).toEqual(["OC", "Black / Silver", "32 GB GDDR7", "358 mm", "4 slots"]);
  });

  it("monitor: tamanho, resolução e taxa", () => {
    const monitor = item("monitor", "LG", "LG 27GP850-B 27\" 1440p 165Hz", {
      tamanho_pol: 27,
      resolucao: "2560x1440",
      taxa_hz: 165,
    });
    // T94: a resolução sai pelo nome ("QHD"), como na caixa.
    expect(productLine(monitor)).toEqual(['27"', "QHD", "165 Hz"]);
  });
});

describe("grupos de variantes", () => {
  it("as duas Asus ROG Astral RTX 5090 BTF (com e sem OC) são um grupo só", () => {
    const groups = groupProducts([ASTRAL_BTF_OC, ASTRAL, ASTRAL_BTF]);
    expect(groups.map((group) => group.name)).toEqual([
      "ASUS ROG Astral BTF RTX 5090",
      "ASUS ROG Astral RTX 5090",
    ]);
    const [btf] = groups;
    expect(btf?.options.map((option) => [option.product.id, option.label])).toEqual([
      [ASTRAL_BTF.id, DEFAULT_OPTION_LABEL],
      [ASTRAL_BTF_OC.id, "OC"],
    ]);
    expect(btf?.line).toEqual(["32 GB GDDR7", "358 mm", "4 slots", "2 opções"]);
    expect(groups[1]?.line).toEqual(productLine(ASTRAL));
  });

  it("monitores: a variante com cor entre parênteses entra no grupo", () => {
    const plain = item("monitor", "ASUS", 'Asus ROG Strix XG27AQM 27" 1440p 270Hz IPS Monitor');
    const black = item("monitor", "ASUS", 'Asus ROG Strix XG27AQM 27" 1440p 270Hz IPS Monitor (Black)');
    const [group, ...rest] = groupProducts([black, plain]);
    expect(rest).toEqual([]);
    expect(group?.options.map((option) => option.label)).toEqual([DEFAULT_OPTION_LABEL, "Black"]);
  });

  it("gabinetes: cores viram opções, com a lateral quando muda", () => {
    const glass = { formato: "ATX Mid Tower", painel_lateral: "Tempered Glass" };
    const products = [
      item("pc_case", "ADATA", "ADATA XPG STARKER AIR ATX Mid Tower White / Black", glass),
      item("pc_case", "ADATA", "ADATA XPG STARKER AIR ATX Mid Tower Black", glass),
      item("pc_case", "ADATA", "ADATA XPG STARKER AIR ATX Mid Tower Pink", glass),
      item("pc_case", "ADATA", "ADATA XPG STARKER AIR ATX Mid Tower White Black", { ...glass, painel_lateral: "Mesh" }),
    ];
    const [group] = groupProducts(products);
    expect(group?.name).toBe("ADATA XPG STARKER AIR");
    expect(group?.options.map((option) => option.label)).toEqual([
      "Black · lateral de vidro temperado",
      "Pink · lateral de vidro temperado",
      "White / Black · lateral de tela",
      "White / Black · lateral de vidro temperado",
    ]);
  });

  it("memória RAM: capacidade e velocidade viram opções do mesmo kit", () => {
    const ram = (nome: string, capacidade_gb: number, modulos: string) =>
      item("ram", "Corsair", nome, { tipo: "DDR4", capacidade_gb, modulos, velocidade_mts: 3200, latencia_cas: 16 });
    const [group, ...rest] = groupProducts([
      ram("Corsair Vengeance LPX Black DDR4-3200 CL16 32GB (2x16GB)", 32, "2 x 16 GB"),
      ram("Corsair Vengeance LPX 16 GB (2 x 8 GB) DDR4-3200 CL16 Memory", 16, "2 x 8 GB"),
    ]);
    expect(rest).toEqual([]);
    expect(group?.name).toBe("Corsair Vengeance LPX DDR4");
    expect(group?.options.map((option) => option.label)).toEqual([
      "16 GB (2 × 8 GB)",
      "32 GB (2 × 16 GB) · Black",
    ]);
    expect(group?.line).toEqual(["3.200 MT/s", "CL16", "2 opções"]);
  });

  it("placa de vídeo: memória diferente é opção do mesmo grupo", () => {
    const chip = { chipset: "Radeon RX 9060 XT", tipo_memoria: "GDDR6" };
    const [group] = groupProducts([
      item("gpu", "ASRock", "ASRock AMD Radeon RX 9060 XT Challenger 16GB GDDR6", { ...chip, memoria_gb: 16 }),
      item("gpu", "ASRock", "ASRock AMD Radeon RX 9060 XT Challenger 8GB GDDR6 OC", { ...chip, memoria_gb: 8 }),
    ]);
    expect(group?.name).toBe("ASRock Challenger RX 9060 XT");
    expect(group?.options.map((option) => option.label)).toEqual(["16 GB GDDR6", "OC · 8 GB GDDR6"]);
  });

  it("memória RAM: DDR4 e DDR5 da mesma série são grupos separados", () => {
    const ram = (nome: string, tipo: string, velocidade_mts: number) =>
      item("ram", "Corsair", nome, { tipo, capacidade_gb: 32, modulos: "2 x 16 GB", velocidade_mts });
    const groups = groupProducts([
      ram("Corsair Vengeance RGB 32GB (2x16GB) DDR5 6000 CL36 Black", "DDR5", 6000),
      ram("Corsair Vengeance RGB Black DDR4-3600 CL18 32GB (2x16GB)", "DDR4", 3600),
      ram("Corsair Vengeance RGB 32GB (2x16GB) DDR5 5600 CL40 Black", "DDR5", 5600),
    ]);
    expect(groups.map((group) => [group.name, group.options.length])).toEqual([
      ["Corsair Vengeance RGB DDR5", 2],
      ["Corsair Vengeance RGB DDR4", 1],
    ]);
    expect(groups[0]?.options.map((option) => option.label)).toEqual(["5.600 MT/s", "6.000 MT/s"]);
  });

  it("monitor: 27\" e 32\" do mesmo modelo são opções do mesmo grupo", () => {
    const monitor = (size: number) =>
      item("monitor", "Samsung", `Samsung ${size} inch QHD 180Hz Odyssey G5 G50F Gaming Monitor`, {
        tamanho_pol: size,
        resolucao: "2560x1440",
        taxa_hz: 180,
      });
    const [group, ...rest] = groupProducts([monitor(32), monitor(27)]);
    expect(rest).toEqual([]);
    expect(group?.name).toBe("Samsung Odyssey G5 G50F");
    expect(group?.options.map((option) => option.label)).toEqual(['27"', '32"']);
    expect(group?.line).toEqual(["QHD", "180 Hz", "2 opções"]);
  });

  it("fonte: as potências viram opções, em ordem numérica", () => {
    const psu = (nome: string, potencia_w: number) =>
      item("psu", "1STPLAYER", nome, { potencia_w, eficiencia: "80+ Gold", modular: "total" });
    const [group, ...rest] = groupProducts([
      psu("1STPLAYER NGDP 1000W Fully Modular 80+ Gold Certified ATX", 1000),
      psu("1STPLAYER NGDP 750W Fully Modular 80+ Gold Certified", 750),
      psu("1STPLAYER NGDP 850W Fully Modular 80+ Gold", 850),
    ]);
    expect(rest).toEqual([]);
    expect(group?.name).toBe("1STPLAYER NGDP");
    expect(group?.options.map((option) => option.label)).toEqual(["750 W", "850 W", "1.000 W"]);
  });

  it("'+' e '-' no fim mudam a peça: AULA V9, V9 +, V9 Pro e V9 Pro+ não se juntam", () => {
    const mice = ["AULA V9", "AULA V9 +", "AULA V9 Pro", "AULA V9 Pro+"].map((nome) =>
      item("mouse", "AULA", nome, { conexao: ["Wireless 2.4GHz"] }),
    );
    expect(groupProducts(mice).map((group) => group.name)).toEqual([
      "AULA V9",
      "AULA V9 +",
      "AULA V9 Pro",
      "AULA V9 Pro+",
    ]);
    const glorious = ["Glorious Model O Wireless", "Glorious Model O- Wireless"].map((nome) =>
      item("mouse", "Glorious", nome),
    );
    expect(groupProducts(glorious)).toHaveLength(2);
  });

  it("empate nos atributos: o rótulo mostra as palavras do nome que separam as opções", () => {
    const glass = { formato: "Micro ATX Mini Tower", painel_lateral: "Tempered Glass" };
    const tower = (color: string, specs = glass) =>
      item("pc_case", "Thermaltake", `Thermaltake The Tower 300 MicroATX Mini Tower Tempered Glass Side Panel - ${color}`, specs);
    const [group] = groupProducts([
      tower("Peach Fuzz"),
      tower("Bumblebee"),
      tower("Black", { ...glass, formato: "Micro ATX Mid Tower" }),
      tower("Gravel Sand"),
      tower("Matcha Plum"),
    ]);
    expect(group?.name).toBe("Thermaltake The Tower 300");
    expect(group?.options.map((option) => option.label)).toEqual([
      "Micro ATX Mini Tower · Bumblebee",
      "Micro ATX Mini Tower · Gravel Sand",
      "Micro ATX Mini Tower · Matcha Plum",
      "Micro ATX Mini Tower · Peach Fuzz",
      "Black · Micro ATX Mid Tower",
    ]);
    const [plain] = groupProducts([tower("Bumblebee"), tower("Limestone")]);
    expect(plain?.options.map((option) => option.label)).toEqual(["Bumblebee", "Limestone"]);
  });

  it("palavra repetida também separa: XC3 BLACK GAMING não é a XC3 GAMING", () => {
    const chip = { chipset: "GeForce RTX 3080", memoria_gb: 10, tipo_memoria: "GDDR6X" };
    const [group] = groupProducts([
      item("gpu", "EVGA", "EVGA XC3 GAMING Black GeForce RTX 3080 10GB GDDR6X", chip),
      item("gpu", "EVGA", "EVGA XC3 BLACK GAMING GeForce RTX 3080 10GB GDDR6X Black", chip),
    ]);
    expect(group?.options.map((option) => option.label)).toEqual(["Black · BLACK", "Black"]);
  });

  it("o que o rótulo já diz não volta como diferença do nome", () => {
    const ssd = (nome: string, capacidade_gb = 1000) => item("storage", "Corsair", nome, { capacidade_gb });
    const [group] = groupProducts([
      ssd("Corsair MP400 1TB SSD M.2 PCIe 3.0 NVMe"),
      ssd("MP400 1 TB M.2-2280 PCIe 3.0 X4 NVME Solid State Drive"),
      ssd("Corsair MP400 2TB SSD M.2-2280 PCIe 3.0 X4 NVMe", 2000),
    ]);
    expect(group?.options.map((option) => option.label)).toEqual([
      "1 TB · SSD M.2",
      "1 TB · M.2-2280 X4 Solid State Drive",
      "2 TB",
    ]);
  });

  it("opções iguais em tudo ganham o spec que as separa e, por fim, um número", () => {
    const white = "ROG Astral GeForce RTX 5090 32GB GDDR7 WHITE OC Edition";
    const [bySpec] = groupProducts([
      item("gpu", "ASUS", white, { ...RTX_5090, comprimento_mm: 357.6 }),
      item("gpu", "ASUS", `ASUS ${white}`, RTX_5090),
    ]);
    expect(bySpec?.options.map((option) => option.label)).toEqual([
      // Mesmos atributos: a ordem segue o nome da base ("ASUS ROG..." antes de "ROG...").
      "OC · White · 358 mm",
      "OC · White · 357,6 mm",
    ]);
    const [byNumber] = groupProducts([
      item("gpu", "ASUS", white, RTX_5090),
      item("gpu", "ASUS", `ASUS ${white}`, RTX_5090),
    ]);
    // Sem a marca do começo, os nomes têm as mesmas palavras: duplicata da base.
    expect(byNumber?.options.map((option) => option.label)).toEqual(["OC · White (1)", "OC · White (2)"]);
    const ssd = (nome: string) => item("storage", "Intel", nome, { capacidade_gb: 1000 });
    const [sameWords] = groupProducts([
      ssd("Intel 660p 1TB M.2-2280 SSD PCIe 3.0 x4 NVMe"),
      ssd("Intel 660p 1TB SSD M.2-2280 PCIe 3.0 x4 NVMe"),
    ]);
    expect(sameWords?.options.map((option) => option.label)).toEqual(["Padrão (1)", "Padrão (2)"]);
  });

  it("não depende da ordem das peças dentro do grupo", () => {
    const products = [ASTRAL_BTF_OC, ASTRAL, ASTRAL_BTF];
    const summary = (list: DisplayableProduct[]) =>
      groupProducts(list)
        .map((group) => ({ ...group, options: group.options.map((option) => [option.product.id, option.label]) }))
        .sort((a, b) => a.key.localeCompare(b.key));
    expect(summary([...products].reverse())).toEqual(summary(products));
  });

  it("peças de categorias diferentes nunca se juntam", () => {
    const groups = groupProducts([
      item("mouse", "Razer", "Razer Viper"),
      item("keyboard", "Razer", "Razer Viper"),
    ]);
    expect(groups).toHaveLength(2);
  });
});

describe("um nome por grupo", () => {
  // `registerGroupNames` grava no registro do processo: limpa para não vazar.
  afterEach(clearGroupNamesForTests);

  it("a grafia mais comum vence; no empate, a com menos maiúsculas", () => {
    expect(pickGroupName(["Jonsbo MOD3", "Jonsbo MOD-3", "Jonsbo MOD-3"])).toBe("Jonsbo MOD-3");
    expect(pickGroupName(["ASUS DUAL EVO", "ASUS Dual EVO"])).toBe("ASUS Dual EVO");
    expect(pickGroupName(["ASUS Dual EVO", "ASUS DUAL EVO"])).toBe("ASUS Dual EVO");
    expect(pickGroupName(["Lian Li O11 Vision", "Lian Li O11 VISION", "Lian Li O11 VISION"])).toBe(
      "Lian Li O11 VISION",
    );
  });

  it("depois de registrado, toda opção tem o nome do grupo, com qualquer subconjunto", () => {
    const glass = { formato: "ATX Mid Tower", painel_lateral: "Tempered Glass" };
    const products = [
      item("pc_case", "be quiet!", "be quiet! DARK BASE 704 ATX Mid Tower Black", glass),
      item("pc_case", "be quiet!", "be quiet! Dark Base 704 ATX Mid Tower White", glass),
      item("pc_case", "be quiet!", "be quiet! Dark Base 704 ATX Mid Tower Silver", glass),
    ];
    const [shouting, ...others] = products;
    expect(displayName(shouting as DisplayableProduct)).toBe("be quiet! DARK BASE 704");

    registerGroupNames(products);
    const names = new Set(products.map(displayName));
    expect(names).toEqual(new Set(["be quiet! Dark Base 704"]));
    expect(groupProducts([shouting as DisplayableProduct])[0]?.name).toBe("be quiet! Dark Base 704");
    expect(groupProducts([...others].reverse())[0]?.name).toBe("be quiet! Dark Base 704");
  });

  it("no navegador vale o nome que veio da API em nome_grupo", () => {
    const product = item("mouse", "Glorious", "Glorious MODEL O Wireless");
    expect(displayName({ ...product, nome_grupo: "Glorious Model O" })).toBe("Glorious Model O");
    expect(displayName(product)).toBe("Glorious MODEL O");
  });
});
