import { describe, expect, it } from "vitest";
import {
  catalogSearchParams,
  MAX_PRODUCT_IDS_PER_REQUEST,
  MAX_SEARCH_QUERY_LENGTH,
  parseProductIdsParams,
  parseSearchParams,
  PublicProductSchema,
  toPublicProduct,
} from "./api";
import type { Product } from "./product";

const search = (query: string) => parseSearchParams(new URLSearchParams(query));
const productIds = (query: string) => parseProductIdsParams(new URLSearchParams(query));

describe("query da busca", () => {
  it("aceita categoria, texto e offset", () => {
    expect(search("categoria=gpu&texto=rtx%204070&offset=40")).toEqual({
      ok: true,
      value: { categoria: "gpu", texto: "rtx 4070", offset: 40 },
    });
    expect(search("categoria=lamp")).toEqual({ ok: true, value: { categoria: "lamp" } });
  });

  it("trata parâmetro vazio como ausente e ignora os desconhecidos", () => {
    expect(search("categoria=gpu&texto=&offset=&limite=500")).toEqual({
      ok: true,
      value: { categoria: "gpu" },
    });
  });

  it("exige categoria válida", () => {
    expect(search("texto=rtx")).toEqual({ ok: false, error: "informe a categoria" });
    expect(search("categoria=")).toEqual({ ok: false, error: "informe a categoria" });
    expect(search("categoria=geladeira")).toEqual({ ok: false, error: "categoria inválida" });
  });

  it("recusa a categoria do braço do monitor: ele entra pelo suporte, nunca pela busca", () => {
    expect(search("categoria=monitor_arm")).toEqual({ ok: false, error: "categoria inválida" });
  });

  it("limita o texto a 80 caracteres", () => {
    const ok = search(`categoria=gpu&texto=${"a".repeat(MAX_SEARCH_QUERY_LENGTH)}`);
    expect(ok.ok).toBe(true);
    const long = search(`categoria=gpu&texto=${"a".repeat(MAX_SEARCH_QUERY_LENGTH + 1)}`);
    expect(long).toEqual({ ok: false, error: expect.stringContaining("80 caracteres") });
  });

  it("recusa offset que não é inteiro de 0 a 999999", () => {
    for (const offset of ["-1", "1.5", "abc", "1e3", "1000000"]) {
      expect(search(`categoria=gpu&offset=${offset}`).ok).toBe(false);
    }
    expect(search("categoria=gpu&offset=0")).toEqual({
      ok: true,
      value: { categoria: "gpu", offset: 0 },
    });
  });
});

describe("query de peças por id", () => {
  it("separa por vírgula e mantém a ordem", () => {
    expect(productIds("ids=b,a,c")).toEqual({ ok: true, value: ["b", "a", "c"] });
  });

  it("exige ao menos um id", () => {
    expect(productIds("")).toEqual({ ok: false, error: "informe os ids das peças" });
    expect(productIds("ids=")).toEqual({ ok: false, error: "informe os ids das peças" });
  });

  it("recusa id inválido e mais de 30 ids", () => {
    expect(productIds("ids=a,,b").ok).toBe(false);
    expect(productIds("ids=a,B").ok).toBe(false);
    const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`).join(",");
    expect(productIds(`ids=${ids(MAX_PRODUCT_IDS_PER_REQUEST)}`).ok).toBe(true);
    expect(productIds(`ids=${ids(MAX_PRODUCT_IDS_PER_REQUEST + 1)}`)).toEqual({
      ok: false,
      error: "peça no máximo 30 ids por vez",
    });
  });
});

describe("peça pública", () => {
  it("leva só os campos públicos", () => {
    const product: Product = {
      id: "luminaria",
      categoria: "lamp",
      nome: "Luminária",
      marca: "Genérica",
      specs: { watts: 9 },
      modelo_3d_id: "lamp_desk",
      params_3d: { cor: "#ffffff" },
      fonte: "manual",
    };
    const result = toPublicProduct(product);
    expect(result).toEqual({
      id: "luminaria",
      categoria: "lamp",
      nome: "Luminária",
      marca: "Genérica",
      specs: { watts: 9 },
      modelo_3d_id: "lamp_desk",
      params_3d: { cor: "#ffffff" },
      nome_grupo: "Luminária",
    });
    expect(PublicProductSchema.parse(result)).toEqual(result);
  });
});

describe("query da busca, casos de borda", () => {
  it.each(["GPU", "Gpu", "gpu ", "pc", "extra", "__proto__", "toString"])(
    "recusa a categoria %j",
    (categoria) => {
      expect(search(`categoria=${encodeURIComponent(categoria)}`)).toEqual({
        ok: false,
        error: "categoria inválida",
      });
    },
  );

  it("conta caracteres do texto já decodificado", () => {
    const accents = "é".repeat(MAX_SEARCH_QUERY_LENGTH);
    expect(search(`categoria=gpu&texto=${encodeURIComponent(accents)}`)).toEqual({
      ok: true,
      value: { categoria: "gpu", texto: accents },
    });
    const long = search(`categoria=gpu&texto=${encodeURIComponent(`${accents}x`)}`);
    expect(long.ok).toBe(false);
  });

  it.each(["-1", "-0", "1.5", "1.0", "+1", " 1", "0x10", "1e3", "Infinity", "NaN", "1000000", "99999999999999999999"])(
    "recusa offset %j",
    (offset) => {
      expect(search(`categoria=gpu&offset=${encodeURIComponent(offset)}`)).toEqual({
        ok: false,
        error: "offset inválido: use um número inteiro a partir de 0",
      });
    },
  );

  it("aceita offset no limite e com zeros à esquerda", () => {
    expect(search("categoria=gpu&offset=999999")).toEqual({
      ok: true,
      value: { categoria: "gpu", offset: 999999 },
    });
    expect(search("categoria=gpu&offset=007")).toEqual({
      ok: true,
      value: { categoria: "gpu", offset: 7 },
    });
  });

  it("parâmetro repetido: vale o primeiro", () => {
    expect(search("categoria=gpu&categoria=geladeira")).toEqual({
      ok: true,
      value: { categoria: "gpu" },
    });
  });

  it("a mensagem de erro não ecoa o que veio na query", () => {
    const result = search("categoria=%3Cscript%3E");
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("script");
  });
});

describe("query de peças por id, casos de borda", () => {
  const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`);

  it("31 ids são recusados, mesmo que alguns se repitam", () => {
    expect(productIds(`ids=${ids(31).join(",")}`).ok).toBe(false);
    expect(productIds(`ids=${Array(31).fill("a").join(",")}`).ok).toBe(false);
  });

  it("repetidos passam adiante na ordem pedida (o repositório tira a repetição)", () => {
    expect(productIds("ids=b,a,b")).toEqual({ ok: true, value: ["b", "a", "b"] });
  });

  it("tira espaços em volta de cada id", () => {
    expect(productIds("ids=a,%20b%20,c")).toEqual({ ok: true, value: ["a", "b", "c"] });
  });

  it.each(["a,,b", "a,b,", ",a", ",", "a, ,b"])("recusa vazio entre vírgulas em %j", (raw) => {
    expect(productIds(`ids=${encodeURIComponent(raw)}`).ok).toBe(false);
  });

  it.each(["A", "a b", "-a", "_a", "../a", "a/b", "ação", "a".repeat(65)])(
    "recusa o id inválido %j",
    (id) => {
      const result = productIds(`ids=ok,${encodeURIComponent(id)}`);
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toContain("../");
    },
  );

  it("aceita id de 64 caracteres e UUID importado", () => {
    const long = "a".repeat(64);
    const uuid = "0f8fad5b-d9cb-469f-a165-70867728950e";
    expect(productIds(`ids=${long},${uuid}`)).toEqual({ ok: true, value: [long, uuid] });
  });
});

describe("peça pública, casos de borda", () => {
  it("o schema do navegador descarta campos extras como fonte", () => {
    const parsed = PublicProductSchema.parse({
      id: "luminaria",
      categoria: "lamp",
      nome: "Luminária",
      marca: "Genérica",
      specs: {},
      modelo_3d_id: null,
      params_3d: {},
      fonte: "manual",
    });
    expect(parsed).not.toHaveProperty("fonte");
  });

  it("peça sem modelo 3D passa com modelo_3d_id null", () => {
    const product: Product = {
      id: "sem-modelo",
      categoria: "chair",
      nome: "Cadeira",
      marca: "Genérica",
      specs: {},
      modelo_3d_id: null,
      params_3d: {},
      fonte: "manual",
    };
    expect(PublicProductSchema.parse(toPublicProduct(product)).modelo_3d_id).toBeNull();
  });
});

describe("filtros e ordem da busca", () => {
  it("aceita os chips da categoria e a ordem", () => {
    expect(search("categoria=monitor&filtros=ultrawide,curvo&ordem=tamanho")).toEqual({
      ok: true,
      value: { categoria: "monitor", filtros: ["ultrawide", "curvo"], ordem: "tamanho" },
    });
    expect(search("categoria=pc_case&filtros=malha,branco&ordem=relevancia")).toEqual({
      ok: true,
      value: { categoria: "pc_case", filtros: ["malha", "branco"], ordem: "relevancia" },
    });
    expect(search("categoria=monitor&filtros=&ordem=")).toEqual({ ok: true, value: { categoria: "monitor" } });
  });

  it("recusa chip de outra categoria, desconhecido ou malformado", () => {
    expect(search("categoria=monitor&filtros=malha")).toEqual({
      ok: false,
      error: "filtro desconhecido nesta categoria: malha",
    });
    expect(search("categoria=gpu&filtros=curvo")).toEqual({
      ok: false,
      error: "filtro desconhecido nesta categoria: curvo",
    });
    expect(search("categoria=monitor&filtros=curvo,")).toMatchObject({ ok: false });
    expect(search("categoria=monitor&filtros=Curvo")).toMatchObject({ ok: false });
    expect(search(`categoria=monitor&filtros=${"x".repeat(30)}`)).toMatchObject({ ok: false });
    const many = Array.from({ length: 13 }, () => "curvo").join(",");
    expect(search(`categoria=monitor&filtros=${many}`)).toEqual({
      ok: false,
      error: "use no máximo 12 filtros",
    });
  });

  it("recusa ordem desconhecida ou que a categoria não oferece", () => {
    expect(search("categoria=monitor&ordem=preco")).toEqual({
      ok: false,
      error: "ordem inválida: use relevancia ou tamanho",
    });
    expect(search("categoria=pc_case&ordem=tamanho")).toEqual({
      ok: false,
      error: "ordem indisponível nesta categoria: tamanho",
    });
  });

  it("monta a mesma URL para a mesma busca: chips na ordem da tela e sem a ordem padrão", () => {
    const params = (query: Parameters<typeof catalogSearchParams>[0]) => catalogSearchParams(query).toString();
    expect(params({ categoria: "gpu", texto: "rtx 4070", offset: 20 })).toBe(
      "categoria=gpu&texto=rtx+4070&offset=20",
    );
    expect(params({ categoria: "monitor", filtros: ["curvo", "ultrawide", "curvo"], ordem: "tamanho" })).toBe(
      "categoria=monitor&filtros=ultrawide%2Ccurvo&ordem=tamanho",
    );
    expect(params({ categoria: "monitor", filtros: [], ordem: "relevancia" })).toBe("categoria=monitor");
    const roundTrip = search(params({ categoria: "monitor", texto: "27 4k", filtros: ["qhd", "curvo"] }));
    expect(roundTrip).toEqual({
      ok: true,
      value: { categoria: "monitor", texto: "27 4k", filtros: ["curvo", "qhd"] },
    });
  });
});
