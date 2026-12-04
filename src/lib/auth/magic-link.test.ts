import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { MAIL_OUTBOX_FILE, createDevMailSender } from "./dev-mail-sender";
import { createFileLoginTokenRepository, LOGIN_TOKENS_FILE } from "./file-login-token-repository";
import { createFileSessionRepository, SESSIONS_FILE } from "./file-session-repository";
import { USERS_FILE, createFileUserRepository } from "./file-user-repository";
import type { MailMessage } from "./mail";
import {
  LOGIN_CONFIRM_PATH,
  buildMagicLink,
  confirmMagicLink,
  requestMagicLink,
  resolveSessionUser,
  type RequestMagicLinkDeps,
} from "./magic-link";
import { createRateLimiter } from "./rate-limit";
import { LOGIN_TOKEN_TTL_MS } from "./repository";
import { TOKEN_PATTERN } from "./token";

const APP_URL = "https://setupscape.example";
let dir: string;
let sent: MailMessage[];
let errorLog: Mock<(message: string) => void>;

function repositories() {
  const logger = { warn: () => {} };
  return {
    tokens: createFileLoginTokenRepository({ dir, logger }),
    users: createFileUserRepository({ dir, logger }),
    sessions: createFileSessionRepository({ dir, logger }),
  };
}

function requestDeps(overrides: Partial<RequestMagicLinkDeps> = {}): RequestMagicLinkDeps {
  return {
    tokens: repositories().tokens,
    sendMail: async (message) => {
      sent.push(message);
    },
    limiter: createRateLimiter({ intervalMs: 60_000 }),
    appUrl: APP_URL,
    logger: { error: errorLog },
    ...overrides,
  };
}

/** Token que veio no link do último e-mail. */
function tokenFromLastMail(): string {
  const link = new URL(sent.at(-1)?.link ?? "");
  return link.searchParams.get("token") ?? "";
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-login-"));
  sent = [];
  errorLog = vi.fn<(message: string) => void>();
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("buildMagicLink", () => {
  it("monta APP_URL + /entrar/confirmar?token=...", () => {
    const token = "a".repeat(43);
    expect(buildMagicLink(APP_URL, token)).toBe(`${APP_URL}${LOGIN_CONFIRM_PATH}?token=${token}`);
    expect(buildMagicLink("http://localhost:3000", token)).toBe(
      `http://localhost:3000/entrar/confirmar?token=${token}`,
    );
  });
});

describe("requestMagicLink", () => {
  it("manda um e-mail para o endereço normalizado com o link certo", async () => {
    const result = await requestMagicLink({ email: " Dono@Example.com " }, requestDeps());
    expect(result).toEqual({ status: "accepted" });
    expect(sent).toHaveLength(1);
    const [message] = sent;
    expect(message?.para).toBe("dono@example.com");
    const link = new URL(message?.link ?? "");
    expect(`${link.origin}${link.pathname}`).toBe(`${APP_URL}/entrar/confirmar`);
    expect(tokenFromLastMail()).toMatch(TOKEN_PATTERN);
    expect(message?.texto).toContain(message?.link);
  });

  it("e-mail inválido não cria token nem manda nada", async () => {
    const result = await requestMagicLink({ email: "não é e-mail" }, requestDeps());
    expect(result).toEqual({ status: "invalid_email" });
    expect(sent).toHaveLength(0);
    await expect(readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8")).rejects.toThrow();
  });

  it("um pedido por e-mail a cada 60 s; o repetido recebe a mesma resposta genérica", async () => {
    let now = 0;
    const deps = requestDeps({ limiter: createRateLimiter({ intervalMs: 60_000, now: () => now }) });
    expect(await requestMagicLink({ email: "a@example.com" }, deps)).toEqual({ status: "accepted" });
    expect(await requestMagicLink({ email: "A@example.com" }, deps)).toEqual({ status: "accepted" });
    expect(sent).toHaveLength(1);
    expect(await requestMagicLink({ email: "b@example.com" }, deps)).toEqual({ status: "accepted" });
    now = 60_000;
    expect(await requestMagicLink({ email: "a@example.com" }, deps)).toEqual({ status: "accepted" });
    expect(sent.map((message) => message.para)).toEqual([
      "a@example.com",
      "b@example.com",
      "a@example.com",
    ]);
  });

  it("falha no envio: avisa, libera o limite e não põe o token no log", async () => {
    let failingToken = "";
    const deps = requestDeps({
      sendMail: async (message) => {
        failingToken = new URL(message.link ?? "").searchParams.get("token") ?? "";
        throw new Error(`serviço recusou ${message.link}`);
      },
    });
    expect(await requestMagicLink({ email: "a@example.com" }, deps)).toEqual({
      status: "send_failed",
    });
    expect(failingToken).toMatch(TOKEN_PATTERN);
    expect(errorLog).toHaveBeenCalledOnce();
    expect(errorLog.mock.calls[0]?.[0]).not.toContain(failingToken);
    expect(errorLog.mock.calls[0]?.[0]).toContain("[token]");

    const retry = requestDeps({ limiter: deps.limiter });
    expect(await requestMagicLink({ email: "a@example.com" }, retry)).toEqual({ status: "accepted" });
    expect(sent).toHaveLength(1);
  });

  it("guarda o returnTo válido e descarta um perigoso", async () => {
    const deps = requestDeps();
    await requestMagicLink({ email: "a@example.com", returnTo: "/s/abc" }, deps);
    const good = await confirmMagicLink(tokenFromLastMail(), repositories());
    expect(good).toMatchObject({ ok: true, returnTo: "/s/abc" });

    await requestMagicLink({ email: "b@example.com", returnTo: "//evil.com" }, deps);
    const bad = await confirmMagicLink(tokenFromLastMail(), repositories());
    expect(bad).toMatchObject({ ok: true, returnTo: null });
  });

  it("com o e-mail de desenvolvimento, o token só aparece no outbox e no aviso do console", async () => {
    const info = vi.fn<(message: string) => void>();
    const mail = createDevMailSender({ dir, logger: { info } });
    await requestMagicLink(
      { email: "a@example.com" },
      requestDeps({ sendMail: (message) => mail.send(message) }),
    );
    const outbox = JSON.parse((await readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8")).trim());
    const token = new URL(outbox.link).searchParams.get("token") ?? "";
    expect(token).toMatch(TOKEN_PATTERN);
    expect(outbox.link).toBe(buildMagicLink(APP_URL, token));
    expect(await readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8")).not.toContain(token);
    expect(errorLog).not.toHaveBeenCalled();
  });
});

describe("confirmMagicLink", () => {
  it("consome o token, cria a conta e abre uma sessão", async () => {
    await requestMagicLink({ email: "Dono@Example.com" }, requestDeps());
    const repos = repositories();
    const result = await confirmMagicLink(tokenFromLastMail(), repos);
    if (!result.ok) throw new Error("devia entrar");
    expect(result.user.email).toBe("dono@example.com");
    expect(result.returnTo).toBeNull();
    expect(result.session.token).toMatch(TOKEN_PATTERN);
    expect(await resolveSessionUser(result.session.token, repos)).toEqual(result.user);
    const sessionsText = await readFile(path.join(dir, SESSIONS_FILE), "utf8");
    expect(sessionsText).not.toContain(result.session.token);
  });

  it("o mesmo link não entra duas vezes", async () => {
    await requestMagicLink({ email: "a@example.com" }, requestDeps());
    const token = tokenFromLastMail();
    expect((await confirmMagicLink(token, repositories())).ok).toBe(true);
    expect(await confirmMagicLink(token, repositories())).toEqual({
      ok: false,
      reason: "invalid_token",
    });
  });

  it("entrar de novo com o mesmo e-mail usa a mesma conta", async () => {
    const deps = requestDeps({ limiter: createRateLimiter({ intervalMs: 0 }) });
    await requestMagicLink({ email: "a@example.com" }, deps);
    const first = await confirmMagicLink(tokenFromLastMail(), repositories());
    await requestMagicLink({ email: "A@EXAMPLE.COM" }, deps);
    const second = await confirmMagicLink(tokenFromLastMail(), repositories());
    if (!first.ok || !second.ok) throw new Error("devia entrar");
    expect(second.user.id).toBe(first.user.id);
    expect(second.session.token).not.toBe(first.session.token);
  });

  it.each([undefined, "", "curto", "a".repeat(43), 42])("recusa o token %s", async (token) => {
    expect(await confirmMagicLink(token, repositories())).toEqual({
      ok: false,
      reason: "invalid_token",
    });
  });
});

describe("resolveSessionUser", () => {
  it("sem cookie, com token fora do formato ou com sessão desconhecida, devolve null", async () => {
    const repos = repositories();
    expect(await resolveSessionUser(undefined, repos)).toBeNull();
    expect(await resolveSessionUser("lixo", repos)).toBeNull();
    expect(await resolveSessionUser("a".repeat(43), repos)).toBeNull();
  });

  it("depois de apagar a sessão (sair), devolve null", async () => {
    await requestMagicLink({ email: "a@example.com" }, requestDeps());
    const repos = repositories();
    const result = await confirmMagicLink(tokenFromLastMail(), repos);
    if (!result.ok) throw new Error("devia entrar");
    await repos.sessions.delete(result.session.token);
    expect(await resolveSessionUser(result.session.token, repos)).toBeNull();
  });
});

async function exists(file: string): Promise<boolean> {
  return (await readdir(dir)).includes(file);
}

describe("requestMagicLink: casos de borda", () => {
  it.each([
    ["undefined", undefined],
    ["número", 42],
    ["com cabeçalho injetado", "a@example.com\r\nBcc: b@example.com"],
    ["acima de 254 caracteres", `${"a".repeat(64)}@${"b".repeat(187)}.com`],
    ["com acento", "usuário@exemplo.com"],
  ])("e-mail inválido (%s): não cria token, não manda nada e não gasta o limite", async (_, email) => {
    const limiter = createRateLimiter({ intervalMs: 60_000 });
    expect(await requestMagicLink({ email }, requestDeps({ limiter }))).toEqual({
      status: "invalid_email",
    });
    expect(sent).toHaveLength(0);
    expect(await readdir(dir)).toEqual([]);
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
  });

  it("pedido repetido dentro do limite não cria um segundo token", async () => {
    const deps = requestDeps();
    await requestMagicLink({ email: "a@example.com" }, deps);
    await requestMagicLink({ email: " A@Example.com" }, deps);
    const stored = JSON.parse(await readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8"));
    expect(stored.login_tokens).toHaveLength(1);
  });

  it("falha com erro que não é Error (texto com o link) também não põe o token no log", async () => {
    let token = "";
    const deps = requestDeps({
      sendMail: async (message) => {
        token = new URL(message.link ?? "").searchParams.get("token") ?? "";
        throw `recusado: ${message.link}`;
      },
    });
    expect(await requestMagicLink({ email: "a@example.com" }, deps)).toEqual({ status: "send_failed" });
    expect(token).toMatch(TOKEN_PATTERN);
    const logged = errorLog.mock.calls.map((call) => call[0]).join("\n");
    expect(logged).not.toContain(token);
  });

  it("falha ao gravar o token: send_failed, nada enviado e o limite liberado", async () => {
    const limiter = createRateLimiter({ intervalMs: 60_000 });
    const deps = requestDeps({
      limiter,
      tokens: {
        create: async () => {
          throw new Error("disco cheio");
        },
      },
    });
    expect(await requestMagicLink({ email: "a@example.com" }, deps)).toEqual({ status: "send_failed" });
    expect(sent).toHaveLength(0);
    expect(errorLog).toHaveBeenCalledWith(expect.stringContaining("disco cheio"));
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
  });

  it("a conta só é criada na confirmação, não no pedido", async () => {
    await requestMagicLink({ email: "novo@example.com" }, requestDeps());
    expect(await exists(USERS_FILE)).toBe(false);
    expect(await exists(SESSIONS_FILE)).toBe(false);
    const result = await confirmMagicLink(tokenFromLastMail(), repositories());
    expect(result.ok).toBe(true);
    const users = JSON.parse(await readFile(path.join(dir, USERS_FILE), "utf8")).users;
    expect(users).toEqual([expect.objectContaining({ email: "novo@example.com" })]);
  });
});

describe("confirmMagicLink: casos de borda", () => {
  function clockedRepositories(clock: () => Date) {
    const logger = { warn: () => {} };
    return {
      tokens: createFileLoginTokenRepository({ dir, now: clock, logger }),
      users: createFileUserRepository({ dir, now: clock, logger }),
      sessions: createFileSessionRepository({ dir, now: clock, logger }),
    };
  }

  it("token vencido (15 min): invalid_token, sem criar conta nem sessão", async () => {
    let now = new Date("2026-12-04T12:00:00.000Z").getTime();
    const repos = clockedRepositories(() => new Date(now));
    await requestMagicLink({ email: "a@example.com" }, requestDeps({ tokens: repos.tokens }));
    now += LOGIN_TOKEN_TTL_MS;
    expect(await confirmMagicLink(tokenFromLastMail(), repos)).toEqual({
      ok: false,
      reason: "invalid_token",
    });
    expect(await exists(USERS_FILE)).toBe(false);
    expect(await exists(SESSIONS_FILE)).toBe(false);
  });

  it("token já usado: a segunda vez não cria outra sessão", async () => {
    await requestMagicLink({ email: "a@example.com" }, requestDeps());
    const token = tokenFromLastMail();
    await confirmMagicLink(token, repositories());
    await confirmMagicLink(token, repositories());
    const sessions = JSON.parse(await readFile(path.join(dir, SESSIONS_FILE), "utf8")).sessions;
    expect(sessions).toHaveLength(1);
  });

  it("dois cliques simultâneos no mesmo link: só um entra", async () => {
    await requestMagicLink({ email: "a@example.com" }, requestDeps());
    const token = tokenFromLastMail();
    const results = await Promise.all([
      confirmMagicLink(token, repositories()),
      confirmMagicLink(token, repositories()),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const sessions = JSON.parse(await readFile(path.join(dir, SESSIONS_FILE), "utf8")).sessions;
    expect(sessions).toHaveLength(1);
  });

  it("token inexistente com formato válido não cria conta nem sessão", async () => {
    expect(await confirmMagicLink("b".repeat(43), repositories())).toEqual({
      ok: false,
      reason: "invalid_token",
    });
    expect(await readdir(dir)).toEqual([]);
  });
});
