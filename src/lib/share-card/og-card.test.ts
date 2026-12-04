import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { CategoryId } from "@/lib/catalog/categories";
import { createMemoryCatalogRepository } from "@/lib/catalog/memory-repository";
import type { Product } from "@/lib/catalog/product";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { ANONYMOUS_SETUP_TTL_MS } from "@/lib/setups/expiration";
import { createFileSetupRepository } from "@/lib/setups/file-repository";
import type { SetupRepository } from "@/lib/setups/repository";
import type { PublicSetup } from "@/lib/setups/setup";
import { loadOgCardContent, MAX_OG_PARTS } from "./og-card";

function product(id: string, categoria: CategoryId, nome: string): Product {
  return {
    id,
    categoria,
    nome,
    marca: "Marca",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    fonte: "manual",
  };
}

const catalog = createMemoryCatalogRepository([
  product("gabinete", "pc_case", "Lian Li O11 Dynamic"),
  product("gpu", "gpu", "GeForce RTX 4070"),
  product("cpu", "cpu", "Ryzen 7 7800X3D"),
  product("ram", "ram", "TEAMGROUP T-Force DELTAα RGB 32GB"),
  product("monitor", "monitor", "Monitor de 27″ com ção"),
  product("teclado", "keyboard", "Teclado mecânico"),
  product("mouse", "mouse", "Mouse sem fio"),
]);

const SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    { slot: "pc", produto_id: "gabinete", config: { gpu: "gpu", cpu: "cpu", ram: "ram" } },
    { slot: "monitor", produto_id: "monitor", quantidade: 1 },
    { slot: "teclado", produto_id: "teclado" },
    { slot: "mouse", produto_id: "mouse" },
  ],
};

function setup(cena: Scene): PublicSetup {
  return {
    slug: "Ab3dE9xYz1",
    cena,
    expira_em: null,
    criado_em: "2026-12-04T12:00:00.000Z",
    atualizado_em: "2026-12-04T12:00:00.000Z",
  };
}

const found = (cena: Scene) => ({ getBySlug: vi.fn(async () => setup(cena)) });

describe("loadOgCardContent", () => {
  it("traz até 4 peças principais, com texto que a fonte desenha", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", { setups: found(SCENE), catalog });
    expect(MAX_OG_PARTS).toBe(4);
    expect(content).toEqual({
      kind: "setup",
      parts: [
        { label: "Placa de vídeo", name: "GeForce RTX 4070" },
        { label: "Processador", name: "Ryzen 7 7800X3D" },
        { label: "Monitor", name: "Monitor de 27″ com ção" },
        { label: "Teclado", name: "Teclado mecânico" },
      ],
    });
  });

  it("limpa o nome que tem caractere fora da fonte", async () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [{ slot: "pc", produto_id: "gabinete", config: { ram: "ram" } }],
    };
    const content = await loadOgCardContent("Ab3dE9xYz1", { setups: found(scene), catalog });
    expect(content).toEqual({
      kind: "setup",
      parts: [
        { label: "Gabinete", name: "Lian Li O11 Dynamic" },
        { label: "Memória RAM", name: "TEAMGROUP T-Force DELTA RGB 32GB" },
      ],
    });
  });

  it("setup sem peças no catálogo ainda é um setup, sem linhas", async () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [{ slot: "cadeira", produto_id: "cadeira-que-saiu" }],
    };
    const content = await loadOgCardContent("Ab3dE9xYz1", { setups: found(scene), catalog });
    expect(content).toEqual({ kind: "setup", parts: [] });
  });

  it("setup inexistente ou expirado dá a imagem genérica", async () => {
    const setups = { getBySlug: vi.fn(async () => null) };
    expect(await loadOgCardContent("Ab3dE9xYz1", { setups, catalog })).toEqual({ kind: "generic" });
  });

  it("erro ao ler os dados também dá a imagem genérica, sem lançar", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const setups = {
      getBySlug: vi.fn(async (): Promise<PublicSetup | null> => {
        throw new Error("disco cheio");
      }),
    };
    expect(await loadOgCardContent("Ab3dE9xYz1", { setups, catalog })).toEqual({ kind: "generic" });
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});

describe("loadOgCardContent com o repositório de arquivo", () => {
  const START = new Date("2026-12-04T12:00:00.000Z");
  let dir: string;
  let clock: Date;
  let setups: SetupRepository;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "setupscape-og-card-"));
    clock = START;
    setups = createFileSetupRepository({ dir, now: () => clock, logger: { warn: vi.fn() } });
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("setup sem conta: mostra as peças até expirar e a imagem genérica depois dos 7 dias", async () => {
    const { setup: saved } = await setups.create({ cena: SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS - 1);
    expect((await loadOgCardContent(saved.slug, { setups, catalog })).kind).toBe("setup");
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadOgCardContent(saved.slug, { setups, catalog })).toEqual({ kind: "generic" });
  });

  it("setup com conta não expira: a prévia continua com as peças", async () => {
    const { setup: saved } = await setups.create({ cena: SCENE, dono_id: "usuario-1" });
    clock = new Date(START.getTime() + 365 * 24 * 60 * 60 * 1000);
    const content = await loadOgCardContent(saved.slug, { setups, catalog });
    expect(content.kind).toBe("setup");
    if (content.kind === "setup") expect(content.parts).toHaveLength(MAX_OG_PARTS);
  });

  it.each(["Zz9zZ9zZ9z", "../../etc", "<script>", "", "a".repeat(5000)])(
    "slug inexistente ou inválido (%#) dá a imagem genérica",
    async (slug) => {
      expect(await loadOgCardContent(slug, { setups, catalog })).toEqual({ kind: "generic" });
    },
  );
});

describe("loadOgCardContent nunca lança", () => {
  let error: MockInstance<typeof console.error>;
  beforeEach(() => {
    error = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    error.mockRestore();
  });

  it("erro do catálogo dá a imagem genérica", async () => {
    const failing = {
      getByIds: vi.fn(async (): Promise<Product[]> => {
        throw new Error("catálogo fora do ar");
      }),
    };
    expect(await loadOgCardContent("Ab3dE9xYz1", { setups: found(SCENE), catalog: failing })).toEqual({
      kind: "generic",
    });
    expect(error).toHaveBeenCalledOnce();
  });

  it("repositório que lança sem ser async, ou rejeita com algo que não é Error, dá a genérica", async () => {
    const sync = {
      getBySlug: (): Promise<PublicSetup | null> => {
        throw new Error("falha síncrona");
      },
    };
    const rejectsString = { getBySlug: (): Promise<PublicSetup | null> => Promise.reject("texto") };
    await expect(loadOgCardContent("Ab3dE9xYz1", { setups: sync, catalog })).resolves.toEqual({
      kind: "generic",
    });
    await expect(
      loadOgCardContent("Ab3dE9xYz1", { setups: rejectsString, catalog }),
    ).resolves.toEqual({ kind: "generic" });
  });

  it("nunca passa de 4 peças, mesmo com a cena cheia", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", {
      setups: found({
        ...SCENE,
        itens: [
          ...SCENE.itens,
          { slot: "extra", produto_id: "gabinete" },
          { slot: "cadeira", produto_id: "mouse" },
        ],
      }),
      catalog,
    });
    expect(content.kind === "setup" && content.parts.length).toBe(MAX_OG_PARTS);
  });
});
