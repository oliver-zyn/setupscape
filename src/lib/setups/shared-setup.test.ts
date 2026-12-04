import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryId } from "../catalog/categories";
import { createMemoryCatalogRepository } from "../catalog/memory-repository";
import type { Product } from "../catalog/product";
import { buildPartsList } from "../parts/parts-list";
import { createEmptyScene, type Scene } from "../scene/schema";
import { ANONYMOUS_SETUP_TTL_MS } from "./expiration";
import { createFileSetupRepository } from "./file-repository";
import type { SetupRepository } from "./repository";
import { loadBaseScene, loadSharedSetup, withoutUnavailableParts } from "./shared-setup";

const START = new Date("2026-12-04T12:00:00.000Z");

function product(id: string, categoria: CategoryId): Product {
  return {
    id,
    categoria,
    nome: `Peça ${id}`,
    marca: "Genérica",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    fonte: "manual",
  };
}

const catalog = createMemoryCatalogRepository([
  product("gabinete-a", "pc_case"),
  product("gpu-a", "gpu"),
  product("ssd-a", "storage"),
  product("monitor-a", "monitor"),
  product("planta-a", "plant"),
]);

const FULL_SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    {
      slot: "pc",
      produto_id: "gabinete-a",
      config: { gpu: "gpu-a", cpu: "cpu-que-saiu", armazenamento: ["ssd-a", "ssd-a"] },
    },
    { slot: "monitor", produto_id: "monitor-a", quantidade: 2 },
    { slot: "extra", produto_id: "planta-a" },
    { slot: "extra", produto_id: "poster-que-saiu" },
  ],
};

let dir: string;
let clock: Date;
let setups: SetupRepository;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-shared-setup-"));
  clock = START;
  setups = createFileSetupRepository({ dir, now: () => clock, logger: { warn: vi.fn() } });
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadSharedSetup", () => {
  it("traz o setup e as peças da cena só com os campos públicos", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const data = await loadSharedSetup(setup.slug, { setups, catalog });
    expect(data?.setup).toEqual(setup);
    expect(data?.products.map((p) => p.id)).toEqual([
      "gabinete-a",
      "gpu-a",
      "ssd-a",
      "monitor-a",
      "planta-a",
    ]);
    for (const item of data?.products ?? []) {
      expect(Object.keys(item).sort()).toEqual(
        ["categoria", "id", "marca", "modelo_3d_id", "nome", "nome_grupo", "params_3d", "specs"].sort(),
      );
    }
  });

  it("separa os ids que o catálogo não tem mais", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: "usuario-1" });
    const data = await loadSharedSetup(setup.slug, { setups, catalog });
    expect(data?.missingProductIds).toEqual(["cpu-que-saiu", "poster-que-saiu"]);
  });

  it("setup sem peças: nada pedido ao catálogo além da lista vazia", async () => {
    const { setup } = await setups.create({ cena: createEmptyScene(), dono_id: null });
    const getByIds = vi.fn(catalog.getByIds);
    const data = await loadSharedSetup(setup.slug, { setups, catalog: { getByIds } });
    expect(data?.products).toEqual([]);
    expect(data?.missingProductIds).toEqual([]);
    expect(getByIds).toHaveBeenCalledWith([]);
  });

  it("setup sem dono expirado: null, sem abrir o catálogo", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    const getByIds = vi.fn(catalog.getByIds);
    expect(await loadSharedSetup(setup.slug, { setups, catalog: { getByIds } })).toBeNull();
    expect(getByIds).not.toHaveBeenCalled();
  });

  it("um instante antes de expirar ainda abre", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS - 1);
    expect(await loadSharedSetup(setup.slug, { setups, catalog })).not.toBeNull();
  });

  it("slug inexistente ou inválido: null", async () => {
    expect(await loadSharedSetup("Zz9zZ9zZ9z", { setups, catalog })).toBeNull();
    expect(await loadSharedSetup("../../etc", { setups, catalog })).toBeNull();
  });
});

describe("withoutUnavailableParts", () => {
  it("tira as linhas sem peça e os grupos que ficam vazios", async () => {
    const products = new Map(
      (await catalog.getByIds(["gabinete-a", "gpu-a", "ssd-a"])).map((p) => [p.id, p]),
    );
    const scene: Scene = {
      ...FULL_SCENE,
      itens: [
        FULL_SCENE.itens[0]!,
        { slot: "extra", produto_id: "poster-que-saiu" },
      ],
    };
    const groups = withoutUnavailableParts(buildPartsList(scene, (id) => products.get(id)));
    expect(groups.map((group) => group.id)).toEqual(["pc"]);
    expect(groups[0]?.lines.map((line) => line.key)).toEqual([
      "pc",
      "pc:gpu",
      "pc:armazenamento:ssd-a",
    ]);
    expect(groups[0]?.lines.every((line) => line.status === "ready")).toBe(true);
  });
});

describe("loadBaseScene", () => {
  it("sem ?base: cena vazia, sem abrir os setups", async () => {
    const getSetups = vi.fn(() => setups);
    expect(await loadBaseScene(undefined, getSetups)).toEqual({
      status: "none",
      scene: createEmptyScene(),
    });
    expect(await loadBaseScene("", getSetups)).toMatchObject({ status: "none" });
    expect(getSetups).not.toHaveBeenCalled();
  });

  it("com o slug de um setup que existe: a cena dele, para editar como cópia", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: "usuario-1" });
    expect(await loadBaseScene(setup.slug, () => setups)).toEqual({
      status: "copied",
      slug: setup.slug,
      scene: setup.cena,
    });
  });

  it("parâmetro repetido: vale o primeiro", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const result = await loadBaseScene([setup.slug, "Zz9zZ9zZ9z"], () => setups);
    expect(result).toMatchObject({ status: "copied", slug: setup.slug });
  });

  it("slug expirado ou inexistente: cena vazia com aviso", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadBaseScene(setup.slug, () => setups)).toEqual({
      status: "missing",
      scene: createEmptyScene(),
    });
    expect(await loadBaseScene("Zz9zZ9zZ9z", () => setups)).toMatchObject({ status: "missing" });
  });

  it("slug fora do formato: aviso, sem abrir os setups", async () => {
    const getSetups = vi.fn(() => setups);
    expect(await loadBaseScene("<script>", getSetups)).toMatchObject({ status: "missing" });
    expect(getSetups).not.toHaveBeenCalled();
  });
});

describe("loadBaseScene: bordas do ?base", () => {
  it.each([
    ["com espaço", " Zz9zZ9zZ9z"],
    ["curto", "abc"],
    ["caminho", "../setups.json"],
    ["com busca", "Zz9zZ9zZ9z?x=1"],
    ["um a mais", "Zz9zZ9zZ9z0"],
  ])("slug inválido (%s): aviso, sem abrir os setups", async (_, value) => {
    const getSetups = vi.fn(() => setups);
    expect(await loadBaseScene(value, getSetups)).toEqual({
      status: "missing",
      scene: createEmptyScene(),
    });
    expect(getSetups).not.toHaveBeenCalled();
  });

  it("parâmetro repetido com o primeiro inválido: aviso, mesmo com um válido depois", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    expect(await loadBaseScene(["nao-e-slug", setup.slug], () => setups)).toMatchObject({
      status: "missing",
    });
    expect(await loadBaseScene([], () => setups)).toMatchObject({ status: "none" });
  });

  it("setup sem dono: copia até 1 ms antes de expirar; no instante de expira_em, aviso", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS - 1);
    expect(await loadBaseScene(setup.slug, () => setups)).toMatchObject({ status: "copied" });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadBaseScene(setup.slug, () => setups)).toMatchObject({ status: "missing" });
  });

  it("setup com dono: copia mesmo anos depois", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: "usuario-1" });
    clock = new Date(START.getTime() + 500 * ANONYMOUS_SETUP_TTL_MS);
    expect(await loadBaseScene(setup.slug, () => setups)).toMatchObject({
      status: "copied",
      slug: setup.slug,
    });
  });

  it("a cena é cópia: mexer nela não muda o setup guardado nem a próxima cópia", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const first = await loadBaseScene(setup.slug, () => setups);
    if (first.status !== "copied") throw new Error(`esperava a cópia: ${first.status}`);
    first.scene.itens.length = 0;
    first.scene.quarto.cor_parede = "#000000";

    const second = await loadBaseScene(setup.slug, () => setups);
    expect(second.scene).not.toBe(first.scene);
    expect(second.scene).toEqual(FULL_SCENE);
    expect((await setups.getBySlug(setup.slug))?.cena).toEqual(FULL_SCENE);
  });

  it("cena vazia nova a cada chamada (sem ?base ou com aviso): nunca o mesmo objeto", async () => {
    const a = await loadBaseScene(undefined, () => setups);
    const b = await loadBaseScene("abc", () => setups);
    a.scene.itens.push({ slot: "extra", produto_id: "planta-a" });
    expect(b.scene.itens).toEqual([]);
    expect((await loadBaseScene(undefined, () => setups)).scene.itens).toEqual([]);
  });
});
