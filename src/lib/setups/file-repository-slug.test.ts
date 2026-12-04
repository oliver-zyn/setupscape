// Sorteio do slug no repositório de arquivo: colisão com um slug já gravado
// (inclusive um antigo, de base62) faz o repositório sortear de novo.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyScene } from "../scene/schema";
import { SETUPS_FILE, SetupStoreError, createFileSetupRepository } from "./file-repository";
import type { SetupRepository } from "./repository";

const queue = vi.hoisted(() => ({ slugs: [] as string[] }));

vi.mock("./slug", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./slug")>();
  return {
    ...actual,
    generateSlug: vi.fn(() => queue.slugs.shift() ?? actual.generateSlug()),
  };
});

const { generateSlug } = await import("./slug");
const generateMock = vi.mocked(generateSlug);

const START = new Date("2026-12-04T12:00:00.000Z");
let dir: string;
let repo: SetupRepository;

async function storedSlugs(): Promise<string[]> {
  const content = JSON.parse(await readFile(path.join(dir, SETUPS_FILE), "utf8")) as {
    setups: { slug: string }[];
  };
  return content.setups.map((setup) => setup.slug);
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-slug-"));
  queue.slugs = [];
  generateMock.mockClear();
  repo = createFileSetupRepository({ dir, now: () => START, logger: { warn: vi.fn() } });
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("slug que já existe", () => {
  it("sorteia de novo até achar um livre", async () => {
    queue.slugs = ["Ab3dE5gH9k", "Ab3dE5gH9k", "Ab3dE5gH9k", "Zx8cV7bN6m"];
    const first = await repo.create({ cena: createEmptyScene(), dono_id: null });
    expect(first.setup.slug).toBe("Ab3dE5gH9k");
    const second = await repo.create({ cena: createEmptyScene(), dono_id: null });
    expect(second.setup.slug).toBe("Zx8cV7bN6m");
    expect(generateMock).toHaveBeenCalledTimes(4);
    expect(await storedSlugs()).toEqual(["Ab3dE5gH9k", "Zx8cV7bN6m"]);
  });

  it("colide também com o slug antigo de um registro gravado antes do alfabeto novo", async () => {
    const old = {
      id: "6f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
      slug: "0OIl0OIl0O",
      dono_id: "usuario-1",
      segredo_hash: null,
      cena: createEmptyScene(),
      expira_em: null,
      criado_em: START.toISOString(),
      atualizado_em: START.toISOString(),
    };
    await writeFile(path.join(dir, SETUPS_FILE), JSON.stringify({ setups: [old] }), "utf8");
    queue.slugs = ["0OIl0OIl0O", "Qw2eR3tY4u"];
    const { setup } = await repo.create({ cena: createEmptyScene(), dono_id: null });
    expect(setup.slug).toBe("Qw2eR3tY4u");
    expect(await storedSlugs()).toEqual(["0OIl0OIl0O", "Qw2eR3tY4u"]);
    expect((await repo.getBySlug("0OIl0OIl0O"))?.criado_em).toBe(START.toISOString());
  });

  it("depois de 5 colisões seguidas, desiste com SetupStoreError e não grava nada", async () => {
    await repo.create({ cena: createEmptyScene(), dono_id: null });
    const [taken] = await storedSlugs();
    if (!taken) throw new Error("esperava um setup gravado");
    const before = await readFile(path.join(dir, SETUPS_FILE), "utf8");
    queue.slugs = Array.from({ length: 5 }, () => taken);
    generateMock.mockClear();
    await expect(repo.create({ cena: createEmptyScene(), dono_id: null })).rejects.toThrow(
      SetupStoreError,
    );
    expect(generateMock).toHaveBeenCalledTimes(5);
    expect(await readFile(path.join(dir, SETUPS_FILE), "utf8")).toBe(before);
    // O repositório continua funcionando depois.
    const next = await repo.create({ cena: createEmptyScene(), dono_id: null });
    expect(next.setup.slug).not.toBe(taken);
  });
});
