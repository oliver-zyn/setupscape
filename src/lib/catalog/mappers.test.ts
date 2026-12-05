import { describe, expect, it } from "vitest";
import { IMPORTED_CATEGORY_IDS, type ImportedCategoryId } from "./categories";
import fixtures from "./fixtures/opendb-records.json";
import { type MapResult, cleanName, mapRecord } from "./mappers";
import { type Product, SPEC_LIST_MAX, SPEC_TEXT_MAX } from "./product";

/** Registros reais da buildcores-open-db, recortados para os campos usados. */
function record(category: ImportedCategoryId, index: number): Record<string, unknown> {
  const list = fixtures[category] as Record<string, unknown>[];
  const found = list[index];
  if (!found) throw new Error(`fixture ${category}[${index}] não existe`);
  return structuredClone(found);
}

function expectProduct(result: MapResult): Product {
  if (result.kind !== "ok") throw new Error(`esperava produto, veio ${JSON.stringify(result)}`);
  return result.product;
}

function expectReason(result: MapResult, kind: "filtered" | "invalid"): string {
  if (result.kind !== kind) throw new Error(`esperava ${kind}, veio ${JSON.stringify(result)}`);
  return result.reason;
}

describe("mapRecord", () => {
  it("cpu: specs enxutos, sem modelo 3D e id igual ao opendb_id", () => {
    const product = expectProduct(mapRecord("cpu", record("cpu", 0)));
    expect(product).toEqual({
      id: "4dcfffec-423b-4052-8aca-db6c0f84bb43",
      categoria: "cpu",
      nome: "AMD Ryzen 7 7800X3D",
      marca: "AMD",
      specs: {
        socket: "AM5",
        nucleos: 8,
        threads: 16,
        clock_base_ghz: 4.2,
        clock_boost_ghz: 5,
        tdp_w: 120,
        memoria: ["DDR5"],
        video_integrado: true,
        ano: 2023,
      },
      modelo_3d_id: null,
      params_3d: {},
      fonte: "buildcores-open-db",
    });
  });

  it("cpu: sem ano na base usa a microarquitetura só para o filtro", () => {
    const product = expectProduct(mapRecord("cpu", record("cpu", 1)));
    expect(product.nome).toBe("AMD Ryzen 7 5800X3D 3.4 GHz 8-Core AM4");
    expect(product.specs.ano).toBeUndefined();
  });

  it("cpu: filtra lançados antes de 2019 e sem ano", () => {
    const old = record("cpu", 2);
    expect(expectReason(mapRecord("cpu", old), "filtered")).toBe("sem ano de lançamento");
    (old.metadata as Record<string, unknown>).releaseYear = 2015;
    expect(expectReason(mapRecord("cpu", old), "filtered")).toBe("lançado antes de 2019");
  });

  it("gpu: modelo por ventoinhas, cor do registro e escala pelo comprimento / 300 mm", () => {
    const product = expectProduct(mapRecord("gpu", record("gpu", 0)));
    expect(product.modelo_3d_id).toBe("gpu_2fan");
    expect(product.params_3d).toEqual({ cor: "#f1f1f1", escala: { x: 0.89 } });
    expect(product.specs).toMatchObject({ chipset: "GeForce RTX 4070 SUPER", memoria_gb: 12 });

    const threeFans = record("gpu", 0);
    threeFans.cooling = "3 Fans";
    threeFans.length = 336;
    const big = expectProduct(mapRecord("gpu", threeFans));
    expect(big.modelo_3d_id).toBe("gpu_3fan");
    expect(big.params_3d.escala).toEqual({ x: 1.12 });
  });

  it("gpu: filtra gerações antigas", () => {
    expectProduct(mapRecord("gpu", record("gpu", 1)));
    expect(expectReason(mapRecord("gpu", record("gpu", 2)), "filtered")).toMatch(/geração antiga/);
  });

  it("ram, storage e psu: só dados, sem modelo 3D, e filtro por geração e faixa", () => {
    const ram = expectProduct(mapRecord("ram", record("ram", 0)));
    expect(ram.specs).toEqual({
      tipo: "DDR5",
      capacidade_gb: 32,
      modulos: "2 x 16 GB",
      velocidade_mts: 6000,
      latencia_cas: 30,
      rgb: true,
    });
    expect(expectReason(mapRecord("ram", record("ram", 1)), "filtered")).toBe(
      "geração de memória antiga",
    );

    const ssd = expectProduct(mapRecord("storage", record("storage", 0)));
    expect(ssd.specs).toMatchObject({ tipo: "SSD NVMe", capacidade_gb: 2000 });
    expect(expectReason(mapRecord("storage", record("storage", 1)), "filtered")).toBe(
      "não é SSD NVMe M.2",
    );

    const psu = expectProduct(mapRecord("psu", record("psu", 0)));
    expect(psu.specs).toEqual({ potencia_w: 850, eficiencia: "80+ Gold", modular: "total", formato: "ATX" });
    expect(expectReason(mapRecord("psu", record("psu", 1)), "filtered")).toMatch(/potência/);

    for (const product of [ram, ssd, psu]) {
      expect(product.modelo_3d_id).toBeNull();
      expect(product.params_3d).toEqual({});
    }
  });

  it("pc_case: cor do registro, painel de vidro, tipo pelo nome cru e nome sem a descrição depois de 'with'", () => {
    // "Corsair 4000D Airflow": torre média de malha, com as ripas de madeira escondidas.
    const glass = expectProduct(mapRecord("pc_case", record("pc_case", 0)));
    expect(glass.modelo_3d_id).toBe("case_mid_mesh");
    expect(glass.specs).toMatchObject({ tipo: "torre_media_malha", frente: "malha" });
    expect(glass.params_3d).toEqual({
      cor: "#1e1f24",
      partes: { part_glass_panel: true, part_front_wood: false },
    });

    const solid = record("pc_case", 0);
    solid.side_panel = "Solid";
    solid.color = ["WHITE"];
    solid.metadata = { name: "Exemplo X ATX Mid Tower White with Solid Side Panel", manufacturer: "Exemplo" };
    const product = expectProduct(mapRecord("pc_case", solid));
    expect(product.nome).toBe("Exemplo X ATX Mid Tower White");
    expect(product.modelo_3d_id).toBe("pc_case_mid");
    expect(product.params_3d).toEqual({ cor: "#f1f1f1", partes: { part_glass_panel: false } });

    expect(expectReason(mapRecord("pc_case", record("pc_case", 1)), "filtered")).toBe(
      "não é gabinete torre",
    );
  });

  it("monitor: modelo pela classe, escala sobre a tela nominal do modelo", () => {
    // Acer ED270U P 31.5" 2560x1440 "Curved": o 27" curvo, escala sobre 27".
    const curved169 = expectProduct(mapRecord("monitor", record("monitor", 0)));
    expect(curved169.modelo_3d_id).toBe("monitor_27_curved");
    expect(curved169.specs).toMatchObject({ proporcao: "16:9", curvo: true });
    expect(curved169.params_3d.escala).toEqual({ x: 1.17, y: 1.17 });

    // YEYIAN 34" 3440x1440 "Curved": o ultrawide curvo, na tela nominal dele (sem escala).
    const ultrawide = expectProduct(mapRecord("monitor", record("monitor", 1)));
    expect(ultrawide.modelo_3d_id).toBe("monitor_ultrawide_curved");
    expect(ultrawide.params_3d.escala).toBeUndefined();

    expect(expectReason(mapRecord("monitor", record("monitor", 2)), "filtered")).toBe(
      "abaixo de 144 Hz",
    );
  });

  it("keyboard: modelo pelo layout e filtro de linha gamer", () => {
    const tkl = expectProduct(mapRecord("keyboard", record("keyboard", 0)));
    expect(tkl.modelo_3d_id).toBe("keyboard_tkl");
    expect(tkl.specs).toMatchObject({ formato: "TKL", layout: "tkl" });
    expect(tkl.params_3d).toEqual({});

    expect(expectReason(mapRecord("keyboard", record("keyboard", 1)), "filtered")).toMatch(
      /sem linha gamer/,
    );
  });

  it("mouse, cadeira e headset: modelo genérico e cor tirada do nome", () => {
    expect(expectProduct(mapRecord("mouse", record("mouse", 0))).modelo_3d_id).toBe("mouse_basic");
    expect(expectReason(mapRecord("mouse", record("mouse", 1)), "filtered")).toMatch(
      /sem linha gamer/,
    );

    const chair = expectProduct(mapRecord("chair", record("chair", 0)));
    expect(chair).toMatchObject({ modelo_3d_id: "chair_gaming", params_3d: { cor: "#8a8d93" } });

    const headset = expectProduct(mapRecord("headset", record("headset", 0)));
    expect(headset.modelo_3d_id).toBe("headset_basic");
    expect(expectReason(mapRecord("headset", record("headset", 1)), "filtered")).toBe(
      "fone intra-auricular",
    );
  });

  it("registro sem campo essencial é inválido, com o campo no motivo", () => {
    const noSocket = record("cpu", 0);
    delete noSocket.socket;
    expect(expectReason(mapRecord("cpu", noSocket), "invalid")).toBe(
      "campo ausente ou inválido: socket",
    );
    expect(expectReason(mapRecord("gpu", { opendb_id: "x" }), "invalid")).toMatch(/opendb_id/);
    expect(expectReason(mapRecord("mouse", null), "invalid")).toMatch(/campo ausente/);
  });

  it("registro sem nome ou marca é inválido", () => {
    const blank = record("chair", 0);
    blank.metadata = { name: "  ", manufacturer: "GTPLAYER" };
    expect(expectReason(mapRecord("chair", blank), "invalid")).toBe("sem nome");
    blank.metadata = { name: "Cadeira", manufacturer: "" };
    expect(expectReason(mapRecord("chair", blank), "invalid")).toBe("sem marca");
  });

  it("campo opcional com tipo errado é ignorado, não derruba o registro", () => {
    const gpu = record("gpu", 1);
    gpu.color = "BLACK";
    gpu.length = "240mm";
    const product = expectProduct(mapRecord("gpu", gpu));
    expect(product.params_3d).toEqual({});
    expect(product.specs.comprimento_mm).toBeUndefined();
  });

  it("descarta nomes de anúncio longos e kits", () => {
    const mouse = record("mouse", 0);
    mouse.metadata = { name: `Mouse Gaming ${"x".repeat(100)}`, manufacturer: "Logitech" };
    expect(expectReason(mapRecord("mouse", mouse), "filtered")).toMatch(/nome de anúncio/);
    mouse.metadata = { name: "Mouse Gaming + Mousepad Bundle", manufacturer: "Logitech" };
    expect(expectReason(mapRecord("mouse", mouse), "filtered")).toMatch(/kit/);
  });
});

describe("cleanName", () => {
  it("tira símbolos de marca e espaços repetidos", () => {
    expect(cleanName("  AMD Ryzen™ 5   7500F® ")).toBe("AMD Ryzen 5 7500F");
  });
});

/** Registro da fixture com campos de primeiro nível trocados. */
function withFields(
  category: ImportedCategoryId,
  index: number,
  fields: Record<string, unknown>,
): Record<string, unknown> {
  return { ...record(category, index), ...fields };
}

/** Registro da fixture com outro nome (e marca, se vier). */
function withName(
  category: ImportedCategoryId,
  index: number,
  name: string,
  fields: Record<string, unknown> = {},
): Record<string, unknown> {
  const base = record(category, index);
  const metadata = base.metadata as Record<string, unknown>;
  return { ...base, ...fields, metadata: { ...metadata, name } };
}

describe("mapRecord: cpu", () => {
  const cpuWithYear = (releaseYear: unknown) =>
    mapRecord("cpu", {
      ...record("cpu", 0),
      metadata: { name: "AMD Ryzen 7 7800X3D", manufacturer: "AMD", releaseYear },
    });

  it("aceita 2019 e filtra 2018", () => {
    expect(expectProduct(cpuWithYear(2019)).specs.ano).toBe(2019);
    expect(expectReason(cpuWithYear(2018), "filtered")).toBe("lançado antes de 2019");
  });

  it("ano implausível ou com tipo errado cai na estimativa pela microarquitetura", () => {
    for (const year of [0, 20230, 2023.5, "2023"]) {
      const product = expectProduct(cpuWithYear(year));
      expect(product.specs.ano, String(year)).toBeUndefined();
    }
  });

  it("sem ano: Zen 2 conta como 2019 e microarquitetura desconhecida é filtrada", () => {
    expectProduct(mapRecord("cpu", withFields("cpu", 1, { microarchitecture: "Zen 2" })));
    expectProduct(mapRecord("cpu", withFields("cpu", 1, { microarchitecture: " Zen 3 " })));
    expect(
      expectReason(mapRecord("cpu", withFields("cpu", 1, { microarchitecture: "Zen+" })), "filtered"),
    ).toBe("sem ano de lançamento");
    expect(
      expectReason(mapRecord("cpu", withFields("cpu", 1, { microarchitecture: null })), "filtered"),
    ).toBe("sem ano de lançamento");
  });

  it("vídeo integrado 'None' vira false; sem dados opcionais, as specs ficam só com o essencial", () => {
    expect(expectProduct(mapRecord("cpu", record("cpu", 1))).specs.video_integrado).toBe(false);

    const bare = record("cpu", 0);
    delete bare.specifications;
    delete bare.clocks;
    expect(expectProduct(mapRecord("cpu", bare)).specs).toEqual({
      socket: "AM5",
      nucleos: 8,
      threads: 16,
      ano: 2023,
    });
  });
});

describe("mapRecord: gpu", () => {
  it.each([
    "GeForce RTX 2060",
    "GeForce RTX 3090 Ti",
    "GeForce RTX 4060 Ti",
    "GeForce RTX 5090",
    "Radeon RX 5700 XT",
    "Radeon RX 6600",
    "Radeon RX 7900 XTX",
    "Radeon RX 9070 XT",
    "Arc A770",
    "Arc B580",
  ])("aceita a geração recente %s", (chipset) => {
    const product = expectProduct(mapRecord("gpu", withFields("gpu", 0, { chipset })));
    expect(product.specs.chipset).toBe(chipset);
  });

  it.each([
    "GeForce GTX 1660 SUPER",
    "GeForce GTX 1080 Ti",
    "Radeon RX 580",
    "Radeon RX 590",
    "Radeon VII",
    "Quadro RTX 4000",
    "RTX A4000",
    "Radeon PRO W7900",
  ])("filtra %s (geração antiga ou linha profissional)", (chipset) => {
    expect(expectReason(mapRecord("gpu", withFields("gpu", 0, { chipset })), "filtered")).toBe(
      "geração antiga ou linha profissional",
    );
  });

  it.each([
    ["1 Fan", "gpu_2fan", 1],
    ["2 Fans", "gpu_2fan", 2],
    ["3 fans", "gpu_3fan", 3],
    ["4 Fans", "gpu_3fan", 4],
    ["Blower", "gpu_2fan", undefined],
    ["Hybrid", "gpu_2fan", undefined],
    ["Water Cooled", "gpu_2fan", undefined],
    [null, "gpu_2fan", undefined],
  ])("refrigeração %s usa %s", (cooling, model, fans) => {
    const product = expectProduct(mapRecord("gpu", withFields("gpu", 0, { cooling })));
    expect(product.modelo_3d_id).toBe(model);
    expect(product.specs.ventoinhas).toBe(fans);
  });

  it.each([
    [300, 300, undefined],
    [100, 100, { x: 0.33 }],
    [500, 500, { x: 1.67 }],
    [345, 345, { x: 1.15 }],
    [99, undefined, undefined],
    [501, undefined, undefined],
    [0, undefined, undefined],
    [null, undefined, undefined],
  ])("comprimento %s mm: escala x = comprimento / 300 só na faixa plausível", (length, spec, escala) => {
    const product = expectProduct(mapRecord("gpu", withFields("gpu", 0, { length })));
    expect(product.specs.comprimento_mm).toBe(spec);
    expect(product.params_3d.escala).toEqual(escala);
  });
});

describe("mapRecord: ram", () => {
  const ram = (fields: Record<string, unknown>) => mapRecord("ram", withFields("ram", 0, fields));
  const twoModules = (capacity: number) => ({
    capacity,
    modules: { quantity: 2, capacity_gb: capacity / 2 },
  });

  it("filtra memória de notebook, de servidor e kits fora de 2 módulos", () => {
    for (const form_factor of ["262-pin SO-DIMM", "260-pin SODIMM"]) {
      expect(expectReason(ram({ form_factor }), "filtered")).toBe("memória de notebook (SO-DIMM)");
    }
    expectProduct(ram({ form_factor: "UDIMM" }));
    expect(expectReason(ram({ ecc: "ECC" }), "filtered")).toBe(
      "memória de servidor (ECC ou registrada)",
    );
    expect(expectReason(ram({ registered: "Registered" }), "filtered")).toBe(
      "memória de servidor (ECC ou registrada)",
    );
    expect(
      expectReason(ram({ modules: { quantity: 4, capacity_gb: 8 } }), "filtered"),
    ).toBe("kit sem 2 módulos");
  });

  it("capacidade de 16 a 96 GB, com as bordas aceitas", () => {
    expectProduct(ram(twoModules(16)));
    expectProduct(ram(twoModules(96)));
    expect(expectReason(ram(twoModules(8)), "filtered")).toBe("kit fora de 16 a 96 GB");
    expect(expectReason(ram(twoModules(128)), "filtered")).toBe("kit fora de 16 a 96 GB");
  });

  it("velocidade mínima por geração: DDR4 3200 e DDR5 5600", () => {
    expectProduct(ram({ speed: 5600 }));
    expect(expectReason(ram({ speed: 5200 }), "filtered")).toBe("DDR5 abaixo de 5600 MT/s");
    expectProduct(ram({ ram_type: "DDR4", speed: 3200 }));
    expect(expectReason(ram({ ram_type: "DDR4", speed: 3000 }), "filtered")).toBe(
      "DDR4 abaixo de 3200 MT/s",
    );
    expect(expectProduct(ram({ ram_type: "ddr5" })).specs.tipo).toBe("DDR5");
  });

  it("rgb vem do campo e o campo vence a lista de iluminação", () => {
    expect(expectProduct(ram({ rgb: false, lighting: ["ARGB"] })).specs.rgb).toBe(false);
    expect(expectProduct(ram({ rgb: true, lighting: ["None"] })).specs.rgb).toBe(true);
  });

  it.each([
    [["RGB"], true],
    [["ARGB"], true],
    [["RGB", "ARGB"], true],
    [["None"], false],
    [[" none "], false],
    [[], undefined],
    [[" "], undefined],
    [["White"], undefined],
    [null, undefined],
  ])("sem o campo rgb, iluminação %j dá rgb %s (lista vazia não prova ausência)", (lighting, rgb) => {
    expect(expectProduct(ram({ rgb: null, lighting })).specs.rgb).toBe(rgb);
  });
});

describe("mapRecord: storage", () => {
  const ssd = (fields: Record<string, unknown>) =>
    mapRecord("storage", withFields("storage", 0, fields));

  it("aceita de 1 a 8 TB, com as bordas", () => {
    expectProduct(ssd({ capacity: 1000 }));
    expectProduct(ssd({ capacity: 8000 }));
    expect(expectReason(ssd({ capacity: 500 }), "filtered")).toBe("fora de 1 a 8 TB");
    expect(expectReason(ssd({ capacity: 16000 }), "filtered")).toBe("fora de 1 a 8 TB");
  });

  it("reconhece NVMe pela interface quando o campo nvme falta e filtra M.2 SATA e placa PCIe", () => {
    expectProduct(ssd({ nvme: null }));
    expect(expectReason(ssd({ nvme: false, interface: "M.2 SATA" }), "filtered")).toBe(
      "não é SSD NVMe M.2",
    );
    expect(expectReason(ssd({ form_factor: "PCIe" }), "filtered")).toBe("não é SSD NVMe M.2");
    expect(expectProduct(ssd({ form_factor: "M.2-2230" })).specs.formato).toBe("M.2-2230");
  });
});

describe("mapRecord: psu", () => {
  const psu = (fields: Record<string, unknown>) => mapRecord("psu", withFields("psu", 0, fields));

  it("aceita ATX, SFX e SFX-L e filtra os outros formatos", () => {
    for (const form_factor of ["SFX", "SFX-L"]) {
      expect(expectProduct(psu({ form_factor })).specs.formato).toBe(form_factor);
    }
    for (const form_factor of ["TFX", "ATX/EPS", "Flex ATX", null]) {
      expect(expectReason(psu({ form_factor }), "filtered")).toBe(
        "formato fora de ATX, SFX e SFX-L",
      );
    }
  });

  it("potência de 650 a 1600 W e eficiência 80+ Gold ou melhor", () => {
    expectProduct(psu({ wattage: 650 }));
    expectProduct(psu({ wattage: 1600 }));
    for (const wattage of [649, 1650]) {
      expect(expectReason(psu({ wattage }), "filtered")).toBe("potência fora de 650 a 1600 W");
    }
    for (const efficiency_rating of ["80+ Platinum", "80+ Titanium"]) {
      expectProduct(psu({ efficiency_rating }));
    }
    for (const efficiency_rating of ["80+ Bronze", "80+", null]) {
      expect(expectReason(psu({ efficiency_rating }), "filtered")).toBe(
        "eficiência abaixo de 80+ Gold",
      );
    }
  });

  it("traduz a modularidade e omite quando falta", () => {
    expect(expectProduct(psu({ modular: "Semi-Modular" })).specs.modular).toBe("semi");
    expect(expectProduct(psu({ modular: "Non-Modular" })).specs.modular).toBe("não");
    expect(expectProduct(psu({ modular: null })).specs.modular).toBeUndefined();
  });
});

describe("mapRecord: pc_case", () => {
  /** A fixture com um nome sem pista de frente: torre média como antes das famílias. */
  const pcCase = (fields: Record<string, unknown>) =>
    mapRecord("pc_case", withName("pc_case", 0, "Exemplo X ATX Mid Tower Black", fields));

  it.each(["Micro ATX Slim Tower", "ATX Desktop", "Micro ATX Desktop", "ATX Test Bench", "HTPC"])(
    "filtra %s",
    (form_factor) => {
      expect(expectReason(pcCase({ form_factor }), "filtered")).toBe("não é gabinete torre");
    },
  );

  it.each([
    ["Mini ITX Tower", "compacto", "case_compact"],
    ["Micro ATX Mini Tower", "mini_torre", "case_mini"],
    ["ATX Full Tower", "torre_completa", "case_full"],
    ["EATX Mid Tower", "torre_media", "pc_case_mid"],
  ])("aceita a torre %s, do tipo %s, com o modelo %s", (form_factor, tipo, model) => {
    const product = expectProduct(pcCase({ form_factor }));
    expect(product.specs.tipo).toBe(tipo);
    expect(product.modelo_3d_id).toBe(model);
  });

  it("o tamanho vem das placas-mãe aceitas quando o registro traz", () => {
    const boards = (list: string[]) => expectProduct(pcCase({ supported_motherboard_form_factors: list }));
    expect(boards(["Micro ATX", "Mini-ITX"]).modelo_3d_id).toBe("case_mini");
    expect(boards(["Mini-ITX"]).modelo_3d_id).toBe("case_compact");
    expect(boards(["ATX", "Micro ATX", "Mini-ITX", "EATX"]).modelo_3d_id).toBe("pc_case_mid");
  });

  it("modelos com ventoinhas mostram as 3 sem quantidade no nome", () => {
    expect(expectProduct(pcCase({ form_factor: "ATX Full Tower" })).params_3d.partes).toEqual({
      part_glass_panel: true,
      part_fan_1: true,
      part_fan_2: true,
      part_fan_3: true,
    });
  });

  it.each([
    ["Tempered Glass", false, true],
    ["Tinted Tempered Glass", false, true],
    ["Tinted Acrylic", false, true],
    ["Mesh", true, false],
    ["Solid", true, false],
    [null, true, true],
    [null, false, false],
    [null, null, false],
  ])("painel %s com flag %s: vidro = %s (o texto do painel vence a flag)", (side_panel, flag, glass) => {
    const product = expectProduct(
      pcCase({ side_panel, has_transparent_side_panel: flag }),
    );
    expect(product.params_3d.partes).toEqual({ part_glass_panel: glass });
  });

  it("sem cor reconhecida não define cor; specs com painel e GPU máxima", () => {
    const product = expectProduct(pcCase({ color: ["RGB"] }));
    expect(product.params_3d).toEqual({ partes: { part_glass_panel: true } });
    expect(product.specs).toEqual({
      formato: "ATX Mid Tower",
      painel_lateral: "Tempered Glass",
      gpu_max_mm: 360,
      tipo: "torre_media",
    });
  });

  it("corta a descrição depois de 'with' sem diferenciar maiúsculas", () => {
    const product = expectProduct(
      mapRecord("pc_case", withName("pc_case", 0, "NZXT H5 Flow ATX Mid Tower WITH Tempered Glass")),
    );
    expect(product.nome).toBe("NZXT H5 Flow ATX Mid Tower");
  });
});

describe("mapRecord: monitor", () => {
  const monitor = (fields: Record<string, unknown>) =>
    mapRecord("monitor", withFields("monitor", 0, fields));
  const screen = (screen_size: number, horizontalRes: number, verticalRes: number) =>
    expectProduct(monitor({ screen_size, resolution: { horizontalRes, verticalRes } })).params_3d;

  it("aceita de 23 a 49 polegadas e 144 Hz ou mais, com as bordas", () => {
    expectProduct(monitor({ screen_size: 23 }));
    expectProduct(monitor({ screen_size: 49 }));
    for (const screen_size of [22.5, 49.5]) {
      expect(expectReason(monitor({ screen_size }), "filtered")).toBe(
        "tela fora de 23 a 49 polegadas",
      );
    }
    expectProduct(monitor({ refresh_rate: 144 }));
    expect(expectReason(monitor({ refresh_rate: 143 }), "filtered")).toBe("abaixo de 144 Hz");
  });

  it("27 polegadas 16:9 é o tamanho do modelo e fica sem escala", () => {
    expect(screen(27, 2560, 1440)).toEqual({ cor: "#1e1f24" });
  });

  it("16:10 fica mais alto que largo; 49\" 32:9 é o superwide no tamanho dele", () => {
    expect(screen(24, 1920, 1200).escala).toEqual({ x: 0.86, y: 0.96 });
    expect(screen(23, 1920, 1080).escala).toEqual({ x: 0.85, y: 0.85 });
    const superwide = expectProduct(monitor({ screen_size: 49, resolution: { horizontalRes: 5120, verticalRes: 1440 } }));
    expect(superwide.modelo_3d_id).toBe("monitor_superwide_curved");
    expect(superwide.params_3d.escala).toBeUndefined();
  });

  it("16:9 plano sem pista de curvo continua no monitor_27_flat com a escala de antes", () => {
    const flat = expectProduct(monitor({ metadata: { name: "Acer ED270U 31.5 VA Monitor", manufacturer: "Acer" } }));
    expect(flat.modelo_3d_id).toBe("monitor_27_flat");
    expect(flat.specs.curvo).toBe(false);
    expect(flat.params_3d.escala).toEqual({ x: 1.17, y: 1.17 });
  });

  it("specs com resolução, painel e proporção; tempo de resposta 0 é omitido", () => {
    expect(expectProduct(monitor({})).specs).toEqual({
      tamanho_pol: 31.5,
      resolucao: "2560x1440",
      taxa_hz: 165,
      painel: "VA",
      proporcao: "16:9",
      curvo: true,
    });
    expect(expectProduct(monitor({ response_time: 1 })).specs.tempo_resposta_ms).toBe(1);
  });
});

describe("mapRecord: keyboard", () => {
  it.each([
    ["Full Size", "Completo", "full", undefined],
    // O 96% usa o keyboard_full estreitado; os outros têm modelo na largura certa.
    ["96%", "96%", "full", { x: 0.88 }],
    ["TKL (80%)", "TKL", "tkl", undefined],
    ["75%", "75%", "75", undefined],
    ["65%", "65%", "65", undefined],
    ["60%", "60%", "60", undefined],
  ])("campo size %s vence o nome (que diz TKL): formato %s, layout %s", (size, label, layout, escala) => {
    const product = expectProduct(mapRecord("keyboard", withFields("keyboard", 0, { size })));
    expect(product.modelo_3d_id).toBe(`keyboard_${layout}`);
    expect(product.specs).toMatchObject({ formato: label, layout });
    expect(product.params_3d.escala).toEqual(escala);
  });

  it("Wooting 60HE+ é 60% pelo campo e também só pelo nome", () => {
    const byField = expectProduct(
      mapRecord("keyboard", withName("keyboard", 1, "Wooting 60HE+", { size: "60%" })),
    );
    expect(byField).toMatchObject({ modelo_3d_id: "keyboard_60", specs: { layout: "60" } });
    const byName = expectProduct(mapRecord("keyboard", withName("keyboard", 0, "Wooting 60HE+ Gaming Keyboard")));
    expect(byName).toMatchObject({ modelo_3d_id: "keyboard_60", specs: { formato: "60%", layout: "60" } });
  });

  it("sem pista de formato fica sem layout e cai no completo (rótulo e modelo)", () => {
    const product = expectProduct(
      mapRecord("keyboard", withName("keyboard", 0, "Wooting Two HE Lekker Linear60 RGB Gaming Keyboard")),
    );
    expect(product.modelo_3d_id).toBe("keyboard_full");
    expect(product.specs.layout).toBeUndefined();
    expect(product.specs.formato).toBe("Completo");
  });

  it("size 'Other' usa size_other", () => {
    const product = expectProduct(
      mapRecord("keyboard", withFields("keyboard", 0, { size: "Other", size_other: "Compact (75%)" })),
    );
    expect(product.specs.formato).toBe("75%");
  });

  it("filtra teclado numérico pelo campo ou pelo nome", () => {
    expect(
      expectReason(mapRecord("keyboard", withFields("keyboard", 0, { size: "Numpad" })), "filtered"),
    ).toBe("teclado numérico avulso");
    expect(
      expectReason(mapRecord("keyboard", withName("keyboard", 0, "Razer Tartarus V2 Gaming Keypad")), "filtered"),
    ).toBe("teclado numérico avulso");
  });

  it("sem linha gamer no nome entra se tiver formato, switch ou conexão", () => {
    const plain = (fields: Record<string, unknown>) =>
      mapRecord("keyboard", withFields("keyboard", 1, fields));
    expect(expectProduct(plain({ switch_type: "Gateron Brown" })).specs.switch).toBe(
      "Gateron Brown",
    );
    expect(expectProduct(plain({ size: "TKL (80%)" })).specs.formato).toBe("TKL");
    expect(expectProduct(plain({ connectivity: ["Wired", "Bluetooth"] })).specs.conexao).toEqual([
      "Wired",
      "Bluetooth",
    ]);
    expect(expectReason(plain({ connectivity: [" "], switch_type: " " }), "filtered")).toMatch(
      /sem linha gamer/,
    );
  });

  it("cor pelo nome, ignorando a cor do switch", () => {
    const named = (name: string) =>
      expectProduct(mapRecord("keyboard", withName("keyboard", 0, name))).params_3d.cor;
    expect(named("Corsair K70 RGB PRO Cherry MX Red Gaming Keyboard")).toBeUndefined();
    expect(named("Razer BlackWidow V4 X Gaming Keyboard White")).toBe("#f1f1f1");
  });
});

describe("mapRecord: mouse, cadeira e headset", () => {
  it("mouse sem linha gamer entra se tiver DPI, sensor, peso ou conexão de verdade", () => {
    const plain = (fields: Record<string, unknown>) =>
      mapRecord("mouse", withFields("mouse", 1, fields));
    expect(expectProduct(plain({ max_dpi: 1000 })).specs).toEqual({ dpi_max: 1000 });
    expect(expectProduct(plain({ sensor: "PAW3395" })).specs).toEqual({ sensor: "PAW3395" });
    expect(expectReason(plain({ weight: 0 }), "filtered")).toMatch(/sem linha gamer/);
    expect(expectReason(plain({ connectivity: [""] }), "filtered")).toMatch(/sem linha gamer/);
  });

  it("mouse com e-sports no nome entra e pega a cor do nome", () => {
    const product = expectProduct(mapRecord("mouse", withName("mouse", 1, "Zowie EC2-C e-Sports Mouse White")));
    expect(product).toMatchObject({ modelo_3d_id: "mouse_basic", params_3d: { cor: "#f1f1f1" } });
  });

  it("cadeira sem cor no nome fica sem cor e sem specs", () => {
    const product = expectProduct(mapRecord("chair", withName("chair", 0, "Secretlab Titan Evo")));
    expect(product).toMatchObject({ specs: {}, params_3d: {}, modelo_3d_id: "chair_gaming" });
  });

  it("headset: aceita gaming sem a palavra headset e filtra intra-auricular antes de tudo", () => {
    expectProduct(mapRecord("headset", withName("headset", 0, "HyperX Cloud II Gaming Headphones")));
    expect(
      expectReason(mapRecord("headset", withName("headset", 0, "Sony WH-1000XM5 Wireless Headphones")), "filtered"),
    ).toBe("fone sem headset ou gaming no nome");
    expect(
      expectReason(
        mapRecord("headset", withName("headset", 0, "Razer Hammerhead True Wireless Gaming Earbuds")),
        "filtered",
      ),
    ).toBe("fone intra-auricular");
  });

  it("headset: conexão, microfone e cor", () => {
    const product = expectProduct(
      mapRecord(
        "headset",
        withName("headset", 0, "SteelSeries Arctis Nova 7 Wireless Gaming Headset Black", {
          connection_types: ["Wireless", "Bluetooth"],
          has_microphone: false,
        }),
      ),
    );
    expect(product.specs).toEqual({ conexao: ["Wireless", "Bluetooth"], microfone: false });
    expect(product.params_3d).toEqual({ cor: "#1e1f24" });
  });
});

describe("mapRecord: nome, id e registro", () => {
  it("id em maiúsculas na base vira o UUID em minúsculas", () => {
    const upper = withFields("chair", 0, { opendb_id: "04906CA3-16BE-4A39-A487-C1C415BEA14B" });
    expect(expectProduct(mapRecord("chair", upper)).id).toBe("04906ca3-16be-4a39-a487-c1c415bea14b");
  });

  it("limite de 90 caracteres vale depois de limpar o nome", () => {
    const name90 = `Gaming Mouse ${"x".repeat(77)}`;
    expect(name90).toHaveLength(90);
    expectProduct(mapRecord("mouse", withName("mouse", 0, name90)));
    expectProduct(mapRecord("mouse", withName("mouse", 0, `  ${name90.replace("Mouse", "Mouse™")}   `)));
    expect(expectReason(mapRecord("mouse", withName("mouse", 0, `${name90}x`)), "filtered")).toBe(
      "nome de anúncio (longo demais)",
    );
  });

  it.each([
    "Logitech G502 Gaming Mouse (Renewed)",
    "Razer DeathAdder Gaming Mouse Refurbished",
    "Gaming Mouse 2-Pack",
    "Gaming Mouse Pack of 3",
    "Gaming Keyboard and Mouse Combo",
  ])("descarta kit, pacote ou recondicionado: %s", (name) => {
    expect(expectReason(mapRecord("mouse", withName("mouse", 0, name)), "filtered")).toBe(
      "kit, pacote ou recondicionado",
    );
  });

  it("nome com tipo errado é inválido com o campo no motivo", () => {
    const broken = withFields("chair", 0, { metadata: { name: 42, manufacturer: "GTPLAYER" } });
    expect(expectReason(mapRecord("chair", broken), "invalid")).toBe(
      "campo ausente ou inválido: metadata.name",
    );
  });
});

describe("mapRecord: chaves herdadas de Object.prototype", () => {
  const PROTOTYPE_KEYS = ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"];

  it.each(PROTOTYPE_KEYS)("cpu sem ano com microarquitetura %s é filtrada", (microarchitecture) => {
    expect(
      expectReason(mapRecord("cpu", withFields("cpu", 1, { microarchitecture })), "filtered"),
    ).toBe("sem ano de lançamento");
  });

  it.each(PROTOTYPE_KEYS)("teclado com size %s não derruba o seed", (size) => {
    const product = expectProduct(mapRecord("keyboard", withFields("keyboard", 0, { size })));
    expect(product.specs.formato).toBe("TKL");
  });

  it.each(PROTOTYPE_KEYS)("ram %s não é geração conhecida", (ram_type) => {
    expect(expectReason(mapRecord("ram", withFields("ram", 0, { ram_type })), "filtered")).toBe(
      "geração de memória antiga",
    );
  });

  it.each(PROTOTYPE_KEYS)("fonte com modular %s guarda o texto da base", (modular) => {
    expect(expectProduct(mapRecord("psu", withFields("psu", 0, { modular }))).specs.modular).toBe(
      modular,
    );
  });

  it.each(PROTOTYPE_KEYS)("cor %s na lista ou no nome não vira cor", (word) => {
    const pcCase = expectProduct(mapRecord("pc_case", withFields("pc_case", 0, { color: [word] })));
    expect(pcCase.params_3d.cor).toBeUndefined();
    const mouse = expectProduct(mapRecord("mouse", withName("mouse", 0, `${word} Gaming Mouse`)));
    expect(mouse.params_3d.cor).toBeUndefined();
  });
});

describe("mapRecord: só o necessário sai da base", () => {
  const listing = {
    retailer_listings: [{ retailer: "Loja Exemplo", url: "https://loja.example/peca", price: 199.9 }],
    identifiers: {
      version: 1,
      identifiers: [{ type: "UPC", value: "012345678905" }],
      retailer_listings: [{ retailer: "Outra Loja", url: "https://outra.example/peca" }],
    },
    general_product_information: { manufacturer_url: "https://fabricante.example/peca" },
  };

  it.each(IMPORTED_CATEGORY_IDS)(
    "%s: anúncios, identificadores e links da base não vazam para o produto",
    (category) => {
      const base = record(category, 0);
      const metadata = {
        ...(base.metadata as Record<string, unknown>),
        part_numbers: ["PN-12345"],
        series: "Série X",
        variant: "Variante Y",
      };
      const product = expectProduct(mapRecord(category, { ...base, ...listing, metadata }));
      expect(Object.keys(product).sort()).toEqual(
        ["categoria", "fonte", "id", "marca", "modelo_3d_id", "nome", "params_3d", "specs"],
      );
      const text = JSON.stringify(product);
      for (const leaked of ["example", "012345678905", "PN-12345", "199.9", "Série X", "Variante Y"]) {
        expect(text).not.toContain(leaked);
      }
    },
  );
});

describe("mapRecord: limites das specs", () => {
  it("texto ou lista opcional acima do limite fica de fora sem derrubar a peça", () => {
    const longText = "x".repeat(SPEC_TEXT_MAX + 1);
    const panel = expectProduct(
      mapRecord("pc_case", withFields("pc_case", 0, { side_panel: longText })),
    );
    expect(panel.specs.painel_lateral).toBeUndefined();

    const many = Array.from({ length: SPEC_LIST_MAX + 1 }, (_, i) => `Conexão ${i}`);
    const keyboard = expectProduct(mapRecord("keyboard", withFields("keyboard", 0, { connectivity: many })));
    expect(keyboard.specs.conexao).toBeUndefined();

    const exact = Array.from({ length: SPEC_LIST_MAX }, (_, i) => `Conexão ${i}`);
    const fits = expectProduct(mapRecord("keyboard", withFields("keyboard", 0, { connectivity: exact })));
    expect(fits.specs.conexao).toEqual(exact);
  });

  it("campo essencial acima do limite torna o registro inválido", () => {
    const socket = "AM5 ".repeat(40);
    expect(expectReason(mapRecord("cpu", withFields("cpu", 0, { socket })), "invalid")).toBe(
      "produto fora do schema: specs.socket",
    );
  });
});
