import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { createMemoryCatalogRepository } from "@/lib/catalog/memory-repository";
import type { Product } from "@/lib/catalog/product";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { ANONYMOUS_SETUP_TTL_MS } from "@/lib/setups/expiration";
import { createFileSetupRepository } from "@/lib/setups/file-repository";
import type { SetupRepository } from "@/lib/setups/repository";
import type { PublicSetup } from "@/lib/setups/setup";
import { SITE_DESCRIPTION } from "@/lib/site";
import { fakeJpeg } from "@/test/jpeg";
import { CARD_WORDMARK } from "./card-style";
import { CARD_LINK_PREFIX } from "./layout";
import { SHARED_SETUP_TITLE } from "./metadata";
import {
  loadOgCardContent,
  MAX_OG_PARTS,
  OG_GENERIC_HEADLINE,
  OG_GENERIC_LINK_PREFIX,
} from "./og-card";
import { toOgText } from "./og-text";

/**
 * A marca é a primeira palavra do nome, como na base ("Lian Li O11..."): o
 * card mostra o nome curto (marca + série + chip) e assim ele fica igual ao
 * nome dado aqui.
 */
function product(id: string, categoria: CategoryId, nome: string): Product {
  return {
    id,
    categoria,
    nome,
    marca: nome.trim().split(/\s+/u)[0] || "Marca",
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
  product("gpu-sem-glifos", "gpu", "显卡 ✨"),
]);

const SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    { slot: "pc", produto_id: "gabinete", config: { gpu: "gpu", cpu: "cpu", ram: "ram" } },
    { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
    { slot: "teclado", produto_id: "teclado" },
    { slot: "mouse", produto_id: "mouse" },
  ],
};

function setup(cena: Scene): PublicSetup {
  return {
    slug: "Ab3dE9xYz1",
    titulo: null,
    cena,
    expira_em: null,
    criado_em: "2026-12-04T12:00:00.000Z",
    atualizado_em: "2026-12-04T12:00:00.000Z",
  };
}

const found = (cena: Scene) => ({ getBySlug: vi.fn(async () => setup(cena)) });

describe("loadOgCardContent", () => {
  it("traz até 4 peças principais, com texto que a fonte desenha", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(SCENE), catalog }));
    expect(MAX_OG_PARTS).toBe(4);
    expect(content).toEqual({
      kind: "setup",
      title: null,
      parts: [
        { label: "Processador", group: "pc", name: "Ryzen 7 7800X3D" },
        { label: "Placa de vídeo", group: "pc", name: "GeForce RTX 4070" },
        { label: "Monitor", group: "monitor", name: "Monitor de 27″ com ção" },
        { label: "Teclado", group: "perifericos", name: "Teclado mecânico" },
      ],
      image: null,
    });
  });

  it("traz o título do setup limpo para a fonte; só com glifos fora dela, fica sem título", async () => {
    const titled = (titulo: string) => ({
      getBySlug: vi.fn(async () => ({ ...setup(SCENE), titulo })),
    });
    const load = (titulo: string) =>
      loadOgCardContent("Ab3dE9xYz1", () => ({ setups: titled(titulo), catalog }));
    expect(await load("Meu canto ✨ noturno")).toMatchObject({ kind: "setup", title: "Meu canto noturno" });
    expect(await load("Estação ção")).toMatchObject({ title: "Estação ção" });
    expect(await load("🎮🎮")).toMatchObject({ kind: "setup", title: null });
  });

  it("limpa o nome que tem caractere fora da fonte", async () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [{ slot: "pc", produto_id: "gabinete", config: { ram: "ram" } }],
    };
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(scene), catalog }));
    expect(content).toEqual({
      kind: "setup",
      title: null,
      parts: [
        { label: "Gabinete", group: "pc", name: "Lian Li O11 Dynamic" },
        { label: "Memória RAM", group: "pc", name: "TEAMGROUP T-Force DELTA RGB" },
      ],
      image: null,
    });
  });

  it("setup sem peças no catálogo ainda é um setup, sem linhas", async () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [{ slot: "cadeira", produto_id: "cadeira-que-saiu" }],
    };
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(scene), catalog }));
    expect(content).toEqual({ kind: "setup", title: null, parts: [], image: null });
  });

  it("setup inexistente ou expirado dá a imagem genérica", async () => {
    const setups = { getBySlug: vi.fn(async () => null) };
    expect(await loadOgCardContent("Ab3dE9xYz1", () => ({ setups, catalog }))).toEqual({ kind: "generic" });
  });

  it("erro ao ler os dados também dá a imagem genérica, sem lançar", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const setups = {
      getBySlug: vi.fn(async (): Promise<PublicSetup | null> => {
        throw new Error("disco cheio");
      }),
    };
    expect(await loadOgCardContent("Ab3dE9xYz1", () => ({ setups, catalog }))).toEqual({ kind: "generic" });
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
    expect((await loadOgCardContent(saved.slug, () => ({ setups, catalog }))).kind).toBe("setup");
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadOgCardContent(saved.slug, () => ({ setups, catalog }))).toEqual({ kind: "generic" });
  });

  it("setup com conta não expira: a prévia continua com as peças", async () => {
    const { setup: saved } = await setups.create({ cena: SCENE, dono_id: "usuario-1" });
    clock = new Date(START.getTime() + 365 * 24 * 60 * 60 * 1000);
    const content = await loadOgCardContent(saved.slug, () => ({ setups, catalog }));
    expect(content.kind).toBe("setup");
    if (content.kind === "setup") expect(content.parts).toHaveLength(MAX_OG_PARTS);
  });

  it.each(["Zz9zZ9zZ9z", "../../etc", "<script>", "", "a".repeat(5000)])(
    "slug inexistente ou inválido (%#) dá a imagem genérica",
    async (slug) => {
      expect(await loadOgCardContent(slug, () => ({ setups, catalog }))).toEqual({ kind: "generic" });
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
    expect(await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(SCENE), catalog: failing }))).toEqual({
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
    await expect(loadOgCardContent("Ab3dE9xYz1", () => ({ setups: sync, catalog }))).resolves.toEqual({
      kind: "generic",
    });
    await expect(
      loadOgCardContent("Ab3dE9xYz1", () => ({ setups: rejectsString, catalog })),
    ).resolves.toEqual({ kind: "generic" });
  });

  it("nunca passa de 4 peças, mesmo com a cena cheia", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({
      setups: found({
        ...SCENE,
        itens: [
          ...SCENE.itens,
          { slot: "extra", produto_id: "gabinete" },
          { slot: "cadeira", produto_id: "mouse" },
        ],
      }),
      catalog,
    }));
    expect(content.kind === "setup" && content.parts.length).toBe(MAX_OG_PARTS);
  });
});

describe("loadOgCardContent: nomes e repositórios", () => {
  it("pula a peça cujo nome some na limpeza e põe a próxima no lugar", async () => {
    const scene: Scene = {
      ...SCENE,
      itens: SCENE.itens.map((item) =>
        item.slot === "pc" ? { ...item, config: { ...item.config, gpu: "gpu-sem-glifos" } } : item,
      ),
    };
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(scene), catalog }));
    expect(content.kind === "setup" && content.parts.map((part) => part.label)).toEqual([
      "Processador",
      "Monitor",
      "Teclado",
      "Mouse",
    ]);
  });

  it("falha ao abrir os repositórios também dá a imagem genérica", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const content = await loadOgCardContent("Ab3dE9xYz1", () => {
      throw new Error("DATA_DIR inválida");
    });
    expect(content).toEqual({ kind: "generic" });
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});

describe("textos fixos da imagem Open Graph", () => {
  it("passam por toOgText sem mudar: as fontes da imagem desenham todos", () => {
    const fixed = [
      CARD_WORDMARK.text,
      // Os começos do rodapé terminam em espaço, que o toOgText tira.
      CARD_LINK_PREFIX.trim(),
      OG_GENERIC_LINK_PREFIX.trim(),
      SHARED_SETUP_TITLE,
      OG_GENERIC_HEADLINE,
      SITE_DESCRIPTION,
      ...Object.values(CATEGORIES).map((category) => category.label),
    ];
    for (const text of fixed) expect(toOgText(text)).toBe(text);
  });
});

describe("loadOgCardContent: nomes vazios, limite e getDeps", () => {
  let error: MockInstance<typeof console.error>;
  beforeEach(() => {
    error = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    error.mockRestore();
  });

  const odd = createMemoryCatalogRepository([
    product("gabinete", "pc_case", "Lian Li O11 Dynamic"),
    product("gpu-vazia", "gpu", "显卡 ✨"),
    product("cpu-espacos", "cpu", "   \t  "),
    product("ram", "ram", "Corsair Vengeance 32GB"),
    product("fonte", "psu", "Corsair RM850x"),
    product("ssd", "storage", "Samsung 990 Pro 2TB"),
    product("monitor", "monitor", "LG UltraGear 27"),
    product("monitor-vazio", "monitor", "显示器 ✨"),
    product("teclado-vazio", "keyboard", "⌨️"),
    product("mouse", "mouse", "Logitech G Pro"),
    product("cadeira", "chair", "Cadeira gamer"),
  ]);

  function sceneWith(overrides: { gpu?: string; cpu?: string; monitor?: string; quantidade?: 1 | 2; teclado?: string }): Scene {
    return {
      ...createEmptyScene(),
      itens: [
        {
          slot: "pc",
          produto_id: "gabinete",
          config: {
            ...(overrides.gpu ? { gpu: overrides.gpu } : {}),
            ...(overrides.cpu ? { cpu: overrides.cpu } : {}),
            ram: "ram",
            armazenamento: ["ssd"],
            fonte: "fonte",
          },
        },
        ...(overrides.monitor
          ? Array.from({ length: overrides.quantidade ?? 1 }, () => ({
              slot: "monitor" as const,
              produto_id: overrides.monitor ?? "",
              orientacao: "paisagem" as const,
            }))
          : []),
        ...(overrides.teclado ? [{ slot: "teclado" as const, produto_id: overrides.teclado }] : []),
        { slot: "mouse", produto_id: "mouse" },
        { slot: "cadeira", produto_id: "cadeira" },
      ],
    };
  }

  const load = (scene: Scene) => loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(scene), catalog: odd }));

  it("pula vários nomes que viram vazio (só glifos fora da fonte ou só espaços) e completa com as próximas", async () => {
    const content = await load(
      sceneWith({ gpu: "gpu-vazia", cpu: "cpu-espacos", monitor: "monitor", teclado: "teclado-vazio" }),
    );
    expect(content).toEqual({
      kind: "setup",
      title: null,
      parts: [
        { label: "Gabinete", group: "pc", name: "Lian Li O11 Dynamic" },
        { label: "Monitor", group: "monitor", name: "LG UltraGear 27" },
        { label: "Mouse", group: "perifericos", name: "Logitech G Pro" },
        { label: "Cadeira", group: "cadeira", name: "Cadeira gamer" },
      ],
      image: null,
    });
  });

  it("nenhuma linha sai com nome ou rótulo vazio, e nunca passam de 4", async () => {
    const scenes = [
      sceneWith({ gpu: "gpu-vazia", cpu: "cpu-espacos", monitor: "monitor-vazio", teclado: "teclado-vazio" }),
      sceneWith({ gpu: "gpu-vazia", monitor: "monitor", quantidade: 2 }),
      sceneWith({ cpu: "cpu-espacos" }),
      sceneWith({}),
    ];
    for (const scene of scenes) {
      const content = await load(scene);
      expect(content.kind).toBe("setup");
      if (content.kind !== "setup") continue;
      expect(content.parts.length).toBeLessThanOrEqual(MAX_OG_PARTS);
      for (const part of content.parts) {
        expect(part.label.trim()).not.toBe("");
        expect(part.name.trim()).not.toBe("");
        expect(toOgText(part.name)).toBe(part.name);
      }
    }
  });

  it("com todas as peças sem nome desenhável, é um setup sem linhas", async () => {
    const only = createMemoryCatalogRepository([
      product("gpu-vazia", "gpu", "显卡"),
      product("monitor-vazio", "monitor", "✨"),
    ]);
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [
        { slot: "pc", produto_id: "gpu-vazia", config: { gpu: "gpu-vazia" } },
        { slot: "monitor", produto_id: "monitor-vazio", orientacao: "paisagem" },
      ],
    };
    expect(await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(scene), catalog: only }))).toEqual({
      kind: "setup",
      title: null,
      parts: [],
      image: null,
    });
  });

  it("monitor repetido cujo nome some na limpeza também é pulado (não sobra só \"2×\")", async () => {
    const content = await load(sceneWith({ monitor: "monitor-vazio", quantidade: 2 }));
    expect(content.kind === "setup" && content.parts.map((part) => part.label)).toEqual([
      "Gabinete",
      "Memória RAM",
      "Mouse",
      "Cadeira",
    ]);
  });

  it("monitor repetido com nome desenhável mantém o \"2×\" na frente", async () => {
    const content = await load(sceneWith({ monitor: "monitor", quantidade: 2 }));
    expect(content.kind === "setup" && content.parts.find((part) => part.label === "Monitor")).toEqual({
      label: "Monitor",
      group: "monitor",
      name: "2× LG UltraGear 27",
    });
  });

  it.each([
    ["Error", () => new Error("DATA_DIR inválida")],
    ["texto", () => "falhou"],
    ["undefined", () => undefined],
  ])("getDeps que lança (%s) dá a imagem genérica e registra uma vez", async (_, make) => {
    const content = await loadOgCardContent("Ab3dE9xYz1", () => {
      throw make();
    });
    expect(content).toEqual({ kind: "generic" });
    expect(error).toHaveBeenCalledOnce();
  });

  it("abre os repositórios uma vez por imagem, só quando ela é pedida", async () => {
    const getDeps = vi.fn(() => ({ setups: found(SCENE), catalog }));
    const pending = loadOgCardContent("Ab3dE9xYz1", getDeps);
    expect(getDeps).toHaveBeenCalledOnce();
    await pending;
    expect(getDeps).toHaveBeenCalledOnce();
  });
});

describe("loadOgCardContent: título com HTML, emoji e acentos combinados", () => {
  const load = (titulo: string) =>
    loadOgCardContent("Ab3dE9xYz1", () => ({
      setups: { getBySlug: vi.fn(async () => ({ ...setup(SCENE), titulo })) },
      catalog,
    }));

  it("HTML chega à imagem como texto, igual ao que a pessoa digitou (o JSX escapa)", async () => {
    const html = `<script>alert("x")</script> & <b>oi</b>`;
    expect(await load(html)).toMatchObject({ kind: "setup", title: html });
  });

  it("acento combinado vira a letra acentuada que a fonte tem; emoji sai sem deixar espaço duplo", async () => {
    expect(await load("Cafe\u0301 🎮 da noite ça\u0303o")).toMatchObject({
      kind: "setup",
      title: "Café da noite ção",
    });
  });

  it("título no limite (60 caracteres) cabe inteiro, sem reticências", async () => {
    const max = "á".repeat(60);
    expect(await load(max)).toMatchObject({ title: max });
  });
});

describe("loadOgCardContent: a imagem da cena", () => {
  let warn: MockInstance<typeof console.warn>;
  let error: MockInstance<typeof console.error>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    error = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    warn.mockRestore();
    error.mockRestore();
  });

  const withImages = (get: (slug: string) => Promise<Uint8Array | null>) => () => ({
    setups: found(SCENE),
    catalog,
    images: { get: vi.fn(get) },
  });

  it("traz a imagem guardada do setup, pelo slug dele", async () => {
    const image = fakeJpeg();
    const deps = withImages(async () => image);
    const content = await loadOgCardContent("Ab3dE9xYz1", deps);
    expect(content.kind === "setup" && content.image).toEqual(image);
  });

  it("sem imagem guardada, ou sem o repositório de imagens, a prévia sai sem ela", async () => {
    const none = await loadOgCardContent("Ab3dE9xYz1", withImages(async () => null));
    expect(none.kind === "setup" && none.image).toBeNull();
    const noStore = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(SCENE), catalog }));
    expect(noStore.kind === "setup" && noStore.image).toBeNull();
  });

  it("imagem guardada que não passa na conferência fica de fora, com aviso", async () => {
    const content = await loadOgCardContent(
      "Ab3dE9xYz1",
      withImages(async () => new TextEncoder().encode("<svg onload=alert(1)>")),
    );
    expect(content).toMatchObject({ kind: "setup", image: null });
    expect(content.kind === "setup" && content.parts.length).toBe(MAX_OG_PARTS);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("erro ao ler a imagem não derruba a prévia: sai com as peças e sem imagem", async () => {
    const content = await loadOgCardContent(
      "Ab3dE9xYz1",
      withImages(async () => {
        throw new Error("disco fora do ar");
      }),
    );
    expect(content).toMatchObject({ kind: "setup", image: null });
    expect(error).toHaveBeenCalledOnce();
  });

  it("setup expirado ou inexistente nem procura a imagem", async () => {
    const get = vi.fn(async () => fakeJpeg());
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({
      setups: { getBySlug: vi.fn(async () => null) },
      catalog,
      images: { get },
    }));
    expect(content).toEqual({ kind: "generic" });
    expect(get).not.toHaveBeenCalled();
  });
});
