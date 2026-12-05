import { describe, expect, it } from "vitest";
import {
  CASE_NAME_HINTS,
  PANORAMIC_LINES,
  aspectClass,
  aspectClassOfRatio,
  brandInName,
  confusionScore,
  countValues,
  curLookalikes,
  curvedHints,
  describeIssues,
  fanMention,
  hasCodeToken,
  hasHintGroup,
  hasPanoramicHint,
  isFilled,
  isLongCode,
  isModelCode,
  isSpecToken,
  isSuffixCode,
  largestMotherboard,
  leadingLineWord,
  matchingHints,
  nameIssues,
  nameTokens,
  parseDeclaredRatio,
  quantile,
  radiusLookalikes,
  rankConfusingNames,
  scoreName,
  sidePanelGroup,
  sizeBand,
  surveyFields,
  textListAt,
  topCounts,
  valueAt,
} from "./audit";

describe("campos", () => {
  it("valor vazio: nulo, texto em branco, lista ou objeto vazios; zero e false contam", () => {
    for (const empty of [null, undefined, "", "  ", [], [""], {}]) expect(isFilled(empty)).toBe(false);
    for (const filled of [0, false, "x", ["a"], { a: 1 }]) expect(isFilled(filled)).toBe(true);
  });

  it("lê caminhos com ponto e listas de texto", () => {
    const record = { metadata: { series: "Meshify" }, color: ["BLACK", 3, " ", "WHITE "] };
    expect(valueAt(record, "metadata.series")).toBe("Meshify");
    expect(valueAt(record, "metadata.series.x")).toBeUndefined();
    expect(textListAt(record, "color")).toEqual(["BLACK", "WHITE"]);
    expect(textListAt(record, "metadata")).toEqual([]);
  });

  it("conta cada chave, desce em objetos e não desce nos campos opacos", () => {
    const stats = surveyFields([
      { response_time: 0, metadata: { series: "", variant: "Black" }, identifiers: { ean: "1" } },
      { response_time: 5, metadata: { series: "1500R" }, hdr: null },
    ]);
    const byField = new Map(stats.map((stat) => [stat.campo, stat]));
    expect(stats.map((stat) => stat.campo)).toEqual([
      "hdr",
      "identifiers",
      "metadata",
      "metadata.series",
      "metadata.variant",
      "response_time",
    ]);
    expect(byField.get("response_time")).toMatchObject({ presentes: 2, comValor: 2, zeros: 1 });
    expect(byField.get("metadata.series")).toMatchObject({ presentes: 2, comValor: 1 });
    expect(byField.get("hdr")).toMatchObject({ presentes: 1, comValor: 0, tipos: ["nulo"] });
  });
});

describe("contagens", () => {
  it("ordena do mais comum ao menos comum, empate em ordem alfabética", () => {
    const counts = countValues(["b", "a", "c", "a", "b", "d"]);
    expect(topCounts(counts)).toEqual([
      ["a", 2],
      ["b", 2],
      ["c", 1],
      ["d", 1],
    ]);
    expect(topCounts(counts, 1)).toEqual([["a", 2]]);
  });

  it("quantil pelo posto mais próximo", () => {
    expect(quantile([], 0.5)).toBeUndefined();
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(20);
    expect(quantile([10, 20, 30, 40], 0.9)).toBe(40);
    expect(quantile([10, 20, 30, 40], 0.1)).toBe(10);
  });
});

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

  it("faixas de polegada", () => {
    expect(sizeBand(23.6)).toBe('até 23,9"');
    expect(sizeBand(24)).toBe('24 a 25,9"');
    expect(sizeBand(27)).toBe('26 a 29,9"');
    expect(sizeBand(31.5)).toBe('30 a 33,9"');
    expect(sizeBand(34)).toBe('34 a 36,9"');
    expect(sizeBand(37.5)).toBe('37 a 41,9"');
    expect(sizeBand(44.5)).toBe('42 a 46,9"');
    expect(sizeBand(49)).toBe('47" ou mais');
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

describe("gabinete: pistas no nome", () => {
  const hints = (name: string) => matchingHints(name, CASE_NAME_HINTS);

  it("malha", () => {
    expect(
      hints("NZXT H7 Flow 2024 - Mid-Tower ATX Airflow Case - Includes Pre-Installed 3 x 120mm Fans"),
    ).toEqual(expect.arrayContaining(["flow", "airflow"]));
    expect(hints("Lian Li O11 Air Mini ATX Mid Tower White")).toEqual(["air"]);
    expect(hints("Corsair 4000D Airflow ATX Mid Tower Black")).toEqual(["airflow"]);
    expect(hasHintGroup("Fractal Design Meshify C", "malha")).toBe(false);
    expect(hasHintGroup("Lian Li LANCOOL 205 MESH", "malha")).toBe(true);
  });

  it("panorâmico, sem contar 360mm de radiador", () => {
    expect(hints("HYTE Y70 Dual Chamber Mid-Tower ATX Case")).toContain("dual_chamber");
    expect(hints("TRYX Luca L70 ATX PC Case Panoramic Glass")).toContain("panoramic");
    expect(hints("Cooler Master Elite 360 ATX Mini Tower Black")).toContain("n360");
    expect(hints("Phanteks Case Support Up to 360mm Radiator")).not.toContain("n360");
    expect(hasPanoramicHint("Cooler Master Elite 360 ATX Mini Tower Black")).toBe(false);
  });

  it("linhas panorâmicas conhecidas", () => {
    const lines = (name: string) => matchingHints(name, PANORAMIC_LINES);
    expect(lines("Lian Li O11 Dynamic EVO ATX Mid Tower Black")).toEqual(["o11"]);
    expect(lines("Lian Li O11D XL-W ATX Full Tower White")).toEqual(["o11"]);
    expect(lines("Lian Li O11 Vision M Black")).toEqual(["o11"]);
    expect(lines("Lian Li O11 Air Mini ATX Mid Tower White")).toEqual([]);
    expect(lines("HYTE Y60 ATX Mid Tower Red / Black")).toEqual(["hyte_y"]);
    expect(lines("Corsair 2500X Micro ATX Mini Tower Walnut")).toEqual(["corsair_x500"]);
    expect(lines("NZXT H6 Flow RGB ATX Mid Tower White")).toEqual(["nzxt_h6"]);
    expect(lines("NZXT H5 Flow ATX Mid Tower Black")).toEqual([]);
    expect(hasPanoramicHint("Montech KING 95 PRO ATX Mid Tower Black")).toBe(true);
  });

  it("compacto e madeira", () => {
    expect(hints("Fractal Design Ridge Mini-ITX Tower")).toEqual(expect.arrayContaining(["mini_itx", "itx"]));
    expect(hints("SilverStone SG13 Small Form Factor Mini ITX")).toContain("small_form_factor");
    expect(hints("Corsair 2500X Micro ATX Mini Tower Walnut")).toContain("walnut");
    expect(hints("Thermaltake View 380 XL WS ARGB Mid Tower Chassis Wood Edition")).toEqual(
      expect.arrayContaining(["wood", "rgb"]),
    );
  });
});

describe("gabinete: ventoinhas no nome", () => {
  it.each([
    ["NZXT H7 Flow - Includes Pre-Installed 3 x 120mm Fans", 3],
    ["Generic ATX Case with 4 fans", 4],
    ["MONTECH Fighter 500 Black, Pre-Installed Four Rainbow LED Fans", 4],
    ["Phanteks Eclipse G300A (3 Fan) ATX Mid Tower", 3],
    ["darkFlash DY460 ATX PC Case BLACK 4× ARGB PWM Fans Included", 4],
    ["Montech X3 Mesh 6pcs, 3 x 140mm& 3 x 120mm Fixed RGB Lighting Fans (Pre-Installed)", 6],
    ["LANCOOL 217 w/ 3 Pre-Installed Fans, 2x170mm ARGB Fans, 1x140mm", 3],
    ["Phanteks ECLIPSE G500A DRGB (Fanless) ATX Mid Tower", 0],
    ["AMANSON Mid-Tower Cases Black (Fans are not Included) (H6)", 0],
  ] as const)("%s tem %i", (name, quantidade) => {
    expect(fanMention(name)).toEqual({ tipo: "numero", quantidade });
  });

  it("número que é medida não conta; sem ventoinha no nome", () => {
    expect(fanMention("Antec DA601 Prizm 120 ARGB Fan Included")).toEqual({ tipo: "sem_numero" });
    expect(fanMention("Lian Li Vector V100R Mini With ARGB Fans")).toEqual({ tipo: "sem_numero" });
    expect(fanMention("Fractal Design North ATX Mid Tower")).toEqual({ tipo: "nenhuma" });
  });
});

describe("gabinete: placa-mãe e lateral", () => {
  it("maior formato de placa-mãe aceito", () => {
    expect(largestMotherboard(["ATX", "Micro ATX", "Mini-ITX"])).toBe("ATX");
    expect(largestMotherboard(["Mini-ITX"])).toBe("Mini-ITX");
    expect(largestMotherboard(["Micro ATX", "Mini-ITX", "Mini DTX"])).toBe("Micro ATX");
    expect(largestMotherboard(["EATX", "SSI EEB"])).toBe("SSI EEB");
    expect(largestMotherboard(["Desconhecido"])).toBeUndefined();
    expect(largestMotherboard([])).toBeUndefined();
  });

  it("lateral agrupada", () => {
    expect(sidePanelGroup("Tempered Glass")).toBe("vidro");
    expect(sidePanelGroup("Tinted Tempered Glass")).toBe("vidro");
    expect(sidePanelGroup("Tinted Acrylic")).toBe("acrílico");
    expect(sidePanelGroup("Mesh")).toBe("malha");
    expect(sidePanelGroup("Solid")).toBe("sólida");
    expect(sidePanelGroup("Aluminum")).toBe("sólida");
    expect(sidePanelGroup("Steel")).toBe("sólida");
    expect(sidePanelGroup("Wood")).toBe("outra");
    expect(sidePanelGroup(undefined)).toBe("sem dado");
  });
});

describe("códigos no nome", () => {
  it.each([
    "Sbiipx",
    "PBIIPX",
    "Fbmiiprx",
    "Pbmiiphx",
    "Abidpx",
    "bmjdpr",
    "M3biiph",
    "M3Bmiiprfx",
    "X3bmiiphuzx",
    "bmiiphuzx",
    "Pbiip",
    "GSbmiiprzx",
    "KVBMIIPRUZX",
  ])("%s é sufixo de código", (token) => {
    expect(isSuffixCode(token)).toBe(true);
  });

  it.each(["MOBIUZ", "Mobiuz", "NuPhy", "Nibiru", "CUBIX", "Hybrid", "Bump", "Black", "S3", "P", "ED270R", "Odyssey"])(
    "%s não é sufixo de código",
    (token) => {
      expect(isSuffixCode(token)).toBe(false);
    },
  );

  it.each([
    "LS27FG500SNXZA",
    "CA-1Y4-00S1WN-00",
    "CT2K16G56C46U5",
    "UM.HXXEE.305",
    "E255B-FWD240",
    "24G2SAE/BK",
    "90LM03HE-B01KB0",
  ])("%s é código longo", (token) => {
    expect(isLongCode(token)).toBe(true);
  });

  it.each(["ED270R", "25XV2Q", "34HC5CUR", "XG27AQM-G", "PG32UCDMR", "PHOTON-650", "i9-14900KF", "3440x1440", "DDR5-6000", "M.2-2280"])(
    "%s não é código longo",
    (token) => {
      expect(isLongCode(token)).toBe(false);
    },
  );

  it("código de modelo curto e medidas", () => {
    for (const token of ["ED270R", "25XV2Q", "34HC5CUR", "G9", "O11"]) expect(isModelCode(token)).toBe(true);
    for (const token of ["27-inch", "1080p", "165Hz", "2x16GB", "3x120mm", "DDR5", "CL30", "4K", "1500R", "w/300", "USB3.0", "V2"]) {
      expect(isSpecToken(token)).toBe(true);
      expect(isModelCode(token)).toBe(false);
    }
  });

  it("tira a pontuação das pontas das palavras", () => {
    expect(nameTokens('Acer (LS27FG602SNXZA), 27" Black.')).toEqual(["Acer", "LS27FG602SNXZA", "27", "Black"]);
  });
});

describe("nomes confusos: casos do dono", () => {
  const issues = (name: string) => nameIssues(name, "Acer", "monitor");
  const kinds = (name: string) => issues(name).map((issue) => `${issue.tipo}:${issue.trecho}`);

  it("sufixo de recursos da Acer e da AOPEN", () => {
    expect(kinds('Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor')).toEqual([
      "sufixo_codigo:Sbiipx",
      'repete_spec:tamanho: 27"',
      "repete_spec:resolução: 1080p",
      "repete_spec:taxa: 165Hz",
      "repete_spec:painel: VA",
    ]);
    expect(kinds('Acer ED270R PBIIPX 27" 1080p 165Hz VA Curved Monitor')).toContain("sufixo_codigo:PBIIPX");
    expect(kinds('Acer AOPEN 25XV2Q Fbmiiprx 24.5" 1080p 390Hz IPS Monitor')).toContain("sufixo_codigo:Fbmiiprx");
    expect(kinds('Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor')).toEqual(
      expect.arrayContaining(["sufixo_codigo:Pbmiiphx", "repete_spec:resolução: 3440x1440", "nome_longo:66 caracteres"]),
    );
  });

  it("letra de variante colada ao código", () => {
    expect(kinds('Acer ED270R S3 27" 1080p 180Hz VA Curved Monitor')).toContain("variante_curta:S3");
    expect(kinds('Acer ED270U P 31.5" 1440p 165Hz VA Curved Monitor')).toContain("variante_curta:P");
    expect(kinds('Acer VG272U W2 27" 1440p 240Hz IPS Monitor')).toContain("variante_curta:W2");
    // "Odyssey G9": a letra e o algarismo vêm depois de uma palavra, não de um código.
    expect(kinds("Samsung Odyssey G9 49-inch Monitor")).not.toContain("variante_curta:G9");
  });

  it("part number e dois códigos de modelo", () => {
    const samsung = nameIssues(
      "Samsung 27-inch Odyssey OLED G5 G50SF QHD 180Hz Gaming Monitor LS27FG500SNXZA",
      "Samsung",
      "monitor",
    );
    expect(samsung).toEqual(
      expect.arrayContaining([
        { tipo: "codigo_longo", trecho: "LS27FG500SNXZA" },
        { tipo: "varios_codigos", trecho: "G5, G50SF" },
      ]),
    );
    expect(hasCodeToken(samsung)).toBe(true);
  });

  it("gabinete: formato, lateral, fonte inclusa e marca ausente", () => {
    const corsair = nameIssues("5000D Tempered Glass Mid-Tower ATX PC Case — White", "Corsair", "pc_case");
    expect(corsair.map((issue) => issue.tipo)).toEqual(["repete_spec", "repete_spec", "sem_marca"]);
    const psu = nameIssues("Chieftec BS-10B-300 Micro ATX Mini Tower Black w/300 W Power Supply", "Chieftec", "pc_case");
    expect(psu).toEqual(
      expect.arrayContaining([
        { tipo: "codigo_longo", trecho: "BS-10B-300" },
        { tipo: "repete_spec", trecho: "fonte inclusa: w/300 W" },
      ]),
    );
    // "w/300" não vira código de modelo, e o "W" depois dele não vira variante.
    expect(psu.map((issue) => issue.tipo)).not.toContain("variante_curta");
  });

  it("nome limpo não pontua", () => {
    expect(nameIssues("NZXT H5 Flow", "NZXT", "pc_case")).toEqual([]);
    expect(nameIssues("Fractal Design North", "Fractal Design", "pc_case")).toEqual([]);
    expect(nameIssues("Corsair Vengeance RGB 32GB (2x16GB) DDR5-6000 CL30", "Corsair", "ram")).toEqual([]);
  });

  it("marca no nome: inteira, sem espaços ou pela primeira palavra", () => {
    expect(brandInName("CoolerMaster MasterBox TD500", "Cooler Master")).toBe(true);
    expect(brandInName("be quiet! Pure Base 500DX", "be quiet!")).toBe(true);
    expect(brandInName("Lian Li O11 Dynamic", "Lian Li")).toBe(true);
    expect(brandInName("5000D Tempered Glass", "Corsair")).toBe(false);
  });
});

describe("nomes confusos: pontuação e amostra", () => {
  it("soma os pesos e descreve os motivos agrupados", () => {
    const scored = scoreName('Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor', "Acer", "monitor");
    expect(scored.pontos).toBe(7);
    expect(confusionScore(scored.motivos)).toBe(7);
    expect(describeIssues(scored.motivos)).toBe(
      '+3 sufixo de código (Sbiipx); +4 repete spec ou descrição (tamanho: 27", resolução: 1080p, taxa: 165Hz, painel: VA)',
    );
  });

  it("ordena por pontos e nome, com limite por marca e sem nomes limpos", () => {
    const scored = [
      { nome: "B", marca: "Acer", pontos: 5, motivos: [] },
      { nome: "A", marca: "Acer", pontos: 5, motivos: [] },
      { nome: "C", marca: "Acer", pontos: 9, motivos: [] },
      { nome: "D", marca: "LG", pontos: 1, motivos: [] },
      { nome: "E", marca: "LG", pontos: 0, motivos: [] },
    ];
    expect(rankConfusingNames(scored, 10, 2).map((item) => item.nome)).toEqual(["C", "A", "D"]);
    expect(rankConfusingNames(scored, 2, 5).map((item) => item.nome)).toEqual(["C", "A"]);
  });
});

describe("linha de produto pelo nome", () => {
  it.each([
    ["Samsung 27-inch Odyssey OLED G5 G50SF QHD 180Hz Gaming Monitor", "Samsung", "Odyssey"],
    ['Samsung 27 Inch Odyssey G5', "Samsung", "Odyssey"],
    ["Acer Nitro XV1 XV271U M3bmiiprx", "Acer", "Nitro"],
    ["Dell Alienware AW3423DW", "Dell", "Alienware"],
    ["Asus ROG Swift PG27AQDM", "ASUS", "ROG"],
    ["SANSUI 1500R 24-inch FHD 240Hz Monitor Curved", "SANSUI", undefined],
    ['Acer ED270R Sbiipx 27"', "Acer", undefined],
  ] as const)("%s", (name, brand, expected) => {
    expect(leadingLineWord(name, brand)).toBe(expected);
  });
});
