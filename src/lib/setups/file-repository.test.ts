import { mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { createEmptyScene, type Scene } from "../scene/schema";
import { EDIT_SECRET_PATTERN, generateEditSecret, hashEditSecret } from "./edit-secret";
import { ANONYMOUS_SETUP_TTL_MS } from "./expiration";
import { SETUPS_FILE, SetupStoreError, createFileSetupRepository } from "./file-repository";
import type { SetupRepository } from "./repository";
import { MAX_SCENE_BYTES, SetupValidationError, type PublicSetup } from "./setup";
import { SLUG_PATTERN } from "./slug";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});

const { rename: realRename } =
  await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
const renameMock = vi.mocked(rename);

const START = new Date("2026-12-04T12:00:00.000Z");
const OTHER_ID = "8f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c";
const FAR_FUTURE = new Date("2999-01-01T00:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Segredo dos registros gravados à mão (storedRecord). */
const KNOWN_SECRET = "c2VncmVkby1kZS10ZXN0ZS1jb20tNDMtY2FyYWN0ZXI";
const PUBLIC_KEYS = ["atualizado_em", "cena", "criado_em", "expira_em", "slug"];
const FORBIDDEN = { ok: false, reason: "forbidden" };
const NOT_FOUND = { ok: false, reason: "not_found" };

let dir: string;
let clock: Date;
let warn: Mock<(message: string) => void>;
let repo: SetupRepository;

function newRepository() {
  return createFileSetupRepository({ dir, now: () => clock, logger: { warn } });
}

function advance(ms: number) {
  clock = new Date(clock.getTime() + ms);
}

function sceneWithMonitor(produto_id = "monitor-27"): Scene {
  return {
    ...createEmptyScene(),
    itens: [{ slot: "monitor", produto_id, quantidade: 1 }],
  };
}

/** Cria sem dono e devolve o setup e o segredo (que nesse caso nunca é null). */
async function createAnonymous(target = repo, cena: Scene = createEmptyScene()) {
  const { setup, segredo } = await target.create({ cena, dono_id: null });
  if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
  return { setup, segredo };
}

async function createOwned(dono_id = "usuario-1", cena: Scene = createEmptyScene()) {
  return (await repo.create({ cena, dono_id })).setup;
}

async function readStore(): Promise<{ setups: unknown[] }> {
  return JSON.parse(await readFile(path.join(dir, SETUPS_FILE), "utf8"));
}

async function storedRecords(): Promise<Record<string, unknown>[]> {
  return (await readStore()).setups as Record<string, unknown>[];
}

async function readStoreText(): Promise<string> {
  return readFile(path.join(dir, SETUPS_FILE), "utf8");
}

/** Escreve o arquivo à mão, como o dono faria, em JSON compacto. */
async function writeStoreRecords(records: unknown[]) {
  await writeFile(path.join(dir, SETUPS_FILE), JSON.stringify({ setups: records }), "utf8");
}

/** Registro gravado à mão: sem dono, expira em 1 dia, segredo KNOWN_SECRET. */
function storedRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: OTHER_ID,
    slug: "mN0pQ1rS2t",
    dono_id: null,
    segredo_hash: hashEditSecret(KNOWN_SECRET),
    cena: createEmptyScene(),
    expira_em: new Date(START.getTime() + DAY_MS).toISOString(),
    criado_em: START.toISOString(),
    atualizado_em: START.toISOString(),
    ...overrides,
  };
}

function fsError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`falha simulada ${code}`), { code });
}

function keysOf(setup: PublicSetup | null | undefined): string[] {
  return Object.keys(setup ?? {}).sort();
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-setups-"));
  clock = START;
  warn = vi.fn<(message: string) => void>();
  repo = newRepository();
});

afterEach(async () => {
  renameMock.mockReset();
  renameMock.mockImplementation(realRename);
  await rm(dir, { recursive: true, force: true });
});

describe("create e getBySlug", () => {
  it("cria sem dono com slug público, expiração de 7 dias e segredo de edição", async () => {
    const { setup, segredo } = await createAnonymous(repo, sceneWithMonitor());
    expect(setup.slug).toMatch(SLUG_PATTERN);
    expect(segredo).toMatch(EDIT_SECRET_PATTERN);
    expect(setup).toEqual({
      slug: setup.slug,
      cena: sceneWithMonitor(),
      criado_em: START.toISOString(),
      atualizado_em: START.toISOString(),
      expira_em: new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS).toISOString(),
    });
    expect(await repo.getBySlug(setup.slug)).toEqual(setup);
    expect(await storedRecords()).toEqual([
      {
        id: expect.stringMatching(UUID),
        ...setup,
        dono_id: null,
        segredo_hash: hashEditSecret(segredo),
      },
    ]);
  });

  it("o segredo em texto aberto nunca vai para o arquivo e muda a cada setup", async () => {
    const first = await createAnonymous();
    const second = await createAnonymous();
    expect(first.segredo).not.toBe(second.segredo);
    const text = await readStoreText();
    expect(text).not.toContain(first.segredo);
    expect(text).not.toContain(second.segredo);
  });

  it("cria com dono sem expiração nem segredo", async () => {
    const { setup, segredo } = await repo.create({ cena: createEmptyScene(), dono_id: "usuario-1" });
    expect(segredo).toBeNull();
    expect(setup.expira_em).toBeNull();
    expect(await storedRecords()).toMatchObject([
      { dono_id: "usuario-1", segredo_hash: null, expira_em: null },
    ]);
    advance(365 * 24 * 60 * 60 * 1000);
    expect(await repo.getBySlug(setup.slug)).toEqual(setup);
  });

  it("grava a cena normalizada por parseScene", async () => {
    const cena = { ...createEmptyScene(), mesa: { modelo: "desk_120", cor: "#ABCDEF" } };
    const { setup } = await repo.create({ cena, dono_id: null });
    expect(setup.cena.mesa.cor).toBe("#abcdef");
  });

  it("sem arquivo, slug desconhecido ou inválido devolve null", async () => {
    expect(await repo.getBySlug("aZ09bY18cX")).toBeNull();
    await repo.create({ cena: createEmptyScene(), dono_id: null });
    expect(await repo.getBySlug("aZ09bY18cX")).toBeNull();
    expect(await repo.getBySlug("../setups")).toBeNull();
  });

  it("setup expirado vira null, um milissegundo antes ainda aparece", async () => {
    const { setup } = await createAnonymous();
    advance(ANONYMOUS_SETUP_TTL_MS - 1);
    expect(await repo.getBySlug(setup.slug)).not.toBeNull();
    advance(1);
    expect(await repo.getBySlug(setup.slug)).toBeNull();
  });

  it("recusa cena inválida sem gravar nada", async () => {
    const invalid = { versao: 1 } as unknown as Scene;
    await expect(repo.create({ cena: invalid, dono_id: null })).rejects.toThrow(
      SetupValidationError,
    );
    await expect(readdir(dir)).resolves.toEqual([]);
  });

  it("recusa cena acima de 16 KB", async () => {
    const big = { ...createEmptyScene(), sobra: "x".repeat(MAX_SCENE_BYTES) } as Scene;
    await expect(repo.create({ cena: big, dono_id: null })).rejects.toThrow(/bytes/);
    await expect(readdir(dir)).resolves.toEqual([]);
  });

  it("recusa dono_id inválido", async () => {
    await expect(repo.create({ cena: createEmptyScene(), dono_id: "" })).rejects.toThrow(
      SetupValidationError,
    );
  });
});

describe("projeção pública", () => {
  it("nenhuma resposta traz id, dono_id nem segredo_hash", async () => {
    const anonymous = await createAnonymous();
    const owned = await repo.create({ cena: createEmptyScene(), dono_id: "usuario-1" });
    expect(keysOf(anonymous.setup)).toEqual(PUBLIC_KEYS);
    expect(keysOf(owned.setup)).toEqual(PUBLIC_KEYS);
    expect(Object.keys(anonymous).sort()).toEqual(["segredo", "setup"]);

    expect(keysOf(await repo.getBySlug(anonymous.setup.slug))).toEqual(PUBLIC_KEYS);
    expect(keysOf(await repo.getBySlug(owned.setup.slug))).toEqual(PUBLIC_KEYS);

    const updated = await repo.update({
      slug: owned.setup.slug,
      dono_id: "usuario-1",
      cena: sceneWithMonitor(),
    });
    expect(keysOf(updated.ok ? updated.setup : null)).toEqual(PUBLIC_KEYS);

    const claimed = await repo.claim({
      slug: anonymous.setup.slug,
      dono_id: "usuario-1",
      segredo: anonymous.segredo,
    });
    expect(keysOf(claimed.ok ? claimed.setup : null)).toEqual(PUBLIC_KEYS);
    const again = await repo.claim({ slug: anonymous.setup.slug, dono_id: "usuario-1" });
    expect(keysOf(again.ok ? again.setup : null)).toEqual(PUBLIC_KEYS);

    const list = await repo.listByOwner("usuario-1");
    expect(list.setups).toHaveLength(2);
    expect(list.setups.map(keysOf)).toEqual([PUBLIC_KEYS, PUBLIC_KEYS]);
  });
});

describe("update", () => {
  it("o dono troca a cena e a data de alteração", async () => {
    const setup = await createOwned();
    advance(5000);
    const result = await repo.update({
      slug: setup.slug,
      dono_id: "usuario-1",
      cena: sceneWithMonitor(),
    });
    const expected = { ...setup, cena: sceneWithMonitor(), atualizado_em: clock.toISOString() };
    expect(result).toEqual({ ok: true, setup: expected });
    expect(await repo.getBySlug(setup.slug)).toEqual(expected);
  });

  it("outro usuário não altera", async () => {
    const setup = await createOwned();
    const result = await repo.update({
      slug: setup.slug,
      dono_id: "usuario-2",
      cena: sceneWithMonitor(),
    });
    expect(result).toEqual(FORBIDDEN);
    expect((await repo.getBySlug(setup.slug))?.cena).toEqual(createEmptyScene());
  });

  it("setup sem dono não aceita alteração", async () => {
    const { setup } = await createAnonymous();
    const result = await repo.update({
      slug: setup.slug,
      dono_id: "usuario-1",
      cena: sceneWithMonitor(),
    });
    expect(result).toEqual(FORBIDDEN);
  });

  it("slug inexistente devolve not_found", async () => {
    const result = await repo.update({
      slug: "aZ09bY18cX",
      dono_id: "usuario-1",
      cena: createEmptyScene(),
    });
    expect(result).toEqual(NOT_FOUND);
  });

  it("valida a cena nova", async () => {
    const setup = await createOwned();
    const invalid = { ...createEmptyScene(), itens: [{ slot: "teto" }] } as unknown as Scene;
    await expect(
      repo.update({ slug: setup.slug, dono_id: "usuario-1", cena: invalid }),
    ).rejects.toThrow(SetupValidationError);
  });
});

describe("claim", () => {
  it("com o segredo certo dá dono, limpa expiração e hash, e o setup deixa de expirar", async () => {
    const { setup, segredo } = await createAnonymous();
    advance(1000);
    const result = await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo });
    expect(result).toEqual({
      ok: true,
      setup: { ...setup, expira_em: null, atualizado_em: clock.toISOString() },
    });
    expect(await storedRecords()).toMatchObject([
      { dono_id: "usuario-1", segredo_hash: null, expira_em: null },
    ]);
    advance(30 * DAY_MS);
    expect(await repo.getBySlug(setup.slug)).not.toBeNull();
    const list = await repo.listByOwner("usuario-1");
    expect(list.setups.map((item) => item.slug)).toEqual([setup.slug]);
  });

  it.each<[string, (segredo: string) => string | null | undefined]>([
    ["sem segredo", () => undefined],
    ["segredo null", () => null],
    ["segredo vazio", () => ""],
    ["segredo de outro sorteio", () => generateEditSecret()],
    ["um caractere trocado", (s) => `${s.slice(0, -1)}${s.endsWith("A") ? "B" : "A"}`],
    ["curto demais", (s) => s.slice(0, 42)],
    ["longo demais", (s) => `${s}A`],
    ["caractere fora do base64url", (s) => `${s.slice(0, 42)}=`],
    ["com espaço em volta", (s) => ` ${s} `],
    ["o hash no lugar do segredo", (s) => hashEditSecret(s)],
    ["um número", () => 42 as unknown as string],
  ])("%s: forbidden, sem mexer no arquivo", async (_, wrong) => {
    const { setup, segredo } = await createAnonymous();
    const before = await readStoreText();

    expect(
      await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo: wrong(segredo) }),
    ).toEqual(FORBIDDEN);
    expect(await readStoreText()).toBe(before);
    expect((await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo })).ok).toBe(true);
  });

  it("o segredo vale uma vez; o mesmo dono continua recebendo o setup", async () => {
    const { setup, segredo } = await createAnonymous();
    const first = await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo });
    expect(first.ok).toBe(true);
    const after = await readStoreText();

    expect(await repo.claim({ slug: setup.slug, dono_id: "usuario-2", segredo })).toEqual(
      FORBIDDEN,
    );
    expect(await repo.claim({ slug: setup.slug, dono_id: "usuario-1" })).toEqual(first);
    expect(await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo })).toEqual(first);
    expect(await readStoreText()).toBe(after);
  });

  it("o segredo de um setup não serve para outro", async () => {
    const a = await createAnonymous();
    const b = await createAnonymous();
    expect(
      await repo.claim({ slug: b.setup.slug, dono_id: "usuario-1", segredo: a.segredo }),
    ).toEqual(FORBIDDEN);
  });

  it("de outro dono é recusado; do mesmo dono não muda nada", async () => {
    const setup = await createOwned();
    const segredo = generateEditSecret();
    expect(await repo.claim({ slug: setup.slug, dono_id: "usuario-2", segredo })).toEqual(
      FORBIDDEN,
    );
    expect(await repo.claim({ slug: setup.slug, dono_id: "usuario-1" })).toEqual({
      ok: true,
      setup,
    });
  });

  it("expirado ou inexistente devolve not_found, mesmo com o segredo certo", async () => {
    const { setup, segredo } = await createAnonymous();
    advance(ANONYMOUS_SETUP_TTL_MS);
    expect(await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo })).toEqual(
      NOT_FOUND,
    );
    expect(await repo.claim({ slug: "aZ09bY18cX", dono_id: "usuario-1", segredo })).toEqual(
      NOT_FOUND,
    );
  });
});

describe("listByOwner", () => {
  it("lista só os setups do dono, do mais recente para o mais antigo", async () => {
    const first = await createOwned();
    advance(1000);
    const second = await createOwned();
    await createOwned("usuario-2");
    await createAnonymous();
    advance(1000);
    await repo.update({ slug: first.slug, dono_id: "usuario-1", cena: sceneWithMonitor() });

    const list = await repo.listByOwner("usuario-1");
    expect(list.setups.map((setup) => setup.slug)).toEqual([first.slug, second.slug]);
    expect(list).toMatchObject({ total: 2, limite: 20, offset: 0 });
    expect(await repo.listByOwner("usuario-3")).toEqual({
      setups: [],
      total: 0,
      limite: 20,
      offset: 0,
    });
  });

  it("pagina com a regra da busca do catálogo: 20 por padrão, 50 no máximo", async () => {
    const created: string[] = [];
    for (let i = 0; i < 55; i += 1) {
      created.push((await createOwned()).slug);
      advance(1000);
    }
    const newestFirst = [...created].reverse();
    const page = async (options: { limite?: number; offset?: number }) => {
      const result = await repo.listByOwner("usuario-1", options);
      return { ...result, setups: result.setups.map((setup) => setup.slug) };
    };

    expect(await page({})).toEqual({
      setups: newestFirst.slice(0, 20),
      total: 55,
      limite: 20,
      offset: 0,
    });
    expect(await page({ limite: 500 })).toMatchObject({ limite: 50, setups: newestFirst.slice(0, 50) });
    expect(await page({ limite: 0 })).toMatchObject({ limite: 1, setups: newestFirst.slice(0, 1) });
    expect(await page({ limite: -5 })).toMatchObject({ limite: 1 });
    expect(await page({ limite: 2.7 })).toMatchObject({ limite: 2, setups: newestFirst.slice(0, 2) });
    expect(await page({ limite: Number.NaN })).toMatchObject({ limite: 20 });
    expect(await page({ offset: -3 })).toMatchObject({ offset: 0, setups: newestFirst.slice(0, 20) });
    expect(await page({ offset: 50 })).toMatchObject({ offset: 50, total: 55, setups: newestFirst.slice(50) });
    expect(await page({ offset: 100 })).toMatchObject({ offset: 100, total: 55, setups: [] });

    const pages = await Promise.all([0, 20, 40].map((offset) => page({ offset })));
    expect(pages.flatMap((result) => result.setups)).toEqual(newestFirst);
  });
});

describe("deleteExpired", () => {
  it("apaga só os expirados e devolve quantos", async () => {
    const anonymousA = await createAnonymous();
    advance(1000);
    const anonymousB = await createAnonymous();
    const owned = await createOwned();

    const firstExpiry = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await repo.deleteExpired(new Date(firstExpiry.getTime() - 1))).toBe(0);
    expect(await repo.deleteExpired(firstExpiry)).toBe(1);
    expect(await repo.deleteExpired(new Date(firstExpiry.getTime() + 1000))).toBe(1);
    expect(await repo.deleteExpired(FAR_FUTURE)).toBe(0);

    const slugs = (await storedRecords()).map((setup) => setup.slug);
    expect(slugs).toEqual([owned.slug]);
    expect(slugs).not.toContain(anonymousA.setup.slug);
    expect(slugs).not.toContain(anonymousB.setup.slug);
  });
});

describe("gravações simultâneas", () => {
  it("não perdem setups, nem entre duas instâncias na mesma pasta", async () => {
    const other = newRepository();
    const created = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        (i % 2 === 0 ? repo : other).create({ cena: createEmptyScene(), dono_id: "usuario-1" }),
      ),
    );
    expect(new Set(created.map((result) => result.setup.slug)).size).toBe(40);
    expect((await readStore()).setups).toHaveLength(40);
    expect((await repo.listByOwner("usuario-1", { limite: 50 })).setups).toHaveLength(40);
  });

  it("alterações e leituras misturadas terminam consistentes", async () => {
    const created = await Promise.all(Array.from({ length: 10 }, () => createAnonymous()));
    await Promise.all(
      created.flatMap(({ setup, segredo }, i) => [
        repo.claim({ slug: setup.slug, dono_id: `usuario-${i}`, segredo }),
        repo.getBySlug(setup.slug),
        repo.create({ cena: createEmptyScene(), dono_id: null }),
      ]),
    );
    const stored = await storedRecords();
    expect(stored).toHaveLength(20);
    const owned = stored.filter((setup) => setup.dono_id !== null);
    expect(owned).toHaveLength(10);
    expect(owned.every((setup) => setup.segredo_hash === null)).toBe(true);
  });

  it("não deixa arquivos temporários para trás", async () => {
    await Promise.all(
      Array.from({ length: 10 }, () => repo.create({ cena: createEmptyScene(), dono_id: null })),
    );
    expect(await readdir(dir)).toEqual([SETUPS_FILE]);
  });
});

describe("arquivo corrompido", () => {
  async function writeStore(content: string) {
    await writeFile(path.join(dir, SETUPS_FILE), content, "utf8");
  }

  it.each([
    ["JSON quebrado", "{ não é json"],
    ["arquivo vazio", ""],
    ["formato errado", "[]"],
    ["JSON null", "null"],
    ["setups nulo", '{ "setups": null }'],
    ["setups como objeto", '{ "setups": {} }'],
    ["arquivo cortado no meio da gravação", '{ "setups": [ { "id": "6f1d'],
    ["só o BOM", "\uFEFF"],
  ])("%s: guarda uma cópia, avisa e recomeça vazio", async (_, content) => {
    await writeStore(content);
    expect(await repo.getBySlug("aZ09bY18cX")).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("estava ilegível"));

    const files = await readdir(dir);
    const backup = files.find((name) => name.startsWith("setups.corrompido-"));
    expect(backup).toBeDefined();
    expect(await readFile(path.join(dir, backup ?? ""), "utf8")).toBe(content);
    expect(files).not.toContain(SETUPS_FILE);

    const { setup } = await repo.create({ cena: createEmptyScene(), dono_id: null });
    expect(await repo.getBySlug(setup.slug)).toEqual(setup);
  });

  it("arquivo com BOM no começo (editado no Windows) é lido normalmente", async () => {
    const owned = await createOwned();
    await writeStore(`\uFEFF${await readStoreText()}`);

    expect(await repo.getBySlug(owned.slug)).toEqual(owned);
    expect(await readdir(dir)).toEqual([SETUPS_FILE]);
    expect(warn).not.toHaveBeenCalled();

    const second = await createOwned();
    expect((await readStoreText()).startsWith("\uFEFF")).toBe(false);
    expect((await storedRecords()).map((setup) => setup.slug)).toEqual([owned.slug, second.slug]);
  });

  it("registro inválido fica de fora, mas continua no arquivo", async () => {
    const { setup: valid, segredo } = await createAnonymous();
    const [validRecord] = await storedRecords();
    const broken = { ...validRecord, slug: "bZ09bY18cX", id: OTHER_ID, cena: { versao: 9 } };
    await writeStoreRecords([validRecord, broken]);

    expect(await repo.getBySlug(valid.slug)).toEqual(valid);
    expect(await repo.getBySlug(broken.slug)).toBeNull();
    expect(await repo.claim({ slug: broken.slug, dono_id: "usuario-1", segredo })).toEqual(
      NOT_FOUND,
    );

    await repo.create({ cena: createEmptyScene(), dono_id: null });
    await repo.deleteExpired(FAR_FUTURE);
    expect((await readStore()).setups).toEqual([broken]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("1 registro(s) inválido(s)"));
  });

  it("slug repetido: vale o primeiro, o outro fica de fora", async () => {
    const first = await createOwned();
    const [record] = await storedRecords();
    const copy = { ...record, id: OTHER_ID, dono_id: "usuario-9" };
    await writeStoreRecords([record, copy]);
    expect(await repo.getBySlug(first.slug)).toEqual(first);
    expect((await repo.listByOwner("usuario-9")).total).toBe(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("slug ou id repetido"));
  });
});

describe("registro incoerente com o dono", () => {
  const withoutHash = Object.fromEntries(
    Object.entries(storedRecord()).filter(([key]) => key !== "segredo_hash"),
  );

  it.each<[string, Record<string, unknown>, string]>([
    ["com dono e com expiração", storedRecord({ dono_id: "usuario-1", segredo_hash: null }), "expira_em"],
    ["sem dono e sem expiração", storedRecord({ expira_em: null }), "expira_em"],
    ["com dono e com segredo", storedRecord({ dono_id: "usuario-1", expira_em: null }), "segredo_hash"],
    ["segredo_hash fora do formato", storedRecord({ segredo_hash: "abc" }), "segredo_hash"],
    ["segredo_hash em maiúsculas", storedRecord({ segredo_hash: hashEditSecret(KNOWN_SECRET).toUpperCase() }), "segredo_hash"],
    ["sem o campo segredo_hash", withoutHash, "segredo_hash"],
  ])("%s: fica de fora e continua no arquivo", async (_, record, field) => {
    await writeStoreRecords([record]);

    expect(await repo.getBySlug(record.slug as string)).toBeNull();
    expect((await repo.listByOwner("usuario-1")).total).toBe(0);
    expect(
      await repo.claim({ slug: record.slug as string, dono_id: "usuario-2", segredo: KNOWN_SECRET }),
    ).toEqual(NOT_FOUND);
    expect(await repo.deleteExpired(FAR_FUTURE)).toBe(0);

    await createOwned();
    expect(await storedRecords()).toContainEqual(record);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(field));
  });

  it("os registros coerentes gravados à mão continuam valendo", async () => {
    const anonymous = storedRecord();
    const owned = storedRecord({
      id: "1f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
      slug: "zZ09bY18cX",
      dono_id: "usuario-1",
      segredo_hash: null,
      expira_em: null,
    });
    await writeStoreRecords([anonymous, owned]);

    expect(await repo.getBySlug(anonymous.slug)).not.toBeNull();
    expect((await repo.listByOwner("usuario-1")).total).toBe(1);
    expect(
      await repo.claim({ slug: anonymous.slug, dono_id: "usuario-2", segredo: KNOWN_SECRET }),
    ).toMatchObject({ ok: true });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("arquivo corrompido, casos de borda", () => {
  it("duas quarentenas no mesmo instante não se sobrescrevem", async () => {
    await writeFile(path.join(dir, SETUPS_FILE), "primeiro lixo", "utf8");
    await repo.getBySlug("aZ09bY18cX");
    await writeFile(path.join(dir, SETUPS_FILE), "segundo lixo", "utf8");
    await repo.getBySlug("aZ09bY18cX");

    const backups = (await readdir(dir)).filter((name) => name.startsWith("setups.corrompido-"));
    expect(backups).toHaveLength(2);
    const contents = await Promise.all(
      backups.map((name) => readFile(path.join(dir, name), "utf8")),
    );
    expect(contents.sort()).toEqual(["primeiro lixo", "segundo lixo"]);
  });

  it("se não dá para mover o arquivo corrompido, a operação falha e o arquivo fica onde está", async () => {
    await writeFile(path.join(dir, SETUPS_FILE), "{ quebrado", "utf8");
    renameMock.mockRejectedValueOnce(fsError("ENOSPC"));

    await expect(repo.getBySlug("aZ09bY18cX")).rejects.toThrow(SetupStoreError);
    expect(await readdir(dir)).toEqual([SETUPS_FILE]);
    expect(await readStoreText()).toBe("{ quebrado");

    expect(await repo.getBySlug("aZ09bY18cX")).toBeNull();
    expect((await readdir(dir)).some((name) => name.startsWith("setups.corrompido-"))).toBe(true);
  });

  it("update e claim também preservam os registros inválidos", async () => {
    const owned = await createOwned();
    const anonymous = await createAnonymous();
    const broken = storedRecord({ cena: { versao: 9 } });
    await writeStoreRecords([...(await storedRecords()), broken]);

    await repo.update({ slug: owned.slug, dono_id: "usuario-1", cena: sceneWithMonitor() });
    const claimed = await repo.claim({
      slug: anonymous.setup.slug,
      dono_id: "usuario-2",
      segredo: anonymous.segredo,
    });
    expect(claimed.ok).toBe(true);

    const stored = (await readStore()).setups;
    expect(stored).toHaveLength(3);
    expect(stored).toContainEqual(broken);
  });
});

describe("expiração no repositório", () => {
  it("outra instância lendo do disco vê o mesmo prazo: 1 ms antes aparece, no instante e depois some", async () => {
    const { setup } = await createAnonymous();
    advance(ANONYMOUS_SETUP_TTL_MS - 1);
    expect(await newRepository().getBySlug(setup.slug)).toEqual(setup);
    advance(1);
    expect(await newRepository().getBySlug(setup.slug)).toBeNull();
    advance(1);
    expect(await newRepository().getBySlug(setup.slug)).toBeNull();
  });

  it("setup sem dono expirado devolve not_found no update, não forbidden", async () => {
    const { setup } = await createAnonymous();
    advance(ANONYMOUS_SETUP_TTL_MS);
    const result = await repo.update({
      slug: setup.slug,
      dono_id: "usuario-1",
      cena: sceneWithMonitor(),
    });
    expect(result).toEqual(NOT_FOUND);
  });

  it("expirado some de getBySlug, update e claim sem mexer no arquivo", async () => {
    const record = storedRecord();
    await writeStoreRecords([record]);

    clock = new Date(START.getTime() + DAY_MS - 1);
    expect(await repo.getBySlug(record.slug)).not.toBeNull();

    clock = new Date(START.getTime() + DAY_MS);
    const before = await readStoreText();
    expect(await repo.getBySlug(record.slug)).toBeNull();
    expect(
      await repo.update({ slug: record.slug, dono_id: "usuario-1", cena: sceneWithMonitor() }),
    ).toEqual(NOT_FOUND);
    expect(
      await repo.claim({ slug: record.slug, dono_id: "usuario-1", segredo: KNOWN_SECRET }),
    ).toEqual(NOT_FOUND);
    expect(await repo.claim({ slug: record.slug, dono_id: "usuario-2" })).toEqual(NOT_FOUND);
    expect(await readStoreText()).toBe(before);

    expect(await repo.deleteExpired(clock)).toBe(1);
    expect((await readStore()).setups).toEqual([]);
  });

  it("claim 1 ms antes de expirar vale para sempre, inclusive para outra instância", async () => {
    const { setup, segredo } = await createAnonymous();
    advance(ANONYMOUS_SETUP_TTL_MS - 1);
    expect((await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo })).ok).toBe(true);
    expect(await storedRecords()).toMatchObject([{ dono_id: "usuario-1", expira_em: null }]);

    advance(10 * 365 * DAY_MS);
    const other = newRepository();
    expect(await other.getBySlug(setup.slug)).toMatchObject({ expira_em: null });
    expect(await other.deleteExpired(FAR_FUTURE)).toBe(0);
    expect((await other.listByOwner("usuario-1")).total).toBe(1);
  });

  it("data de expiração ilegível no arquivo: o setup não aparece e fica para correção manual", async () => {
    const record = storedRecord({ expira_em: "amanhã" });
    await writeStoreRecords([record]);

    expect(await repo.getBySlug(record.slug)).toBeNull();
    expect(
      await repo.claim({ slug: record.slug, dono_id: "usuario-1", segredo: KNOWN_SECRET }),
    ).toEqual(NOT_FOUND);
    expect(await repo.deleteExpired(FAR_FUTURE)).toBe(0);
    expect((await readStore()).setups).toEqual([record]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("expira_em"));
  });

  it("deleteExpired sem arquivo devolve 0 e não cria arquivo", async () => {
    expect(await repo.deleteExpired(FAR_FUTURE)).toBe(0);
    expect(await readdir(dir)).toEqual([]);
  });

  it("leituras e limpezas sem nada a apagar não regravam o arquivo", async () => {
    const record = storedRecord({ dono_id: "usuario-1", segredo_hash: null, expira_em: null });
    await writeStoreRecords([record]);
    const before = await readStoreText();

    expect(await repo.getBySlug(record.slug)).not.toBeNull();
    expect((await repo.listByOwner("usuario-1")).total).toBe(1);
    expect(await repo.claim({ slug: record.slug, dono_id: "usuario-1" })).toMatchObject({
      ok: true,
    });
    expect(await repo.deleteExpired(FAR_FUTURE)).toBe(0);
    expect(await readStoreText()).toBe(before);
  });
});

describe("slug inválido não lê o disco", () => {
  it.each([[""], ["../setups"], ["aZ09bY18c-"], ["aZ09bY18cX\n"], ["aZ09bY18cX1"], ["..\\..\\x.json"]])(
    "%j devolve null ou not_found sem abrir o arquivo",
    async (slug) => {
      await writeFile(path.join(dir, SETUPS_FILE), "{ quebrado", "utf8");

      expect(await repo.getBySlug(slug)).toBeNull();
      expect(await repo.update({ slug, dono_id: "usuario-1", cena: createEmptyScene() })).toEqual(
        NOT_FOUND,
      );
      expect(await repo.claim({ slug, dono_id: "usuario-1", segredo: KNOWN_SECRET })).toEqual(
        NOT_FOUND,
      );

      expect(await readdir(dir)).toEqual([SETUPS_FILE]);
      expect(renameMock).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    },
  );
});

describe("validação nas outras operações", () => {
  it("update recusa cena acima de 16 KB sem mexer no arquivo", async () => {
    const setup = await createOwned();
    const before = await readStoreText();
    const big = { ...createEmptyScene(), sobra: "x".repeat(MAX_SCENE_BYTES) } as Scene;
    await expect(
      repo.update({ slug: setup.slug, dono_id: "usuario-1", cena: big }),
    ).rejects.toThrow(/bytes/);
    expect(await readStoreText()).toBe(before);
  });

  it("claim, update e listByOwner recusam dono_id inválido", async () => {
    const { setup, segredo } = await createAnonymous();
    await expect(
      repo.claim({ slug: setup.slug, dono_id: "com espaço", segredo }),
    ).rejects.toThrow(SetupValidationError);
    await expect(repo.claim({ slug: setup.slug, dono_id: "", segredo })).rejects.toThrow(
      SetupValidationError,
    );
    await expect(
      repo.update({ slug: setup.slug, dono_id: "a".repeat(129), cena: createEmptyScene() }),
    ).rejects.toThrow(SetupValidationError);
    await expect(repo.listByOwner("")).rejects.toThrow(SetupValidationError);
    expect(await storedRecords()).toMatchObject([
      { dono_id: null, segredo_hash: hashEditSecret(segredo) },
    ]);
  });
});

describe("concorrência, casos de borda", () => {
  it("dois usuários assumindo o mesmo setup ao mesmo tempo: só um fica com ele", async () => {
    const { setup, segredo } = await createAnonymous();
    const other = newRepository();
    const results = await Promise.all([
      repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo }),
      other.claim({ slug: setup.slug, dono_id: "usuario-2", segredo }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual(FORBIDDEN);
    const owner = results[0]?.ok ? "usuario-1" : "usuario-2";
    expect(await storedRecords()).toMatchObject([
      { dono_id: owner, segredo_hash: null, expira_em: null },
    ]);
  });

  it("criações durante a limpeza não se perdem", async () => {
    await Promise.all(
      Array.from({ length: 10 }, () => repo.create({ cena: createEmptyScene(), dono_id: null })),
    );
    advance(ANONYMOUS_SETUP_TTL_MS);
    const [, removed] = await Promise.all([
      Promise.all(
        Array.from({ length: 5 }, () => repo.create({ cena: createEmptyScene(), dono_id: null })),
      ),
      repo.deleteExpired(clock),
      Promise.all(
        Array.from({ length: 5 }, () =>
          newRepository().create({ cena: createEmptyScene(), dono_id: null }),
        ),
      ),
    ]);
    expect(removed).toBe(10);
    const stored = await storedRecords();
    expect(stored).toHaveLength(10);
    expect(stored.every((setup) => setup.criado_em === clock.toISOString())).toBe(true);
  });

  it("várias alterações simultâneas do dono: vale a última e nada se duplica", async () => {
    const setup = await createOwned();
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        repo.update({ slug: setup.slug, dono_id: "usuario-1", cena: sceneWithMonitor(`monitor-${i}`) }),
      ),
    );
    expect(results.every((result) => result.ok)).toBe(true);
    const stored = (await readStore()).setups;
    expect(stored).toHaveLength(1);
    expect(stored).toMatchObject([{ cena: sceneWithMonitor("monitor-9") }]);
  });
});

describe("falha ao gravar", () => {
  it("create que falha não deixa setup fantasma nem temporário, e o próximo funciona", async () => {
    const kept = await createOwned();
    const before = await readStoreText();
    renameMock.mockRejectedValueOnce(fsError("ENOSPC"));

    await expect(
      repo.create({ cena: createEmptyScene(), dono_id: "usuario-1" }),
    ).rejects.toMatchObject({ code: "ENOSPC" });
    expect(await readStoreText()).toBe(before);
    expect(await readdir(dir)).toEqual([SETUPS_FILE]);
    expect(await repo.listByOwner("usuario-1")).toEqual({
      setups: [kept],
      total: 1,
      limite: 20,
      offset: 0,
    });

    await createOwned();
    expect((await repo.listByOwner("usuario-1")).total).toBe(2);
  });

  it("claim que falha ao gravar não deixa o setup assumido nem gasta o segredo", async () => {
    const { setup, segredo } = await createAnonymous();
    renameMock.mockRejectedValueOnce(fsError("ENOSPC"));

    await expect(
      repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo }),
    ).rejects.toMatchObject({ code: "ENOSPC" });
    expect(await repo.getBySlug(setup.slug)).toEqual(setup);
    expect((await repo.listByOwner("usuario-1")).total).toBe(0);
    expect((await repo.claim({ slug: setup.slug, dono_id: "usuario-1", segredo })).ok).toBe(true);
  });
});
