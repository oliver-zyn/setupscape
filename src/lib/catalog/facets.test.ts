import { describe, expect, it } from "vitest";
import {
  facetGroupLabel,
  facetsFor,
  matchesQueryFilter,
  orderFacetIds,
  ordersFor,
  parseSearchText,
  productSize,
  screenSizeRange,
  type FacetTarget,
  type QueryFilter,
} from "./facets";
import type { CategoryId } from "./categories";
import type { SpecValue } from "./product";

function target(specs: Record<string, SpecValue>, cor?: string): FacetTarget {
  return { specs, params_3d: cor === undefined ? {} : { cor } };
}

function monitor(
  tamanho_pol: number,
  resolucao: string,
  extra: Record<string, SpecValue> = {},
): FacetTarget {
  return target({ tamanho_pol, resolucao, taxa_hz: 144, proporcao: "16:9", curvo: false, ...extra });
}

/** Ids dos chips em que a peça entra. */
function chips(categoria: "monitor" | "pc_case", product: FacetTarget): string[] {
  return facetsFor(categoria)
    .filter((facet) => facet.matches(product))
    .map((facet) => facet.id);
}

const size = (min: number, max: number): QueryFilter => ({ tipo: "tamanho", min, max });

/** O texto que sobra e só os filtros dos termos lidos. */
function parseFilters(categoria: CategoryId, text: string): { texto: string; filtros: QueryFilter[] } {
  const { texto, termos } = parseSearchText(categoria, text);
  return { texto, filtros: termos.map(({ filtro }) => filtro) };
}
const faceta = (id: string): QueryFilter => ({ tipo: "faceta", id });

describe("chips de monitor", () => {
  it("têm a ordem da tela e o nome do grupo", () => {
    expect(facetsFor("monitor").map((facet) => facet.label)).toEqual([
      "Ultrawide",
      "Curvo",
      "4K",
      "QHD",
      "240 Hz ou mais",
      '27" ou mais',
    ]);
    expect(facetGroupLabel("monitor")).toBe("Filtrar monitores");
  });

  it("ultrawide é 21:9 ou 32:9; curvo é o campo booleano", () => {
    expect(chips("monitor", monitor(34, "3440x1440", { proporcao: "21:9", curvo: true }))).toEqual([
      "ultrawide",
      "curvo",
      "27pol",
    ]);
    expect(chips("monitor", monitor(49, "5120x1440", { proporcao: "32:9" }))).toContain("ultrawide");
    expect(chips("monitor", monitor(24, "1920x1080", { proporcao: "16:9" }))).toEqual([]);
    expect(chips("monitor", monitor(24, "1920x1080", { curvo: "sim" }))).toEqual([]);
  });

  it("4K e QHD seguem a linha de características: só 3840x2160 e 2560x1440", () => {
    expect(chips("monitor", monitor(32, "3840x2160"))).toEqual(["4k", "27pol"]);
    expect(chips("monitor", monitor(40, "5120x2160"))).not.toContain("4k");
    expect(chips("monitor", monitor(27, "2560x1440"))).toEqual(["qhd", "27pol"]);
    expect(chips("monitor", monitor(34, "3440x1440"))).not.toContain("qhd");
  });

  it("240 Hz ou mais e 27\" ou mais (a classe de 27\" começa em 26,5\")", () => {
    expect(chips("monitor", monitor(24.5, "1920x1080", { taxa_hz: 240 }))).toEqual(["240hz"]);
    expect(chips("monitor", monitor(24.5, "1920x1080", { taxa_hz: 239 }))).toEqual([]);
    expect(chips("monitor", monitor(26.5, "1920x1080"))).toEqual(["27pol"]);
    expect(chips("monitor", monitor(25, "1920x1080"))).toEqual([]);
  });

  it("peça sem os campos não entra em nenhum chip", () => {
    expect(chips("monitor", target({}))).toEqual([]);
  });
});

describe("chips de gabinete", () => {
  it("têm a ordem da tela e o nome do grupo", () => {
    expect(facetsFor("pc_case").map((facet) => facet.id)).toEqual([
      "panoramico",
      "malha",
      "compacto",
      "mini_torre",
      "torre_media",
      "torre_completa",
      "branco",
      "preto",
    ]);
    expect(facetGroupLabel("pc_case")).toBe("Filtrar gabinetes");
  });

  it("pelo tipo e pela frente", () => {
    expect(chips("pc_case", target({ tipo: "panoramico" }))).toEqual(["panoramico"]);
    expect(chips("pc_case", target({ tipo: "torre_media_malha" }))).toEqual(["malha", "torre_media"]);
    expect(chips("pc_case", target({ tipo: "torre_media_vidro" }))).toEqual(["torre_media"]);
    expect(chips("pc_case", target({ tipo: "torre_media" }))).toEqual(["torre_media"]);
    expect(chips("pc_case", target({ tipo: "compacto", frente: "malha" }))).toEqual(["malha", "compacto"]);
    expect(chips("pc_case", target({ tipo: "mini_torre", frente: "vidro" }))).toEqual(["mini_torre"]);
    expect(chips("pc_case", target({ tipo: "torre_completa" }))).toEqual(["torre_completa"]);
  });

  it("pela cor da paleta, sem diferenciar maiúsculas", () => {
    expect(chips("pc_case", target({}, "#f1f1f1"))).toEqual(["branco"]);
    expect(chips("pc_case", target({}, "#1E1F24"))).toEqual(["preto"]);
    expect(chips("pc_case", target({}, "#8a8d93"))).toEqual([]);
    expect(chips("pc_case", target({}))).toEqual([]);
  });

  it("categoria sem chips devolve lista vazia", () => {
    expect(facetsFor("gpu")).toEqual([]);
    expect(facetGroupLabel("gpu")).toBeUndefined();
  });
});

describe("orderFacetIds", () => {
  it("põe na ordem da tela, sem repetidos nem ids de outra categoria", () => {
    expect(orderFacetIds("monitor", ["curvo", "ultrawide", "curvo", "malha", "x"])).toEqual([
      "ultrawide",
      "curvo",
    ]);
    expect(orderFacetIds("gpu", ["curvo"])).toEqual([]);
  });
});

describe("ordem por tamanho", () => {
  it("só nos monitores, pela diagonal", () => {
    expect(ordersFor("monitor")).toEqual(["relevancia", "tamanho"]);
    expect(ordersFor("pc_case")).toEqual(["relevancia"]);
    expect(ordersFor("gpu")).toEqual(["relevancia"]);
    expect(productSize("monitor", monitor(34.5, "3440x1440"))).toBe(34.5);
    expect(productSize("monitor", target({ tamanho_pol: "34" }))).toBeUndefined();
    expect(productSize("gpu", monitor(34, "3440x1440"))).toBeUndefined();
  });
});

describe("screenSizeRange", () => {
  it("inteiro é a classe de tamanho; decimal é a própria medida", () => {
    expect(screenSizeRange(27)).toEqual({ min: 26.5, max: 27.9 });
    expect(screenSizeRange(32)).toEqual({ min: 31.5, max: 32.9 });
    const decimal = screenSizeRange(23.8);
    expect(decimal.min).toBeCloseTo(23.75);
    expect(decimal.max).toBeCloseTo(23.85);
  });
});

describe("parseSearchText: monitores", () => {
  const parse = (text: string) => parseFilters("monitor", text);

  it("lê o tamanho com e sem marca de polegada", () => {
    for (const text of ["27", '27"', "27”", "27''", "27pol", "27 pol", "27 polegadas", "27 in"]) {
      expect(parse(text), text).toEqual({ texto: "", filtros: [size(26.5, 27.9)] });
    }
    expect(parse("34 pol").filtros).toEqual([size(33.5, 34.9)]);
    const decimal = parse("23,8").filtros[0];
    expect(decimal?.tipo).toBe("tamanho");
  });

  it("não transforma códigos de modelo nem números fora da faixa em tamanho", () => {
    expect(parse("XG27AQM")).toEqual({ texto: "XG27AQM", filtros: [] });
    expect(parse("27GN950")).toEqual({ texto: "27GN950", filtros: [] });
    expect(parse("LG 27GN950-B")).toEqual({ texto: "LG 27GN950-B", filtros: [] });
    expect(parse("144")).toEqual({ texto: "144", filtros: [] });
    expect(parse("2024")).toEqual({ texto: "2024", filtros: [] });
    expect(parse("09")).toEqual({ texto: "09", filtros: [] });
  });

  it("lê resoluções pelo nome", () => {
    expect(parse("4k").filtros).toEqual([faceta("4k")]);
    expect(parse("4K UHD").filtros).toEqual([faceta("4k"), faceta("4k")]);
    expect(parse("qhd").filtros).toEqual([faceta("qhd")]);
    expect(parse("1440p").filtros).toEqual([{ tipo: "resolucao", altura: 1440 }]);
    expect(parse("1080p").filtros).toEqual([{ tipo: "resolucao", altura: 1080 }]);
    expect(parse("uwqhd").filtros).toEqual([{ tipo: "resolucao", altura: 1440, largura: 3440 }]);
    expect(parse("full hd").filtros).toEqual([{ tipo: "resolucao", altura: 1080, largura: 1920 }]);
  });

  it("lê a taxa colada ou separada de hz", () => {
    expect(parse("165hz").filtros).toEqual([{ tipo: "taxa", hz: 165 }]);
    expect(parse("240 hz").filtros).toEqual([{ tipo: "taxa", hz: 240 }]);
    expect(parse("240 Hz")).toEqual({ texto: "", filtros: [{ tipo: "taxa", hz: 240 }] });
    expect(parse("75 hz").filtros).toEqual([{ tipo: "taxa", hz: 75 }]);
  });

  it("lê curvo, ultrawide e o painel", () => {
    expect(parse("curvo").filtros).toEqual([faceta("curvo")]);
    expect(parse("Curved").filtros).toEqual([faceta("curvo")]);
    expect(parse("ultra-wide").filtros).toEqual([faceta("ultrawide")]);
    expect(parse("OLED").filtros).toEqual([{ tipo: "painel", familia: "oled" }]);
    expect(parse("ips").filtros).toEqual([{ tipo: "painel", familia: "ips" }]);
    expect(parse("va").filtros).toEqual([{ tipo: "painel", familia: "va" }]);
  });

  it("combina filtros e mantém o resto como texto, na ordem digitada", () => {
    expect(parse("27 4k")).toEqual({ texto: "", filtros: [size(26.5, 27.9), faceta("4k")] });
    expect(parse("curvo 34")).toEqual({ texto: "", filtros: [faceta("curvo"), size(33.5, 34.9)] });
    expect(parse("LG 27 oled")).toEqual({
      texto: "LG",
      filtros: [size(26.5, 27.9), { tipo: "painel", familia: "oled" }],
    });
    expect(parse("  Odyssey   curvo  G9 ")).toEqual({ texto: "Odyssey G9", filtros: [faceta("curvo")] });
  });

  it("guarda as palavras de cada termo e não repete o mesmo termo", () => {
    expect(parseSearchText("monitor", "LG 240 hz 4k 4K uhd").termos).toEqual([
      { filtro: { tipo: "taxa", hz: 240 }, palavras: "240 hz" },
      { filtro: faceta("4k"), palavras: "4k" },
      { filtro: faceta("4k"), palavras: "uhd" },
    ]);
  });
});

describe("parseSearchText: gabinetes e outras categorias", () => {
  it("lê tipo, frente e cor de gabinete", () => {
    const parse = (text: string) => parseFilters("pc_case", text);
    expect(parse("panorâmico").filtros).toEqual([faceta("panoramico")]);
    expect(parse("Panoramico").filtros).toEqual([faceta("panoramico")]);
    expect(parse("mesh").filtros).toEqual([faceta("malha")]);
    expect(parse("malha branco")).toEqual({ texto: "", filtros: [faceta("malha"), faceta("branco")] });
    expect(parse("itx preto").filtros).toEqual([faceta("compacto"), faceta("preto")]);
    expect(parse("mini itx").filtros).toEqual([faceta("compacto")]);
    expect(parse("mini torre").filtros).toEqual([faceta("mini_torre")]);
    expect(parse("torre média").filtros).toEqual([faceta("torre_media")]);
    expect(parse("Lian Li O11")).toEqual({ texto: "Lian Li O11", filtros: [] });
    // Tamanho de tela não é característica de gabinete.
    expect(parse("27")).toEqual({ texto: "27", filtros: [] });
  });

  it("categoria sem regras devolve o texto inteiro", () => {
    expect(parseSearchText("gpu", "rtx 4070 curvo 27")).toEqual({ texto: "rtx 4070 curvo 27", termos: [] });
  });
});

describe("matchesQueryFilter", () => {
  const curved34 = monitor(34, "3440x1440", { proporcao: "21:9", curvo: true, painel: "QD-OLED", taxa_hz: 175 });

  it("tamanho pela faixa, resolução pela altura (e largura, se dada), taxa exata", () => {
    expect(matchesQueryFilter("monitor", size(33.5, 34.9), curved34)).toBe(true);
    expect(matchesQueryFilter("monitor", size(26.5, 27.9), curved34)).toBe(false);
    expect(matchesQueryFilter("monitor", { tipo: "resolucao", altura: 1440 }, curved34)).toBe(true);
    expect(matchesQueryFilter("monitor", { tipo: "resolucao", altura: 1440, largura: 2560 }, curved34)).toBe(false);
    expect(matchesQueryFilter("monitor", { tipo: "taxa", hz: 175 }, curved34)).toBe(true);
    expect(matchesQueryFilter("monitor", { tipo: "taxa", hz: 165 }, curved34)).toBe(false);
  });

  it("painel pela família: QD-OLED é OLED, Nano IPS é IPS, Mini LED VA é VA", () => {
    expect(matchesQueryFilter("monitor", { tipo: "painel", familia: "oled" }, curved34)).toBe(true);
    const panel = (painel: string) => monitor(27, "2560x1440", { painel });
    expect(matchesQueryFilter("monitor", { tipo: "painel", familia: "ips" }, panel("Nano IPS"))).toBe(true);
    expect(matchesQueryFilter("monitor", { tipo: "painel", familia: "va" }, panel("Mini LED VA"))).toBe(true);
    expect(matchesQueryFilter("monitor", { tipo: "painel", familia: "va" }, panel("IPS"))).toBe(false);
    expect(matchesQueryFilter("monitor", { tipo: "painel", familia: "ips" }, monitor(27, "2560x1440"))).toBe(false);
  });

  it("faceta usa a regra do chip da categoria", () => {
    expect(matchesQueryFilter("monitor", faceta("curvo"), curved34)).toBe(true);
    expect(matchesQueryFilter("monitor", faceta("panoramico"), curved34)).toBe(false);
  });
});
