import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { CATEGORIES } from "@/lib/pieces/categories";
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

const SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    { slot: "pc", tamanho: "medio", estilo: "vidro", placa_de_video: { ventoinhas: 3 } },
    { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
    { slot: "teclado", formato: "tkl" },
    { slot: "mouse" },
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
  it("traz até 4 peças principais, com os nomes das opções, que a fonte desenha", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(SCENE) }));
    expect(MAX_OG_PARTS).toBe(4);
    expect(content).toMatchObject({ kind: "setup", title: null, image: null });
    const parts = content.kind === "setup" ? content.parts : [];
    // O gabinete e o monitor antes do mouse.
    expect(parts[0]).toMatchObject({ label: "Gabinete", group: "pc" });
    expect(parts.slice(1)).toEqual([
      { label: "Placa de vídeo", group: "pc", name: "Placa de vídeo preta com 3 ventoinhas" },
      { label: "Monitor", group: "monitor", name: 'Monitor plano de 27" preto' },
      { label: "Teclado", group: "perifericos", name: "Teclado TKL preto" },
    ]);
  });

  it("traz o título do setup limpo para a fonte; só com glifos fora dela, fica sem título", async () => {
    const titled = (titulo: string) => ({
      getBySlug: vi.fn(async () => ({ ...setup(SCENE), titulo })),
    });
    const load = (titulo: string) =>
      loadOgCardContent("Ab3dE9xYz1", () => ({ setups: titled(titulo) }));
    expect(await load("Meu canto ✨ noturno")).toMatchObject({ kind: "setup", title: "Meu canto noturno" });
    expect(await load("Estação ção")).toMatchObject({ title: "Estação ção" });
    expect(await load("🎮🎮")).toMatchObject({ kind: "setup", title: null });
  });

  it("setup sem peças ainda é um setup, sem linhas", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(createEmptyScene()) }));
    expect(content).toEqual({ kind: "setup", title: null, parts: [], image: null });
  });

  it("setup inexistente ou expirado dá a imagem genérica", async () => {
    const setups = { getBySlug: vi.fn(async () => null) };
    expect(await loadOgCardContent("Ab3dE9xYz1", () => ({ setups }))).toEqual({ kind: "generic" });
  });

  it("erro ao ler os dados também dá a imagem genérica, sem lançar", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const setups = {
      getBySlug: vi.fn(async (): Promise<PublicSetup | null> => {
        throw new Error("disco cheio");
      }),
    };
    expect(await loadOgCardContent("Ab3dE9xYz1", () => ({ setups }))).toEqual({ kind: "generic" });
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
    expect((await loadOgCardContent(saved.slug, () => ({ setups }))).kind).toBe("setup");
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadOgCardContent(saved.slug, () => ({ setups }))).toEqual({ kind: "generic" });
  });

  it("setup com conta não expira: a prévia continua com as peças", async () => {
    const { setup: saved } = await setups.create({ cena: SCENE, dono_id: "usuario-1" });
    clock = new Date(START.getTime() + 365 * 24 * 60 * 60 * 1000);
    const content = await loadOgCardContent(saved.slug, () => ({ setups }));
    expect(content.kind).toBe("setup");
    if (content.kind === "setup") expect(content.parts).toHaveLength(MAX_OG_PARTS);
  });

  it.each(["Zz9zZ9zZ9z", "../../etc", "<script>", "", "a".repeat(5000)])(
    "slug inexistente ou inválido (%#) dá a imagem genérica",
    async (slug) => {
      expect(await loadOgCardContent(slug, () => ({ setups }))).toEqual({ kind: "generic" });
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

  it("repositório que lança sem ser async, ou rejeita com algo que não é Error, dá a genérica", async () => {
    const sync = {
      getBySlug: (): Promise<PublicSetup | null> => {
        throw new Error("falha síncrona");
      },
    };
    const rejectsString = { getBySlug: (): Promise<PublicSetup | null> => Promise.reject("texto") };
    await expect(loadOgCardContent("Ab3dE9xYz1", () => ({ setups: sync }))).resolves.toEqual({
      kind: "generic",
    });
    await expect(
      loadOgCardContent("Ab3dE9xYz1", () => ({ setups: rejectsString })),
    ).resolves.toEqual({ kind: "generic" });
  });

  it("nunca passa de 4 peças, mesmo com a cena cheia", async () => {
    const content = await loadOgCardContent("Ab3dE9xYz1", () => ({
      setups: found({
        ...SCENE,
        itens: [
          ...SCENE.itens,
          { slot: "extra", tipo: "planta" },
          { slot: "cadeira", tipo: "gamer" },
        ],
      }),
    }));
    expect(content.kind === "setup" && content.parts.length).toBe(MAX_OG_PARTS);
  });
});

describe("loadOgCardContent: repositórios", () => {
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

describe("loadOgCardContent: getDeps", () => {
  let error: MockInstance<typeof console.error>;
  beforeEach(() => {
    error = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    error.mockRestore();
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
    const getDeps = vi.fn(() => ({ setups: found(SCENE) }));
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
    const noStore = await loadOgCardContent("Ab3dE9xYz1", () => ({ setups: found(SCENE) }));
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
      images: { get },
    }));
    expect(content).toEqual({ kind: "generic" });
    expect(get).not.toHaveBeenCalled();
  });
});
