import { describe, expect, it, vi } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { createEmptyScene } from "@/lib/scene/schema";
import { CatalogRequestError, loadProducts, searchCatalog } from "./catalog-client";
import { createSceneStore } from "./scene-store";

function product(id: string, categoria: CategoryId): PublicProduct {
  return {
    id,
    categoria,
    nome: id,
    marca: "Genérica",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

describe("busca no catálogo", () => {
  it("monta a URL, valida a resposta e guarda as peças no cache", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn(async () =>
      jsonResponse({ produtos: [product("rtx-4070", "gpu")], total: 1, limite: 20, offset: 0 }),
    );
    const result = await searchCatalog(store, { categoria: "gpu", texto: "rtx 4070", offset: 20 }, { fetch });
    expect(fetch).toHaveBeenCalledWith(
      "/api/catalog/search?categoria=gpu&texto=rtx+4070&offset=20",
      expect.anything(),
    );
    expect(result.total).toBe(1);
    expect(store.getState().products.get("rtx-4070")?.categoria).toBe("gpu");
  });

  it("erro da API vira CatalogRequestError com a mensagem dela", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn(async () => jsonResponse({ erro: "categoria inválida" }, 400));
    await expect(searchCatalog(store, { categoria: "gpu" }, { fetch })).rejects.toThrow(
      new CatalogRequestError("categoria inválida"),
    );
  });

  it("resposta fora do formato vira CatalogRequestError", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn(async () => jsonResponse({ produtos: "tudo" }));
    await expect(searchCatalog(store, { categoria: "gpu" }, { fetch })).rejects.toThrow(
      CatalogRequestError,
    );
  });
});

describe("peças por id", () => {
  it("busca só as que faltam, em lotes de 30, e devolve na ordem pedida", async () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().rememberProducts([product("ja-visto", "lamp")]);
    const ids = Array.from({ length: 31 }, (_, i) => `p${i}`);
    const fetch = vi.fn(async (url: string) => {
      const requested = new URL(url, "http://localhost").searchParams.get("ids")?.split(",") ?? [];
      return jsonResponse({
        produtos: requested.filter((id) => id !== "p5").map((id) => product(id, "gpu")),
      });
    });

    const result = await loadProducts(store, ["ja-visto", ...ids, "p0"], { fetch });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]?.[0]).not.toContain("ja-visto");
    expect(result.map((p) => p.id)).toEqual(["ja-visto", ...ids.filter((id) => id !== "p5")]);

    await loadProducts(store, ["p0", "p1"], { fetch });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

type FakeFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** fetch falso que responde às peças pedidas, menos as de `absent`. */
function productsFetch(absent: readonly string[] = []) {
  return vi.fn<FakeFetch>(async (url) => {
    const requested = new URL(url, "http://localhost").searchParams.get("ids")?.split(",") ?? [];
    return jsonResponse({
      produtos: requested.filter((id) => !absent.includes(id)).map((id) => product(id, "gpu")),
    });
  });
}

const requestedIds = (fetch: ReturnType<typeof productsFetch>) =>
  fetch.mock.calls.map(
    ([url]) => new URL(url, "http://localhost").searchParams.get("ids")?.split(",") ?? [],
  );

const idList = (count: number, prefix = "p") =>
  Array.from({ length: count }, (_, i) => `${prefix}${i}`);

describe("busca no catálogo, casos de borda", () => {
  it("não manda texto vazio nem offset 0, e repassa o signal", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn<FakeFetch>(async () =>
      jsonResponse({ produtos: [], total: 0, limite: 20, offset: 0 }),
    );
    const controller = new AbortController();
    await searchCatalog(
      store,
      { categoria: "lamp", texto: "", offset: 0 },
      { fetch, signal: controller.signal },
    );
    expect(fetch).toHaveBeenCalledWith("/api/catalog/search?categoria=lamp", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  });

  it("busca sem peças não avisa os ouvintes do store", async () => {
    const store = createSceneStore(createEmptyScene());
    const listener = vi.fn();
    store.subscribe(listener);
    const fetch = vi.fn(async () => jsonResponse({ produtos: [], total: 0, limite: 20, offset: 0 }));
    await searchCatalog(store, { categoria: "lamp" }, { fetch });
    expect(listener).not.toHaveBeenCalled();
  });

  it("descarta campos que não são públicos antes de guardar no cache", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn(async () =>
      jsonResponse({
        produtos: [{ ...product("rtx", "gpu"), fonte: "manual" }],
        total: 1,
        limite: 20,
        offset: 0,
      }),
    );
    await searchCatalog(store, { categoria: "gpu" }, { fetch });
    expect(store.getState().products.get("rtx")).not.toHaveProperty("fonte");
  });
});

describe("respostas inválidas da API", () => {
  const cases: [string, () => Response, string | null][] = [
    ["200 com HTML", () => new Response("<html>oi</html>", { status: 200 }), "resposta inesperada do catálogo"],
    ["200 com corpo vazio", () => new Response(null, { status: 200 }), "resposta inesperada do catálogo"],
    ["200 com null", () => jsonResponse(null), "resposta inesperada do catálogo"],
    ["200 sem produtos", () => jsonResponse({ total: 0, limite: 20, offset: 0 }), "resposta inesperada do catálogo"],
    [
      "200 com total negativo",
      () => jsonResponse({ produtos: [], total: -1, limite: 20, offset: 0 }),
      "resposta inesperada do catálogo",
    ],
    [
      "200 com peça de categoria desconhecida",
      () =>
        jsonResponse({
          produtos: [{ ...product("x", "gpu"), categoria: "geladeira" }],
          total: 1,
          limite: 20,
          offset: 0,
        }),
      "resposta inesperada do catálogo",
    ],
    [
      "200 com id de peça fora do formato",
      () =>
        jsonResponse({ produtos: [product("Fora Do Formato", "gpu")], total: 1, limite: 20, offset: 0 }),
      "resposta inesperada do catálogo",
    ],
    ["500 com HTML", () => new Response("<h1>erro</h1>", { status: 500 }), "o catálogo respondeu com erro 500"],
    ["502 sem corpo", () => new Response(null, { status: 502 }), "o catálogo respondeu com erro 502"],
    ["400 com erro que não é texto", () => jsonResponse({ erro: 42 }, 400), "o catálogo respondeu com erro 400"],
    ["500 com a mensagem da API", () => jsonResponse({ erro: "catálogo indisponível no momento" }, 500), "catálogo indisponível no momento"],
  ];

  it.each(cases)("%s vira CatalogRequestError sem mexer no cache", async (_name, respond, message) => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn(async () => respond());
    const error = await searchCatalog(store, { categoria: "gpu" }, { fetch }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CatalogRequestError);
    if (message) expect((error as Error).message).toBe(message);
    expect(store.getState().products.size).toBe(0);
  });

  it("loadProducts também valida a resposta", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn(async () => jsonResponse({ produtos: [{ id: "a" }] }));
    await expect(loadProducts(store, ["a"], { fetch })).rejects.toThrow(CatalogRequestError);
    expect(store.getState().products.size).toBe(0);
  });
});

describe("peças por id, casos de borda", () => {
  it("lista vazia ou tudo no cache não chama a API e mantém a ordem pedida", async () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().rememberProducts([product("a", "lamp"), product("b", "plant")]);
    const fetch = productsFetch();
    expect(await loadProducts(store, [], { fetch })).toEqual([]);
    expect((await loadProducts(store, ["b", "a", "b"], { fetch })).map((p) => p.id)).toEqual([
      "b",
      "a",
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [1, [1]],
    [30, [30]],
    [31, [30, 1]],
    [60, [30, 30]],
    [61, [30, 30, 1]],
  ])("%i peças faltando vão em lotes de %j", async (count, sizes) => {
    const store = createSceneStore(createEmptyScene());
    const fetch = productsFetch();
    const ids = idList(count);
    const result = await loadProducts(store, ids, { fetch });
    expect(requestedIds(fetch).map((batch) => batch.length)).toEqual(sizes);
    expect(requestedIds(fetch).flat()).toEqual(ids);
    expect(result.map((p) => p.id)).toEqual(ids);
  });

  it("repetidos vão uma vez só e não contam duas vezes no lote", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = productsFetch();
    const ids = idList(30);
    const result = await loadProducts(store, [...ids, ...ids, "p0"], { fetch });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(requestedIds(fetch)[0]).toEqual(ids);
    expect(result.map((p) => p.id)).toEqual(ids);
  });

  it("intercala cache e API mantendo a ordem pedida", async () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().rememberProducts([product("c", "lamp")]);
    const fetch = productsFetch(["sumiu"]);
    const result = await loadProducts(store, ["b", "c", "sumiu", "a"], { fetch });
    expect(requestedIds(fetch)).toEqual([["b", "sumiu", "a"]]);
    expect(result.map((p) => p.id)).toEqual(["b", "c", "a"]);
  });

  it("falha no segundo lote: lança CatalogRequestError e guarda o primeiro", async () => {
    const store = createSceneStore(createEmptyScene());
    const ok = productsFetch();
    const fetch = vi.fn<FakeFetch>(async (url, init) =>
      ok.mock.calls.length === 0
        ? ok(url, init)
        : jsonResponse({ erro: "catálogo indisponível no momento" }, 500),
    );
    const ids = idList(45);
    await expect(loadProducts(store, ids, { fetch })).rejects.toThrow(
      new CatalogRequestError("catálogo indisponível no momento"),
    );
    expect([...store.getState().products.keys()]).toEqual(ids.slice(0, 30));
  });

  it("repassa o signal em todos os lotes", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = productsFetch();
    const controller = new AbortController();
    await loadProducts(store, idList(31), { fetch, signal: controller.signal });
    for (const [, init] of fetch.mock.calls) expect(init?.signal).toBe(controller.signal);
  });
});

describe("peças por id, memória entre chamadas", () => {
  it("id que o catálogo não devolveu não é pedido de novo", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = productsFetch(["sumiu"]);
    expect((await loadProducts(store, ["a", "sumiu"], { fetch })).map((p) => p.id)).toEqual(["a"]);
    expect((await loadProducts(store, ["sumiu", "b"], { fetch })).map((p) => p.id)).toEqual(["b"]);
    expect(requestedIds(fetch)).toEqual([["a", "sumiu"], ["b"]]);
  });

  it("cada store tem a sua memória", async () => {
    const fetch = productsFetch(["sumiu"]);
    await loadProducts(createSceneStore(createEmptyScene()), ["sumiu"], { fetch });
    await loadProducts(createSceneStore(createEmptyScene()), ["sumiu"], { fetch });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("chamadas em paralelo não se juntam: cancelar uma não afeta a outra", async () => {
    const store = createSceneStore(createEmptyScene());
    const ok = productsFetch();
    const fetch = vi.fn<FakeFetch>(async (url, init) => {
      init?.signal?.throwIfAborted();
      return ok(url, init);
    });
    const controller = new AbortController();
    controller.abort();
    const [first, second] = await Promise.allSettled([
      loadProducts(store, ["a", "b"], { fetch, signal: controller.signal }),
      loadProducts(store, ["a", "b"], { fetch }),
    ]);
    expect(first.status).toBe("rejected");
    expect(first.status === "rejected" && (first.reason as Error).name).toBe("AbortError");
    expect(second).toEqual({ status: "fulfilled", value: [product("a", "gpu"), product("b", "gpu")] });
  });

  it("depois de uma falha, o id pode ser pedido de novo", async () => {
    const store = createSceneStore(createEmptyScene());
    const failing = vi.fn<FakeFetch>(async () => jsonResponse({ erro: "fora do ar" }, 500));
    await expect(loadProducts(store, ["a"], { fetch: failing })).rejects.toThrow(
      CatalogRequestError,
    );

    const fetch = productsFetch();
    expect((await loadProducts(store, ["a"], { fetch })).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("falhas do fetch", () => {
  it("falha de rede vira CatalogRequestError curta", async () => {
    const store = createSceneStore(createEmptyScene());
    const fetch = vi.fn<FakeFetch>(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(searchCatalog(store, { categoria: "gpu" }, { fetch })).rejects.toThrow(
      new CatalogRequestError("sem conexão com o catálogo"),
    );
    await expect(loadProducts(store, ["a"], { fetch })).rejects.toThrow(CatalogRequestError);
  });

  it("cancelamento passa como está", async () => {
    const store = createSceneStore(createEmptyScene());
    const controller = new AbortController();
    controller.abort();
    const fetch = vi.fn<FakeFetch>(async (_url, init) => {
      init?.signal?.throwIfAborted();
      return jsonResponse({ produtos: [], total: 0, limite: 20, offset: 0 });
    });
    const error = await searchCatalog(store, { categoria: "gpu" }, { fetch, signal: controller.signal }).catch(
      (e: unknown) => e,
    );
    expect(error).not.toBeInstanceOf(CatalogRequestError);
    expect((error as Error).name).toBe("AbortError");
  });

  it("cancelamento ao ler o corpo também passa como está", async () => {
    const store = createSceneStore(createEmptyScene());
    const abort = new DOMException("cancelado", "AbortError");
    const response = jsonResponse({ produtos: [] });
    vi.spyOn(response, "json").mockRejectedValue(abort);
    const fetch = vi.fn<FakeFetch>(async () => response);
    await expect(loadProducts(store, ["a"], { fetch })).rejects.toBe(abort);
  });
});
