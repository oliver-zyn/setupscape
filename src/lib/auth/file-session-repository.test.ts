import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSIONS_FILE, createFileSessionRepository } from "./file-session-repository";
import { AuthValidationError, SESSION_TTL_MS } from "./repository";
import { TOKEN_PATTERN, generateToken, hashToken } from "./token";

const START = new Date("2026-12-04T12:00:00.000Z").getTime();
const USER_ID = "6f1c1f4e-8f5b-4f7a-9d55-2f1d1b7a0c11";
let now: number;
let dir: string;

function repository() {
  return createFileSessionRepository({ dir, now: () => new Date(now), logger: { warn: () => {} } });
}

async function fileText(): Promise<string> {
  return readFile(path.join(dir, SESSIONS_FILE), "utf8");
}

beforeEach(async () => {
  now = START;
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-sessions-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createFileSessionRepository", () => {
  it("cria a sessão de 30 dias e guarda só o hash do token", async () => {
    const session = await repository().create(USER_ID);
    expect(session.token).toMatch(TOKEN_PATTERN);
    expect(session.expira_em).toBe(new Date(START + SESSION_TTL_MS).toISOString());
    expect(SESSION_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
    const text = await fileText();
    expect(text).not.toContain(session.token);
    expect(JSON.parse(text).sessions).toEqual([
      expect.objectContaining({ token_hash: hashToken(session.token), user_id: USER_ID }),
    ]);
    expect(await repository().getUserId(session.token)).toBe(USER_ID);
  });

  it("vale até um milissegundo antes de vencer e não vale no instante do vencimento", async () => {
    const { token } = await repository().create(USER_ID);
    now = START + SESSION_TTL_MS - 1;
    expect(await repository().getUserId(token)).toBe(USER_ID);
    now = START + SESSION_TTL_MS;
    expect(await repository().getUserId(token)).toBeNull();
  });

  it("delete apaga só aquela sessão", async () => {
    const first = await repository().create(USER_ID);
    const second = await repository().create(USER_ID);
    await repository().delete(first.token);
    expect(await repository().getUserId(first.token)).toBeNull();
    expect(await repository().getUserId(second.token)).toBe(USER_ID);
    await expect(repository().delete(first.token)).resolves.toBeUndefined();
    await expect(repository().delete("lixo")).resolves.toBeUndefined();
  });

  it("token desconhecido ou fora do formato devolve null", async () => {
    await repository().create(USER_ID);
    expect(await repository().getUserId("a".repeat(43))).toBeNull();
    expect(await repository().getUserId("")).toBeNull();
  });

  it("criar tira as vencidas; deleteExpired conta quantas saíram", async () => {
    await repository().create(USER_ID);
    now = START + SESSION_TTL_MS;
    await repository().create(USER_ID);
    expect(JSON.parse(await fileText()).sessions).toHaveLength(1);
    expect(await repository().deleteExpired(new Date(now + SESSION_TTL_MS))).toBe(1);
  });

  it("recusa id de usuário fora do formato", async () => {
    await expect(repository().create("../x")).rejects.toThrow(AuthValidationError);
  });
});

const OTHER_USER_ID = "7a2b3c4d-1e2f-4a5b-8c9d-0e1f2a3b4c5d";

function otherInstance() {
  return createFileSessionRepository({ dir, now: () => new Date(now), logger: { warn: () => {} } });
}

describe("createFileSessionRepository: tokens e concorrência", () => {
  it("token adulterado não acha a sessão e delete com ele não apaga a verdadeira", async () => {
    const { token } = await repository().create(USER_ID);
    const tampered = `${token.slice(0, 10)}${token[10] === "A" ? "B" : "A"}${token.slice(11)}`;
    expect(await repository().getUserId(tampered)).toBeNull();
    expect(await repository().getUserId(`${token}\n`)).toBeNull();
    await repository().delete(tampered);
    expect(await repository().getUserId(token)).toBe(USER_ID);
  });

  it("criar e apagar ao mesmo tempo, em instâncias diferentes, não perde gravação", async () => {
    const old = await repository().create(USER_ID);
    const [, ...created] = await Promise.all([
      otherInstance().delete(old.token),
      ...Array.from({ length: 10 }, (_, i) =>
        (i % 2 ? repository() : otherInstance()).create(i % 3 ? USER_ID : OTHER_USER_ID),
      ),
    ]);
    expect(await repository().getUserId(old.token)).toBeNull();
    const owners = await Promise.all(
      created.map((session) => repository().getUserId((session as { token: string }).token)),
    );
    expect(owners).toEqual(Array.from({ length: 10 }, (_, i) => (i % 3 ? USER_ID : OTHER_USER_ID)));
    expect(JSON.parse(await fileText()).sessions).toHaveLength(10);
  });

  it("dois deletes simultâneos da mesma sessão terminam sem erro e não tocam nas outras", async () => {
    const a = await repository().create(USER_ID);
    const b = await repository().create(OTHER_USER_ID);
    await Promise.all([repository().delete(a.token), otherInstance().delete(a.token)]);
    expect(await repository().getUserId(a.token)).toBeNull();
    expect(await repository().getUserId(b.token)).toBe(OTHER_USER_ID);
  });
});

describe("createFileSessionRepository: deleteExpired", () => {
  it("no instante exato do vencimento conta como vencida; 1 ms antes não", async () => {
    const { token } = await repository().create(USER_ID);
    expect(await repository().deleteExpired(new Date(START + SESSION_TTL_MS - 1))).toBe(0);
    expect(await repository().getUserId(token)).toBe(USER_ID);
    expect(await repository().deleteExpired(new Date(START + SESSION_TTL_MS))).toBe(1);
    expect(JSON.parse(await fileText())).toEqual({ sessions: [] });
  });

  it("tira só as vencidas", async () => {
    await repository().create(USER_ID);
    now = START + 24 * 60 * 60 * 1000;
    const fresh = await repository().create(OTHER_USER_ID);
    expect(await repository().deleteExpired(new Date(START + SESSION_TTL_MS))).toBe(1);
    now = START + SESSION_TTL_MS;
    expect(await repository().getUserId(fresh.token)).toBe(OTHER_USER_ID);
  });

  it("sem arquivo, nada cria o arquivo: deleteExpired devolve 0, getUserId null, delete passa", async () => {
    const token = generateToken();
    expect(await repository().deleteExpired(new Date(START))).toBe(0);
    expect(await repository().getUserId(token)).toBeNull();
    await expect(repository().delete(token)).resolves.toBeUndefined();
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("createFileSessionRepository: arquivo em disco", () => {
  it("persiste entre instâncias", async () => {
    const { token } = await otherInstance().create(USER_ID);
    expect(await createFileSessionRepository({ dir, now: () => new Date(now) }).getUserId(token)).toBe(
      USER_ID,
    );
  });

  it("nenhum token em texto puro em nenhum arquivo da pasta, e sem temporários sobrando", async () => {
    const tokens: string[] = [];
    for (let i = 0; i < 5; i += 1) tokens.push((await repository().create(USER_ID)).token);
    await repository().delete(tokens[0] ?? "");
    expect(await readdir(dir)).toEqual([SESSIONS_FILE]);
    const text = await fileText();
    for (const token of tokens) expect(text).not.toContain(token);
    const stored = JSON.parse(text).sessions as { token_hash: string }[];
    expect(stored.map((item) => item.token_hash)).toEqual(tokens.slice(1).map(hashToken));
  });

  it("JSON corrompido: guarda à parte, recomeça vazio e volta a funcionar", async () => {
    const warn = vi.fn<(message: string) => void>();
    await writeFile(path.join(dir, SESSIONS_FILE), "\u0000\u0001 não é json");
    const repo = createFileSessionRepository({ dir, now: () => new Date(now), logger: { warn } });
    expect(await repo.getUserId(generateToken())).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("estava ilegível"));
    expect((await readdir(dir)).some((file) => file.startsWith("sessions.corrompido-"))).toBe(true);
    const { token } = await repo.create(USER_ID);
    expect(await repo.getUserId(token)).toBe(USER_ID);
  });

  it.each([
    ["user_id fora do formato", { user_id: "../admin" }],
    ["vencimento ilegível", { expira_em: "nunca" }],
    ["hash em maiúsculas", { token_hash: "A".repeat(64) }],
  ])("registro adulterado (%s) é ignorado e continua no arquivo", async (_, change) => {
    const token = generateToken();
    const warn = vi.fn<(message: string) => void>();
    const bad = {
      token_hash: hashToken(token),
      user_id: USER_ID,
      criado_em: new Date(START).toISOString(),
      expira_em: new Date(START + SESSION_TTL_MS).toISOString(),
      ...change,
    };
    await writeFile(path.join(dir, SESSIONS_FILE), JSON.stringify({ sessions: [bad] }));
    const repo = createFileSessionRepository({ dir, now: () => new Date(now), logger: { warn } });
    expect(await repo.getUserId(token)).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("1 registro(s)"));
    await repo.create(USER_ID);
    expect(JSON.parse(await fileText()).sessions).toContainEqual(bad);
  });
});
