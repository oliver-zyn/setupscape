import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import { MAX_SEARCH_QUERY_LENGTH, parseSearchParams } from "@/lib/catalog/api";
import { MAX_SEARCH_TEXT_LENGTH } from "@/lib/catalog/repository";
import { SceneEditError } from "@/lib/scene/edit";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SLOT_IDS } from "@/lib/scene/slots";
import { CatalogRequestError } from "@/store/catalog-client";
import { searchCategoriesForSlot } from "./categories";
import { colorInputValue, normalizeHexColor, originalItemColor } from "./colors";
import { catalogErrorMessage, editErrorMessage, isAbortError } from "./errors";
import { extraReplacementNotice, firstFreeExtraCategory, sceneExtras } from "./extras";
import { sceneProductIds } from "./scene-products";
import { appendPage, describeResults, normalizeSearchText, searchKey } from "./search";

function product(id: string, categoria: CategoryId, extra: Partial<PublicProduct> = {}): PublicProduct {
  return {
    id,
    categoria,
    nome: id,
    marca: "Genérica",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    ...extra,
  };
}

function sceneWith(itens: Scene["itens"]): Scene {
  return { ...createEmptyScene(), itens };
}

describe("categorias da busca por slot", () => {
  it("um slot comum tem uma categoria; o PC escolhe só o gabinete", () => {
    expect(searchCategoriesForSlot("pc")).toEqual(["pc_case"]);
    expect(searchCategoriesForSlot("monitor")).toEqual(["monitor"]);
    expect(searchCategoriesForSlot("teclado")).toEqual(["keyboard"]);
    expect(searchCategoriesForSlot("mouse")).toEqual(["mouse"]);
    expect(searchCategoriesForSlot("cadeira")).toEqual(["chair"]);
  });

  it("os extras têm uma aba por categoria", () => {
    expect(searchCategoriesForSlot("extra")).toEqual(["headset", "lamp", "plant", "poster"]);
  });
});

describe("aviso de substituição dos extras", () => {
  it("luminária e headset dividem a mesa", () => {
    const extras = [{ produtoId: "fone", categoria: "headset" as const, nome: "Fone X" }];
    expect(extraReplacementNotice("lamp", extras)).toBe(
      'Escolher uma luminária substitui o headset "Fone X": headset e luminária dividem a mesa.',
    );
  });

  it("a mesma categoria também troca, e sem nome o aviso fica sem aspas", () => {
    const extras = [{ produtoId: "planta", categoria: "plant" as const }];
    expect(extraReplacementNotice("plant", extras)).toBe(
      "Escolher uma planta substitui a planta: só cabe uma planta no chão.",
    );
  });

  it("sem aviso quando a superfície está livre ou a categoria é desconhecida", () => {
    const extras = [
      { produtoId: "lum", categoria: "lamp" as const, nome: "Lum" },
      { produtoId: "sumiu" },
    ];
    expect(extraReplacementNotice("poster", extras)).toBeNull();
    expect(extraReplacementNotice("plant", extras)).toBeNull();
    expect(extraReplacementNotice("poster", [])).toBeNull();
  });

  it("abre a busca na primeira categoria com superfície livre", () => {
    const tabs = ["headset", "lamp", "plant", "poster"] as const;
    expect(firstFreeExtraCategory(tabs, [])).toBe("headset");
    expect(firstFreeExtraCategory(tabs, [{ produtoId: "l", categoria: "lamp" }])).toBe("plant");
    const full = [
      { produtoId: "l", categoria: "lamp" as const },
      { produtoId: "p", categoria: "plant" as const },
      { produtoId: "q", categoria: "poster" as const },
    ];
    expect(firstFreeExtraCategory(tabs, full)).toBe("headset");
  });

  it("monta os extras da cena com o que o cache sabe", () => {
    const scene = sceneWith([
      { slot: "teclado", produto_id: "teclado" },
      { slot: "extra", produto_id: "lum" },
      { slot: "extra", produto_id: "sumiu" },
    ]);
    const products = new Map([["lum", product("lum", "lamp", { nome: "Luminária" })]]);
    expect(sceneExtras(scene, products)).toEqual([
      { produtoId: "lum", categoria: "lamp", nome: "Luminária" },
      { produtoId: "sumiu", categoria: undefined, nome: undefined },
    ]);
  });
});

describe("ids das peças da cena", () => {
  it("itens e peças do PC, sem repetir", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        produto_id: "gabinete",
        config: { cpu: "cpu", gpu: "gpu", armazenamento: ["ssd", "ssd", "hd"], fonte: "fonte" },
      },
      { slot: "monitor", produto_id: "tela", orientacao: "paisagem" }, { slot: "monitor", produto_id: "tela", orientacao: "paisagem" },
      { slot: "extra", produto_id: "lum" },
    ]);
    expect(sceneProductIds(scene)).toEqual([
      "gabinete",
      "cpu",
      "gpu",
      "ssd",
      "hd",
      "fonte",
      "tela",
      "lum",
    ]);
    expect(sceneProductIds(createEmptyScene())).toEqual([]);
  });
});

describe("cores", () => {
  it("normaliza para #rrggbb minúsculo e recusa o resto", () => {
    expect(normalizeHexColor("#ABCDEF")).toBe("#abcdef");
    expect(normalizeHexColor(" #fA0 ")).toBe("#ffaa00");
    expect(normalizeHexColor("abcdef")).toBeNull();
    expect(normalizeHexColor("#12345")).toBeNull();
    expect(normalizeHexColor("red")).toBeNull();
  });

  it("cor original: a do produto, senão a da categoria", () => {
    expect(originalItemColor(product("t", "keyboard", { params_3d: { cor: "#F1F1F1" } }))).toBe(
      "#f1f1f1",
    );
    expect(originalItemColor(product("c", "chair"))).toBe("#e76f51");
    expect(originalItemColor(undefined)).toBe("#8a8d93");
  });

  it("o campo de cor mostra a escolhida ou a original", () => {
    expect(colorInputValue("#C0392B", "#1e1f24")).toBe("#c0392b");
    expect(colorInputValue(null, "#1e1f24")).toBe("#1e1f24");
    expect(colorInputValue(null, "invalida")).toBe("#8a8d93");
  });
});

describe("busca", () => {
  it("um só limite de texto, de 80 caracteres", () => {
    expect(MAX_SEARCH_TEXT_LENGTH).toBe(80);
    expect(MAX_SEARCH_QUERY_LENGTH).toBe(MAX_SEARCH_TEXT_LENGTH);
    expect(normalizeSearchText("a".repeat(100))).toHaveLength(80);
  });

  it("textos equivalentes dão a mesma chave", () => {
    expect(normalizeSearchText("  rtx   4070 ")).toBe("rtx 4070");
    expect(searchKey("gpu", "rtx 4070")).toBe(searchKey("gpu", " rtx  4070"));
    expect(searchKey("gpu", "rtx")).not.toBe(searchKey("cpu", "rtx"));
  });

  it("a página seguinte entra sem repetir peças", () => {
    const merged = appendPage([product("a", "mouse"), product("b", "mouse")], [
      product("b", "mouse"),
      product("c", "mouse"),
    ]);
    expect(merged.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("descreve os resultados", () => {
    expect(describeResults(0, 0)).toBe("Nenhum resultado encontrado.");
    expect(describeResults(1, 1)).toBe("1 resultado encontrado.");
    expect(describeResults(12, 12)).toBe("12 resultados encontrados.");
    expect(describeResults(20, 1523)).toBe("Mostrando 20 de 1.523 resultados.");
  });
});

describe("mensagens de erro", () => {
  it("erro do catálogo vira frase; cancelamento não é erro", () => {
    const abort = new DOMException("cancelado", "AbortError");
    expect(catalogErrorMessage(abort, "buscar as peças")).toBeNull();
    expect(
      catalogErrorMessage(new CatalogRequestError("sem conexão com o catálogo"), "buscar as peças"),
    ).toBe("Não foi possível buscar as peças: sem conexão com o catálogo.");
    expect(catalogErrorMessage(new Error("x"), "buscar as peças")).toBe(
      "Não foi possível buscar as peças: o catálogo não respondeu como esperado.",
    );
  });

  it("SceneEditError vira mensagem amigável; outro erro segue adiante", () => {
    expect(editErrorMessage(new SceneEditError("escolha o gabinete antes de configurar o PC"))).toBe(
      "Escolha o gabinete antes de configurar o PC.",
    );
    const bug = new TypeError("bug");
    expect(() => editErrorMessage(bug)).toThrow(bug);
  });
});

describe("categorias da busca por slot: casos de borda", () => {
  it("todo slot tem ao menos uma categoria e nenhuma se repete entre slots", () => {
    const all = SLOT_IDS.flatMap((slot) => searchCategoriesForSlot(slot));
    for (const slot of SLOT_IDS) {
      expect(searchCategoriesForSlot(slot).length, slot).toBeGreaterThan(0);
    }
    expect(new Set(all).size).toBe(all.length);
  });

  it("as peças internas do PC não aparecem em nenhuma busca de slot", () => {
    const all = new Set(SLOT_IDS.flatMap((slot) => searchCategoriesForSlot(slot)));
    const internas = CATEGORY_IDS.filter((id) => CATEGORIES[id].pcConfigKey !== undefined);
    expect(internas).toEqual(["cpu", "gpu", "ram", "storage", "psu"]);
    for (const categoria of internas) expect(all.has(categoria), categoria).toBe(false);
    // O braço do monitor e a fita de LED (categorias escondidas) também ficam
    // fora: entram pelo suporte do monitor e pelo painel da cena.
    expect(all.has("monitor_arm")).toBe(false);
    expect(all.has("led_strip")).toBe(false);
    expect(all.has("wall_shelf")).toBe(false);
    expect(all.has("hex_panel")).toBe(false);
    expect(all.size).toBe(CATEGORY_IDS.length - internas.length - 4);
  });

  it("cada categoria devolvida é do próprio slot", () => {
    for (const slot of SLOT_IDS) {
      for (const categoria of searchCategoriesForSlot(slot)) {
        expect(CATEGORIES[categoria].slot).toBe(slot);
      }
    }
  });
});

describe("aviso de substituição dos extras: casos de borda", () => {
  it("mesa ocupada por luminária e escolha de headset", () => {
    const extras = [{ produtoId: "lum", categoria: "lamp" as const, nome: "Lum Pro" }];
    expect(extraReplacementNotice("headset", extras)).toBe(
      'Escolher um headset substitui a luminária "Lum Pro": headset e luminária dividem a mesa.',
    );
  });

  it("superfície livre: os outros extras estão no chão e na parede", () => {
    const extras = [
      { produtoId: "planta", categoria: "plant" as const, nome: "Costela" },
      { produtoId: "poster", categoria: "poster" as const, nome: "Mapa" },
    ];
    expect(extraReplacementNotice("headset", extras)).toBeNull();
    expect(extraReplacementNotice("lamp", extras)).toBeNull();
  });

  it("mesmo produto: o aviso fala da peça que já está lá, pela categoria", () => {
    const extras = [{ produtoId: "lum", categoria: "lamp" as const, nome: "Lum Pro" }];
    expect(extraReplacementNotice("lamp", extras)).toBe(
      'Escolher uma luminária substitui a luminária "Lum Pro": headset e luminária dividem a mesa.',
    );
  });

  it("pôster usa artigo masculino e a regra da parede", () => {
    const extras = [{ produtoId: "p", categoria: "poster" as const, nome: "Mapa" }];
    expect(extraReplacementNotice("poster", extras)).toBe(
      'Escolher um pôster substitui o pôster "Mapa": só cabe um pôster na parede.',
    );
  });

  it("nome vazio fica sem aspas", () => {
    const extras = [{ produtoId: "h", categoria: "headset" as const, nome: "" }];
    expect(extraReplacementNotice("lamp", extras)).toBe(
      "Escolher uma luminária substitui o headset: headset e luminária dividem a mesa.",
    );
  });

  it("ignora extra desconhecido antes do que ocupa a superfície", () => {
    const extras = [
      { produtoId: "sumiu" },
      { produtoId: "h", categoria: "headset" as const, nome: "Fone" },
    ];
    expect(extraReplacementNotice("lamp", extras)).toBe(
      'Escolher uma luminária substitui o headset "Fone": headset e luminária dividem a mesa.',
    );
  });

  it("peça de categoria que não é extra não ocupa superfície", () => {
    const extras = [{ produtoId: "tela", categoria: "monitor" as const, nome: "Tela" }];
    expect(extraReplacementNotice("lamp", extras)).toBeNull();
    expect(extraReplacementNotice("plant", extras)).toBeNull();
  });
});

describe("primeira categoria livre dos extras", () => {
  const tabs = ["headset", "lamp", "plant", "poster"] as const;

  it("com 0 extras abre na primeira aba", () => {
    expect(firstFreeExtraCategory(tabs, [])).toBe("headset");
  });

  it("com 1 extra pula as abas da superfície ocupada", () => {
    const one = (categoria: CategoryId) => [{ produtoId: "x", categoria }];
    expect(firstFreeExtraCategory(tabs, one("headset"))).toBe("plant");
    expect(firstFreeExtraCategory(tabs, one("plant"))).toBe("headset");
    expect(firstFreeExtraCategory(tabs, one("poster"))).toBe("headset");
  });

  it("com 2 extras vai para a única superfície livre", () => {
    expect(
      firstFreeExtraCategory(tabs, [
        { produtoId: "h", categoria: "headset" },
        { produtoId: "p", categoria: "plant" },
      ]),
    ).toBe("poster");
    expect(
      firstFreeExtraCategory(tabs, [
        { produtoId: "l", categoria: "lamp" },
        { produtoId: "q", categoria: "poster" },
      ]),
    ).toBe("plant");
    expect(
      firstFreeExtraCategory(tabs, [
        { produtoId: "p", categoria: "plant" },
        { produtoId: "q", categoria: "poster" },
      ]),
    ).toBe("headset");
  });

  it("com 3 extras (tudo ocupado) volta para a primeira aba", () => {
    const full = [
      { produtoId: "h", categoria: "headset" as const },
      { produtoId: "p", categoria: "plant" as const },
      { produtoId: "q", categoria: "poster" as const },
    ];
    expect(firstFreeExtraCategory(tabs, full)).toBe("headset");
  });

  it("categorias desconhecidas não ocupam superfície", () => {
    expect(firstFreeExtraCategory(tabs, [{ produtoId: "sumiu" }])).toBe("headset");
    expect(
      firstFreeExtraCategory(tabs, [
        { produtoId: "sumiu" },
        { produtoId: "tela", categoria: "monitor" },
        { produtoId: "l", categoria: "lamp" },
      ]),
    ).toBe("plant");
  });

  it("respeita a ordem das abas recebidas e lista vazia não tem aba", () => {
    const order = ["poster", "plant"] as const;
    expect(firstFreeExtraCategory(order, [])).toBe("poster");
    expect(firstFreeExtraCategory(order, [{ produtoId: "q", categoria: "poster" }])).toBe("plant");
    expect(firstFreeExtraCategory([], [])).toBeUndefined();
  });
});

describe("extras da cena: casos de borda", () => {
  it("cena sem extras não tem extras", () => {
    expect(sceneExtras(createEmptyScene(), new Map())).toEqual([]);
    const scene = sceneWith([{ slot: "cadeira", produto_id: "cadeira" }]);
    expect(sceneExtras(scene, new Map([["cadeira", product("cadeira", "chair")]]))).toEqual([]);
  });
});

describe("ids das peças da cena: casos de borda", () => {
  it("cena vazia não tem peças", () => {
    expect(sceneProductIds(createEmptyScene())).toEqual([]);
  });

  it("PC sem config entra só com o gabinete", () => {
    const scene = sceneWith([{ slot: "pc", produto_id: "gabinete", config: {} }]);
    expect(sceneProductIds(scene)).toEqual(["gabinete"]);
  });

  it("inclui a RAM e cada armazenamento uma vez só, na ordem em que aparecem", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        produto_id: "gabinete",
        config: { ram: "ram", armazenamento: ["ssd", "hd", "ssd", "ssd"] },
      },
    ]);
    expect(sceneProductIds(scene)).toEqual(["gabinete", "ram", "ssd", "hd"]);
  });

  it("não duplica o mesmo id em itens diferentes", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete", config: { cpu: "x", gpu: "x" } },
      { slot: "extra", produto_id: "lum" },
      { slot: "extra", produto_id: "lum" },
      { slot: "monitor", produto_id: "x", orientacao: "paisagem" },
    ]);
    expect(sceneProductIds(scene)).toEqual(["gabinete", "x", "lum"]);
  });

  it("a cor do PC não é peça", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete", config: { cor: "#ffffff", fonte: "fonte" } },
    ]);
    expect(sceneProductIds(scene)).toEqual(["gabinete", "fonte"]);
  });
});

describe("cores: casos de borda", () => {
  it("aceita maiúsculas e #abc curto", () => {
    expect(normalizeHexColor("#ABC")).toBe("#aabbcc");
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");
    expect(normalizeHexColor("#AbCdEf")).toBe("#abcdef");
    expect(normalizeHexColor("\t#123456\n")).toBe("#123456");
  });

  it("recusa formatos inválidos", () => {
    const invalid = ["", " ", "#", "#ab", "#abcd", "#1234567", "#ggg", "#gggggg", "# abc"];
    for (const value of [...invalid, "0xabcdef", "rgb(0,0,0)"]) {
      expect(normalizeHexColor(value), JSON.stringify(value)).toBeNull();
    }
  });

  it("o resultado sempre passa no formato que a cena guarda", () => {
    for (const value of ["#ABC", "#abcdef", " #FfFfFf "]) {
      expect(normalizeHexColor(value)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("campo de cor: escolhida inválida cai na original; original curta é expandida", () => {
    expect(colorInputValue("#FFF", "#1e1f24")).toBe("#ffffff");
    expect(colorInputValue("vermelho", "#1E1F24")).toBe("#1e1f24");
    expect(colorInputValue(null, "#ABC")).toBe("#aabbcc");
    expect(colorInputValue("", "")).toBe("#8a8d93");
    expect(colorInputValue(null, "invalida")).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("cor original: cor inválida do produto cai na cor da categoria", () => {
    expect(originalItemColor(product("t", "keyboard", { params_3d: { cor: "azul" } }))).toBe(
      CATEGORIES.keyboard.boxColor,
    );
    expect(originalItemColor(product("t", "lamp", { params_3d: { cor: "#FFF" } }))).toBe("#ffffff");
  });
});

describe("busca: casos de borda", () => {
  it("só espaços vira texto vazio", () => {
    expect(normalizeSearchText("")).toBe("");
    expect(normalizeSearchText("     ")).toBe("");
    expect(normalizeSearchText("\t\n  ")).toBe("");
  });

  it("junta espaços, tabs e quebras de linha no meio", () => {
    expect(normalizeSearchText("\tlogitech\n\n g pro  x ")).toBe("logitech g pro x");
  });

  it("81 caracteres viram 80, e 80 ficam como estão", () => {
    const oitenta = "a".repeat(80);
    expect(normalizeSearchText(`${oitenta}b`)).toBe(oitenta);
    expect(normalizeSearchText(oitenta)).toBe(oitenta);
    expect(normalizeSearchText("a".repeat(79))).toHaveLength(79);
  });

  it("o texto normalizado sempre passa no limite da API", () => {
    const textos = ["a".repeat(81), " ".repeat(10) + "b".repeat(200), `${"c ".repeat(60)}`, "   "];
    for (const texto of textos) {
      const normalized = normalizeSearchText(texto);
      expect(normalized.length).toBeLessThanOrEqual(MAX_SEARCH_QUERY_LENGTH);
      const params = new URLSearchParams({ categoria: "gpu", texto: normalized });
      expect(parseSearchParams(params).ok, JSON.stringify(texto)).toBe(true);
    }
  });

  it("a chave muda com a categoria e não muda com espaços nas pontas", () => {
    expect(searchKey("mouse", "")).toBe(searchKey("mouse", "   "));
    expect(searchKey("mouse", "")).not.toBe(searchKey("keyboard", ""));
    expect(searchKey("mouse", "g pro")).not.toBe(searchKey("mouse", "gpro"));
  });

  it("páginas seguidas por offset entram na ordem, sem perder nem repetir", () => {
    const catalog = Array.from({ length: 45 }, (_, index) => product(`p${index}`, "gpu"));
    let list: PublicProduct[] = [];
    for (let offset = 0; offset < catalog.length; offset += 20) {
      list = appendPage(list, catalog.slice(offset, offset + 20));
      expect(list).toHaveLength(Math.min(offset + 20, catalog.length));
    }
    expect(list.map((item) => item.id)).toEqual(catalog.map((item) => item.id));
  });

  it("se o catálogo andou e a página repete peças, elas entram uma vez só", () => {
    const first = ["a", "b", "c"].map((id) => product(id, "mouse"));
    const next = ["b", "c", "d", "e"].map((id) => product(id, "mouse"));
    const merged = appendPage(first, next);
    expect(merged.map((item) => item.id)).toEqual(["a", "b", "c", "d", "e"]);
    // O offset do pedido seguinte é o tamanho da lista já sem repetidos.
    expect(merged).toHaveLength(5);
  });

  it("página vazia ou lista vazia; não altera as listas recebidas", () => {
    const current = [product("a", "mouse")];
    const page = [product("b", "mouse")];
    expect(appendPage(current, []).map((item) => item.id)).toEqual(["a"]);
    expect(appendPage([], page).map((item) => item.id)).toEqual(["b"]);
    expect(appendPage(current, [product("a", "mouse")]).map((item) => item.id)).toEqual(["a"]);
    appendPage(current, page);
    expect(current.map((item) => item.id)).toEqual(["a"]);
    expect(page.map((item) => item.id)).toEqual(["b"]);
  });

  it("descreve 0, 1, parte e todas, com plural certo", () => {
    expect(describeResults(0, 0)).toBe("Nenhum resultado encontrado.");
    expect(describeResults(1, 1)).toBe("1 resultado encontrado.");
    expect(describeResults(2, 2)).toBe("2 resultados encontrados.");
    expect(describeResults(20, 34)).toBe("Mostrando 20 de 34 resultados.");
    expect(describeResults(1, 34)).toBe("Mostrando 1 de 34 resultados.");
    expect(describeResults(34, 34)).toBe("34 resultados encontrados.");
    expect(describeResults(1523, 1523)).toBe("1.523 resultados encontrados.");
  });

  it("lista maior que o total (catálogo encolheu) conta como todas", () => {
    expect(describeResults(40, 34)).toBe("34 resultados encontrados.");
  });
});

describe("mensagens de erro: casos de borda", () => {
  it("qualquer coisa com name AbortError é cancelamento", () => {
    expect(isAbortError(new DOMException("x", "AbortError"))).toBe(true);
    expect(isAbortError({ name: "AbortError" })).toBe(true);
    const error = new Error("cancelado");
    error.name = "AbortError";
    expect(catalogErrorMessage(error, "buscar as peças")).toBeNull();
    expect(isAbortError(new DOMException("x", "TimeoutError"))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError("AbortError")).toBe(false);
  });

  it("a mensagem do CatalogRequestError entra no texto com um ponto só", () => {
    expect(
      catalogErrorMessage(
        new CatalogRequestError("o catálogo respondeu com erro 500"),
        "carregar mais peças",
      ),
    ).toBe("Não foi possível carregar mais peças: o catálogo respondeu com erro 500.");
    const withPeriod = new CatalogRequestError("resposta inesperada.");
    expect(catalogErrorMessage(withPeriod, "buscar as peças")).toBe(
      "Não foi possível buscar as peças: resposta inesperada.",
    );
    expect(catalogErrorMessage(new CatalogRequestError("fora do ar!"), "buscar as peças")).toBe(
      "Não foi possível buscar as peças: fora do ar.",
    );
  });

  it("erro genérico não vaza a mensagem interna", () => {
    const errors = [new TypeError("x is undefined"), "falhou", null, undefined, { status: 500 }];
    for (const error of errors) {
      expect(catalogErrorMessage(error, "buscar as peças")).toBe(
        "Não foi possível buscar as peças: o catálogo não respondeu como esperado.",
      );
    }
  });

  it("editErrorMessage: maiúscula, um ponto só, sem espaços nas pontas", () => {
    expect(editErrorMessage(new SceneEditError("já tem 3 extras."))).toBe("Já tem 3 extras.");
    expect(editErrorMessage(new SceneEditError("  sem gabinete  "))).toBe("Sem gabinete.");
  });

  it("editErrorMessage: qualquer outro valor lançado segue adiante sem mudar", () => {
    const error = new Error("falha");
    expect(() => editErrorMessage(error)).toThrow(error);
    expect(() => editErrorMessage(new CatalogRequestError("x"))).toThrow(CatalogRequestError);
    expect(() => editErrorMessage("texto")).toThrow("texto");
  });
});
