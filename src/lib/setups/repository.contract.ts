// Testes que todo SetupRepository passa; cada adaptador chama com o seu armazenamento.
import { describe, expect, it, vi } from "vitest";
import { createEmptyScene, type Scene } from "../scene/schema";
import { SLUG_ATTEMPTS, SetupStoreError, type SetupRepository } from "./repository";
import { MAX_SCENE_BYTES, SetupValidationError } from "./setup";
import { NEW_SLUG_PATTERN } from "./slug";

export interface SetupRepositoryOptions {
  generateSlug?: () => string;
  logger?: Pick<Console, "warn">;
}

/** Registro gravado direto no armazenamento, sem passar pelo repositório. */
export interface RawSetupRecord {
  slug: string;
  titulo?: string | null;
  cena: unknown;
  criado_em: string;
}

export interface SetupRepositoryHarness {
  /** Um repositório sobre o armazenamento do teste; dois deles se comportam como dois pedidos ao servidor. */
  open(options?: SetupRepositoryOptions): SetupRepository;
  insertRaw(record: RawSetupRecord): Promise<void>;
}

const OLD_SCENE_V3 = {
  versao: 3,
  quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
  mesa: { modelo: "desk_120", cor: "#f1f1f1" },
  itens: [{ slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" }],
};

function sceneWithMonitor(): Scene {
  return {
    ...createEmptyScene(),
    itens: [{ slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }],
  };
}

/** Sorteio previsível: tira da fila e, vazia, cai no sorteio de verdade. */
function slugQueue(slugs: string[], fallback: () => string) {
  return vi.fn(() => slugs.shift() ?? fallback());
}

export function describeSetupRepositoryContract(name: string, harness: () => SetupRepositoryHarness): void {
  describe(`SetupRepository (${name})`, () => {
    it("cria com um slug novo, e outro repositório lê o mesmo setup", async () => {
      const setup = await harness().open().create({ cena: sceneWithMonitor(), titulo: "Meu canto" });
      expect(setup.slug).toMatch(NEW_SLUG_PATTERN);
      expect(setup).toEqual({
        slug: setup.slug,
        titulo: "Meu canto",
        cena: sceneWithMonitor(),
        criado_em: expect.any(String),
      });
      expect(new Date(setup.criado_em).toISOString()).toBe(setup.criado_em);
      expect(await harness().open().getBySlug(setup.slug)).toEqual(setup);
    });

    it("grava o título normalizado; sem título ou só com espaços fica null", async () => {
      const repo = harness().open();
      expect((await repo.create({ cena: createEmptyScene(), titulo: "  Meu   canto  " })).titulo).toBe("Meu canto");
      const blank = await repo.create({ cena: createEmptyScene(), titulo: "   " });
      expect(blank.titulo).toBeNull();
      expect((await repo.getBySlug(blank.slug))?.titulo).toBeNull();
      expect((await repo.create({ cena: createEmptyScene() })).titulo).toBeNull();
    });

    it.each([["a".repeat(61)], ["Meu\u0000canto"]])("recusa o título %j", async (titulo) => {
      await expect(harness().open().create({ cena: createEmptyScene(), titulo })).rejects.toThrow(
        SetupValidationError,
      );
    });

    it("grava a cena normalizada por parseScene", async () => {
      const repo = harness().open();
      const cena = { ...createEmptyScene(), mesa: { modelo: "desk_120", cor: "#ABCDEF" } } as Scene;
      const setup = await repo.create({ cena });
      expect(setup.cena.mesa.cor).toBe("#abcdef");
      expect((await repo.getBySlug(setup.slug))?.cena.mesa.cor).toBe("#abcdef");
    });

    it("recusa cena inválida ou acima de 16 KB", async () => {
      const repo = harness().open();
      await expect(repo.create({ cena: { versao: 1 } as unknown as Scene })).rejects.toThrow(SetupValidationError);
      const big = { ...createEmptyScene(), sobra: "x".repeat(MAX_SCENE_BYTES) } as Scene;
      await expect(repo.create({ cena: big })).rejects.toThrow(/bytes/);
    });

    it.each([["Zz9zZ9zZ9z"], [""], ["../setups"], ["aZ09bY18cX1"], ["aZ09bY18c-"]])(
      "slug %j que não existe ou não é slug: null",
      async (slug) => {
        await harness().open().create({ cena: createEmptyScene() });
        expect(await harness().open().getBySlug(slug)).toBeNull();
      },
    );

    it("cada gravação é um setup novo: a mesma cena ganha outro slug, e o primeiro não muda", async () => {
      const repo = harness().open();
      const first = await repo.create({ cena: createEmptyScene(), titulo: "Primeiro" });
      const second = await repo.create({ cena: sceneWithMonitor(), titulo: "Segundo" });
      expect(second.slug).not.toBe(first.slug);
      expect(await repo.getBySlug(first.slug)).toEqual(first);
      expect(await repo.getBySlug(second.slug)).toEqual(second);
    });

    it("gravações simultâneas, de dois repositórios, não se perdem", async () => {
      const a = harness().open();
      const b = harness().open();
      const created = await Promise.all(
        Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? a : b).create({ cena: createEmptyScene() })),
      );
      expect(new Set(created.map((setup) => setup.slug)).size).toBe(30);
      const reader = harness().open();
      for (const setup of created) expect(await reader.getBySlug(setup.slug)).toEqual(setup);
    });

    it("slug sorteado que já existe: sorteia de novo", async () => {
      const repo = harness().open({ generateSlug: slugQueue([], () => "Ab3dE5gH9k") });
      expect((await repo.create({ cena: createEmptyScene() })).slug).toBe("Ab3dE5gH9k");
      const generateSlug = slugQueue(["Ab3dE5gH9k", "Ab3dE5gH9k", "Zx8cV7bN6m"], () => "Qw2eR3tY4u");
      const second = await harness().open({ generateSlug }).create({ cena: sceneWithMonitor() });
      expect(second.slug).toBe("Zx8cV7bN6m");
      expect(generateSlug).toHaveBeenCalledTimes(3);
      expect((await repo.getBySlug("Ab3dE5gH9k"))?.cena).toEqual(createEmptyScene());
    });

    it("o slug de um setup antigo, de base62 com 0, O, I e l, também conta como ocupado", async () => {
      const criado_em = "2026-01-10T12:00:00.000Z";
      await harness().insertRaw({ slug: "0OIl0OIl0O", cena: createEmptyScene(), criado_em });
      const repo = harness().open({ generateSlug: slugQueue(["0OIl0OIl0O", "Qw2eR3tY4u"], () => "Zx8cV7bN6m") });
      expect((await repo.create({ cena: createEmptyScene() })).slug).toBe("Qw2eR3tY4u");
      expect(await repo.getBySlug("0OIl0OIl0O")).toEqual({
        slug: "0OIl0OIl0O",
        titulo: null,
        cena: createEmptyScene(),
        criado_em,
      });
    });

    it(`depois de ${SLUG_ATTEMPTS} colisões seguidas, desiste com SetupStoreError e segue funcionando`, async () => {
      const taken = (await harness().open().create({ cena: createEmptyScene() })).slug;
      const generateSlug = slugQueue(Array.from({ length: SLUG_ATTEMPTS }, () => taken), () => "Qw2eR3tY4u");
      const repo = harness().open({ generateSlug });
      await expect(repo.create({ cena: sceneWithMonitor() })).rejects.toThrow(SetupStoreError);
      expect(generateSlug).toHaveBeenCalledTimes(SLUG_ATTEMPTS);
      expect((await repo.getBySlug(taken))?.cena).toEqual(createEmptyScene());
      expect((await repo.create({ cena: sceneWithMonitor() })).slug).toBe("Qw2eR3tY4u");
    });

    it("setup gravado com cena de outra versão não abre: o link cai no não encontrado, com aviso", async () => {
      const warn = vi.fn();
      await harness().insertRaw({ slug: "cV3abcdefg", cena: OLD_SCENE_V3, criado_em: "2026-01-10T12:00:00.000Z" });
      const repo = harness().open({ logger: { warn } });
      const valid = await repo.create({ cena: createEmptyScene() });
      expect(await repo.getBySlug("cV3abcdefg")).toBeNull();
      expect(await repo.getBySlug(valid.slug)).toEqual(valid);
      expect(warn).toHaveBeenCalled();
    });
  });
}
