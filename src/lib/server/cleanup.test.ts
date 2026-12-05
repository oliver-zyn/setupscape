import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOGIN_TOKENS_FILE,
  createFileLoginTokenRepository,
} from "../auth/file-login-token-repository";
import { SESSIONS_FILE, createFileSessionRepository } from "../auth/file-session-repository";
import { LOGIN_TOKEN_TTL_MS, SESSION_TTL_MS } from "../auth/repository";
import { hashToken } from "../auth/token";
import { createEmptyScene } from "../scene/schema";
import { ANONYMOUS_SETUP_TTL_MS } from "../setups/expiration";
import { createFileSetupImageStore } from "../setups/file-image-store";
import { SETUPS_FILE, createFileSetupRepository } from "../setups/file-repository";
import { fakeJpeg } from "@/test/jpeg";
import { cleanupExpired, reportCleanup, type CleanupTargets } from "./cleanup";

const AGORA = new Date("2026-12-11T12:00:00.000Z");
const USER_ID = "6f1c1f4e-8f5b-4f7a-9d55-2f1d1b7a0c11";

let dir: string;
let clock: Date;

/** Os adaptadores em arquivo do site, numa DATA_DIR temporária. */
function repositories(dataDir = dir) {
  const options = { dir: dataDir, now: () => clock, logger: { warn: () => {} } };
  return {
    setups: createFileSetupRepository(options),
    setupImages: createFileSetupImageStore(options),
    loginTokens: createFileLoginTokenRepository(options),
    sessions: createFileSessionRepository(options),
  };
}

/** Põe o relógio onde um registro com validade `ttl` vence em AGORA + `offset`. */
function expiringAt(ttl: number, offset = 0) {
  clock = new Date(AGORA.getTime() - ttl + offset);
}

async function storedHashes(file: string, key: string): Promise<unknown[]> {
  const json = JSON.parse(await readFile(path.join(dir, file), "utf8"));
  return json[key].map((record: { token_hash: unknown }) => record.token_hash);
}

async function storedSlugs(): Promise<unknown[]> {
  const json = JSON.parse(await readFile(path.join(dir, SETUPS_FILE), "utf8"));
  return json.setups.map((record: { slug: unknown }) => record.slug);
}

function logger() {
  return { info: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() };
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-cleanup-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("cleanupExpired", () => {
  it("apaga o que vence até agora, inclusive no instante exato, e mantém setups com dono", async () => {
    const repos = repositories();
    expiringAt(ANONYMOUS_SETUP_TTL_MS);
    const expired = (await repos.setups.create({ cena: createEmptyScene(), dono_id: null })).setup;
    const owned = (await repos.setups.create({ cena: createEmptyScene(), dono_id: USER_ID })).setup;
    expiringAt(ANONYMOUS_SETUP_TTL_MS, 1);
    const valid = (await repos.setups.create({ cena: createEmptyScene(), dono_id: null })).setup;

    expiringAt(LOGIN_TOKEN_TTL_MS);
    const expiredToken = await repos.loginTokens.create({ email: "a@exemplo.com", retorno: null });
    expiringAt(LOGIN_TOKEN_TTL_MS, 1);
    const validToken = await repos.loginTokens.create({ email: "b@exemplo.com", retorno: null });

    expiringAt(SESSION_TTL_MS);
    const expiredSession = await repos.sessions.create(USER_ID);
    expiringAt(SESSION_TTL_MS, 1);
    const validSession = await repos.sessions.create(USER_ID);

    for (const record of [expired, expiredToken, expiredSession]) {
      expect(record.expira_em).toBe(AGORA.toISOString());
    }
    expect(owned.expira_em).toBeNull();

    expect(await cleanupExpired(repos, AGORA)).toEqual([
      { target: "setups", ok: true, removed: 1 },
      { target: "setupImages", ok: true, removed: 0 },
      { target: "loginTokens", ok: true, removed: 1 },
      { target: "sessions", ok: true, removed: 1 },
    ]);
    expect(await storedSlugs()).toEqual([owned.slug, valid.slug]);
    expect(await storedHashes(LOGIN_TOKENS_FILE, "login_tokens")).toEqual([
      hashToken(validToken.token),
    ]);
    expect(await storedHashes(SESSIONS_FILE, "sessions")).toEqual([hashToken(validSession.token)]);

    const oneMsLater = new Date(AGORA.getTime() + 1);
    expect(await cleanupExpired(repos, oneMsLater)).toEqual([
      { target: "setups", ok: true, removed: 1 },
      { target: "setupImages", ok: true, removed: 0 },
      { target: "loginTokens", ok: true, removed: 1 },
      { target: "sessions", ok: true, removed: 1 },
    ]);
    expect(await storedSlugs()).toEqual([owned.slug]);
  });

  it("não falha nem cria arquivos quando a pasta e os arquivos não existem", async () => {
    const missingDir = path.join(dir, "ainda-nao-existe");
    clock = AGORA;

    expect(await cleanupExpired(repositories(missingDir), AGORA)).toEqual([
      { target: "setups", ok: true, removed: 0 },
      { target: "setupImages", ok: true, removed: 0 },
      { target: "loginTokens", ok: true, removed: 0 },
      { target: "sessions", ok: true, removed: 0 },
    ]);
    expect(await readdir(dir)).toEqual([]);
  });

  it("um repositório com erro não impede os outros e o relatório sai com código 1", async () => {
    const repos = repositories();
    expiringAt(LOGIN_TOKEN_TTL_MS);
    await repos.loginTokens.create({ email: "a@exemplo.com", retorno: null });
    expiringAt(SESSION_TTL_MS);
    await repos.sessions.create(USER_ID);
    // setups.json virou uma pasta: a leitura falha de verdade no disco.
    await mkdir(path.join(dir, SETUPS_FILE));

    const results = await cleanupExpired(repos, AGORA);
    expect(results[0]).toMatchObject({ target: "setups", ok: false, error: expect.any(String) });
    expect(results.slice(1)).toEqual([
      { target: "setupImages", ok: true, removed: 0 },
      { target: "loginTokens", ok: true, removed: 1 },
      { target: "sessions", ok: true, removed: 1 },
    ]);
    expect(await storedHashes(LOGIN_TOKENS_FILE, "login_tokens")).toEqual([]);
    expect(await storedHashes(SESSIONS_FILE, "sessions")).toEqual([]);

    const log = logger();
    expect(reportCleanup(results, log)).toBe(1);
    expect(log.error).toHaveBeenCalledWith(expect.stringMatching(/^Erro ao limpar os setups sem dono: /));
    expect(log.info.mock.calls).toEqual([
      ["Imagens de prévia órfãs apagadas: 0"],
      ["Tokens de login vencidos apagados: 1"],
      ["Sessões vencidas apagadas: 1"],
    ]);
  });

  it("segura erros lançados fora da promessa e passa o mesmo instante a todos", async () => {
    const targets = {
      setups: { deleteExpired: vi.fn(async () => 3), getBySlug: vi.fn(async () => null) },
      setupImages: { listSlugs: vi.fn(async () => []), delete: vi.fn(async () => {}) },
      loginTokens: {
        deleteExpired: vi.fn((): Promise<number> => {
          throw new Error("banco fora do ar");
        }),
      },
      sessions: { deleteExpired: vi.fn(async () => 2) },
    } satisfies CleanupTargets;

    expect(await cleanupExpired(targets, AGORA)).toEqual([
      { target: "setups", ok: true, removed: 3 },
      { target: "setupImages", ok: true, removed: 0 },
      { target: "loginTokens", ok: false, error: "banco fora do ar" },
      { target: "sessions", ok: true, removed: 2 },
    ]);
    for (const target of [targets.setups, targets.loginTokens, targets.sessions]) {
      expect(target.deleteExpired).toHaveBeenCalledExactlyOnceWith(AGORA);
    }
  });

  it("a imagem da prévia some junto com o setup expirado; a dos que abrem fica", async () => {
    const repos = repositories();
    expiringAt(ANONYMOUS_SETUP_TTL_MS);
    const expired = (await repos.setups.create({ cena: createEmptyScene(), dono_id: null })).setup;
    const owned = (await repos.setups.create({ cena: createEmptyScene(), dono_id: USER_ID })).setup;
    expiringAt(ANONYMOUS_SETUP_TTL_MS, 1);
    const valid = (await repos.setups.create({ cena: createEmptyScene(), dono_id: null })).setup;
    for (const slug of [expired.slug, owned.slug, valid.slug, "Zz9zZ9zZ9z"]) {
      await repos.setupImages.save(slug, fakeJpeg());
    }

    const results = await cleanupExpired(repos, AGORA);
    // A do setup expirado e a que nem tinha setup (sobra de uma gravação que falhou).
    expect(results[1]).toEqual({ target: "setupImages", ok: true, removed: 2 });
    expect((await repos.setupImages.listSlugs()).sort()).toEqual([owned.slug, valid.slug].sort());
    expect(await repos.setupImages.get(valid.slug)).toEqual(fakeJpeg());
  });

  it("erro ao apagar uma imagem vira um resultado com erro, sem parar os outros", async () => {
    const targets = {
      setups: { deleteExpired: vi.fn(async () => 0), getBySlug: vi.fn(async () => null) },
      setupImages: {
        listSlugs: vi.fn(async () => ["Ab3dE9xYz1"]),
        delete: vi.fn(async (): Promise<void> => {
          throw new Error("disco travado");
        }),
      },
      loginTokens: { deleteExpired: vi.fn(async () => 0) },
      sessions: { deleteExpired: vi.fn(async () => 0) },
    } satisfies CleanupTargets;
    const results = await cleanupExpired(targets, AGORA);
    expect(results[1]).toEqual({ target: "setupImages", ok: false, error: "disco travado" });
    expect(results.map((result) => result.target)).toEqual(["setups", "setupImages", "loginTokens", "sessions"]);
    const log = logger();
    expect(reportCleanup(results, log)).toBe(1);
    expect(log.error).toHaveBeenCalledWith("Erro ao limpar as imagens dos setups: disco travado");
  });
});

describe("reportCleanup", () => {
  it("imprime quantos apagou de cada repositório e devolve 0 quando tudo deu certo", () => {
    const log = logger();
    const code = reportCleanup(
      [
        { target: "setups", ok: true, removed: 2 },
        { target: "loginTokens", ok: true, removed: 0 },
        { target: "sessions", ok: true, removed: 5 },
      ],
      log,
    );
    expect(code).toBe(0);
    expect(log.info.mock.calls).toEqual([
      ["Setups sem dono expirados apagados: 2"],
      ["Tokens de login vencidos apagados: 0"],
      ["Sessões vencidas apagadas: 5"],
    ]);
    expect(log.error).not.toHaveBeenCalled();
  });

  it("relata o erro com o nome do repositório e devolve 1", () => {
    const log = logger();
    const code = reportCleanup(
      [
        { target: "setups", ok: true, removed: 0 },
        { target: "loginTokens", ok: true, removed: 0 },
        { target: "sessions", ok: false, error: "disco cheio" },
      ],
      log,
    );
    expect(code).toBe(1);
    expect(log.error.mock.calls).toEqual([["Erro ao limpar as sessões: disco cheio"]]);
  });
});
