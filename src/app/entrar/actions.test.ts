import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface CookieRecord {
  value: string;
  options?: Record<string, unknown>;
}

const jar = vi.hoisted(() => new Map<string, CookieRecord>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const cookie = jar.get(name);
      return cookie ? { name, value: cookie.value } : undefined;
    },
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      jar.set(name, { value, options });
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
}));

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));

const { confirmLoginAction, requestLoginAction, signOutAction } = await import("./actions");
const { getLoginTokenRepository, getSessionRepository, getSetupRepository, getUserRepository } =
  await import("@/lib/server/repositories");
const { createEmptyScene } = await import("@/lib/scene/schema");
const { INITIAL_CONFIRM_LOGIN_STATE, INITIAL_LOGIN_REQUEST_STATE } = await import(
  "@/lib/auth/login-form"
);
const { SESSION_COOKIE_NAME } = await import("@/lib/auth/session-cookie");
const { SESSION_TTL_MS } = await import("@/lib/auth/repository");
const { TOKEN_PATTERN } = await import("@/lib/auth/token");
const { MAIL_OUTBOX_FILE } = await import("@/lib/auth/dev-mail-sender");
const { AppUrlError } = await import("@/lib/auth/app-url");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const LIMITER_KEY = Symbol.for("setupscape.loginRequestLimiter");
const APP_URL = "https://setupscape.example";
let dir: string;

function resetGlobals() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  delete (globalThis as Record<symbol, unknown>)[LIMITER_KEY];
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

/** Roda a action e devolve para onde ela redirecionou (ou o estado, se não redirecionou). */
async function settle<T>(action: Promise<T>): Promise<{ redirect: string } | { state: T }> {
  try {
    return { state: await action };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirect: error.url };
    throw error;
  }
}

async function outboxLinks(): Promise<string[]> {
  const text = await readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8");
  return text
    .trim()
    .split("\n")
    .map((line) => (JSON.parse(line) as { link: string }).link);
}

async function requestToken(email: string, returnTo?: string): Promise<string> {
  const fields: Record<string, string> = { email };
  if (returnTo !== undefined) fields.returnTo = returnTo;
  const state = await requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, form(fields));
  expect(state.status).toBe("accepted");
  const link = (await outboxLinks()).at(-1) ?? "";
  return new URL(link).searchParams.get("token") ?? "";
}

beforeEach(async () => {
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-entrar-actions-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  vi.stubEnv("APP_URL", APP_URL);
  resetGlobals();
  jar.clear();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetGlobals();
  jar.clear();
  await rm(dir, { recursive: true, force: true });
});

describe("requestLoginAction", () => {
  it("manda o link para APP_URL/entrar/confirmar e devolve o e-mail digitado", async () => {
    const state = await requestLoginAction(
      INITIAL_LOGIN_REQUEST_STATE,
      form({ email: " Dono@Example.com " }),
    );
    expect(state).toEqual({ status: "accepted", email: " Dono@Example.com " });
    const [link] = await outboxLinks();
    const url = new URL(link ?? "");
    expect(`${url.origin}${url.pathname}`).toBe(`${APP_URL}/entrar/confirmar`);
    expect(url.searchParams.get("token")).toMatch(TOKEN_PATTERN);
  });

  it("e-mail inválido: invalid_email, nada na caixa de saída, e o texto volta cortado em 254", async () => {
    const long = "x".repeat(400);
    const state = await requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, form({ email: long }));
    expect(state).toEqual({ status: "invalid_email", email: "x".repeat(254) });
    await expect(readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8")).rejects.toThrow();
  });

  it("sem campo de e-mail: invalid_email e e-mail vazio", async () => {
    const state = await requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, new FormData());
    expect(state).toEqual({ status: "invalid_email", email: "" });
  });

  it("segundo pedido do mesmo e-mail em menos de 60 s: mesma resposta, nenhum e-mail novo", async () => {
    await requestToken("a@example.com");
    const state = await requestLoginAction(
      INITIAL_LOGIN_REQUEST_STATE,
      form({ email: "A@example.com" }),
    );
    expect(state.status).toBe("accepted");
    expect(await outboxLinks()).toHaveLength(1);
  });

  it("em produção sem APP_URL, lança em vez de mandar link com endereço errado", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "");
    await expect(
      requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, form({ email: "a@example.com" })),
    ).rejects.toThrow(AppUrlError);
  });
});

describe("confirmLoginAction", () => {
  it("abre a sessão, grava o cookie seguro e volta para o returnTo", async () => {
    const token = await requestToken("dono@example.com", "/s/abc?x=1#y");
    const before = Date.now();
    const result = await settle(
      confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })),
    );
    expect(result).toEqual({ redirect: "/s/abc?x=1#y" });

    const cookie = jar.get(SESSION_COOKIE_NAME);
    expect(cookie?.value).toMatch(TOKEN_PATTERN);
    expect(cookie?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
    });
    const expires = (cookie?.options?.expires as Date).getTime();
    expect(expires - before).toBeGreaterThanOrEqual(SESSION_TTL_MS - 5_000);
    expect(expires - before).toBeLessThanOrEqual(SESSION_TTL_MS + 5_000);

    const userId = await getSessionRepository().getUserId(cookie?.value ?? "");
    expect((await getUserRepository().getById(userId ?? ""))?.email).toBe("dono@example.com");
  });

  it("sem returnTo, volta para a página inicial", async () => {
    const token = await requestToken("a@example.com");
    expect(await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })))).toEqual({
      redirect: "/",
    });
  });

  it("returnTo perigoso guardado no pedido é descartado: volta para /", async () => {
    const token = await requestToken("a@example.com", "//evil.com");
    expect(await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })))).toEqual({
      redirect: "/",
    });
  });

  it("returnTo com ./ que resolve para //evil.com não vira redirecionamento aberto", async () => {
    // No Chrome, este fluxo terminou em https://evil.com/ depois de clicar em Entrar.
    const token = await requestToken("a@example.com", "/.//evil.com");
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    if (!("redirect" in result)) throw new Error("devia redirecionar");
    const resolved = new URL(result.redirect, APP_URL);
    expect(resolved.origin).toBe(APP_URL);
    expect(resolved.pathname.startsWith("//")).toBe(false);
  });

  it("em produção, o cookie sai com Secure", async () => {
    const token = await requestToken("a@example.com");
    vi.stubEnv("NODE_ENV", "production");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(jar.get(SESSION_COOKIE_NAME)?.options).toMatchObject({ secure: true, httpOnly: true });
  });

  it("apaga a sessão anterior deste navegador ao entrar de novo", async () => {
    const first = await requestToken("a@example.com");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token: first })));
    const previous = jar.get(SESSION_COOKIE_NAME)?.value ?? "";
    expect(await getSessionRepository().getUserId(previous)).not.toBeNull();

    const second = await requestToken("b@example.com");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token: second })));
    const current = jar.get(SESSION_COOKIE_NAME)?.value ?? "";
    expect(current).not.toBe(previous);
    expect(await getSessionRepository().getUserId(previous)).toBeNull();
    const userId = await getSessionRepository().getUserId(current);
    expect((await getUserRepository().getById(userId ?? ""))?.email).toBe("b@example.com");
  });

  it("link já usado: invalid_token, sem mexer no cookie nem na sessão atual", async () => {
    const token = await requestToken("a@example.com");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    const session = jar.get(SESSION_COOKIE_NAME)?.value ?? "";

    const again = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(again).toEqual({ state: { status: "invalid_token" } });
    expect(jar.get(SESSION_COOKIE_NAME)?.value).toBe(session);
    expect(await getSessionRepository().getUserId(session)).not.toBeNull();
  });

  it.each([
    ["vazio", ""],
    ["fora do formato", "abc"],
    ["formato válido mas desconhecido", "c".repeat(43)],
  ])("token %s: invalid_token e nenhum cookie", async (_, token) => {
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(result).toEqual({ state: { status: "invalid_token" } });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(false);
  });

  it("token vencido: invalid_token", async () => {
    const token = await requestToken("a@example.com");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 15 * 60 * 1000);
      const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
      expect(result).toEqual({ state: { status: "invalid_token" } });
    } finally {
      vi.useRealTimers();
    }
    expect(await getLoginTokenRepository().consume(token)).toBeNull();
  });
});

describe("confirmLoginAction assume o setup salvo sem conta (T13)", () => {
  const SCENE = {
    ...createEmptyScene(),
    itens: [{ slot: "monitor" as const, produto_id: "monitor-a", orientacao: "paisagem" as const }],
  };

  /** Setup sem dono, com o segredo no cookie deste navegador (como faz o salvar). */
  async function savedHere(): Promise<{ slug: string; cookie: string; secret: string }> {
    const { setup, segredo } = await getSetupRepository().create({ cena: SCENE, dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    const cookie = `setupscape_edicao_${setup.slug}`;
    jar.set(cookie, { value: segredo });
    return { slug: setup.slug, cookie, secret: segredo };
  }

  async function ownerOf(email: string): Promise<string> {
    return (await getUserRepository().findOrCreateByEmail(email)).id;
  }

  it("login pedido em /s/<slug> com o cookie do segredo: o setup passa para a conta", async () => {
    const { slug, cookie } = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${slug}`);
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(result).toEqual({ redirect: `/s/${slug}` });
    expect(jar.has(cookie)).toBe(false);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).toBeNull();
    const owned = await getSetupRepository().listByOwner(await ownerOf("dono@example.com"));
    expect(owned.setups.map((setup) => setup.slug)).toEqual([slug]);
  });

  it("sem o cookie (link aberto em outro aparelho): entra, mas o setup segue sem dono", async () => {
    const { slug, cookie } = await savedHere();
    jar.delete(cookie);
    const token = await requestToken("dono@example.com", `/s/${slug}`);
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(result).toEqual({ redirect: `/s/${slug}` });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("cookie com o segredo errado: entra, o setup segue sem dono e o cookie some", async () => {
    const first = await savedHere();
    const second = await savedHere();
    jar.set(first.cookie, { value: second.secret });
    const token = await requestToken("dono@example.com", `/s/${first.slug}`);
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect(jar.has(first.cookie)).toBe(false);
    expect((await getSetupRepository().getBySlug(first.slug))?.expira_em).not.toBeNull();
    // O outro setup não é tocado: só o do retorno.
    expect(jar.has(second.cookie)).toBe(true);
    expect((await getSetupRepository().getBySlug(second.slug))?.expira_em).not.toBeNull();
  });

  it("setup que já tem outro dono: entra sem trocar o dono", async () => {
    const { slug, secret } = await savedHere();
    await getSetupRepository().claim({ slug, dono_id: "usuario-antigo", segredo: secret });
    const token = await requestToken("dono@example.com", `/s/${slug}`);
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(result).toEqual({ redirect: `/s/${slug}` });
    expect((await getSetupRepository().listByOwner("usuario-antigo")).total).toBe(1);
    expect((await getSetupRepository().listByOwner(await ownerOf("dono@example.com"))).total).toBe(0);
  });

  it("retorno para outra página: nenhum setup é assumido, mesmo com cookie", async () => {
    const { slug, cookie } = await savedHere();
    const token = await requestToken("dono@example.com", "/");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(jar.has(cookie)).toBe(true);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("falha ao assumir não desfaz o login: vai para o log e o cookie fica", async () => {
    const { slug, cookie } = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${slug}`);
    vi.spyOn(getSetupRepository(), "claim").mockRejectedValue(new Error("disco cheio"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(result).toEqual({ redirect: `/s/${slug}` });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect(jar.has(cookie)).toBe(true);
    expect(error).toHaveBeenCalledOnce();
  });
});

describe("signOutAction", () => {
  it("apaga a sessão no servidor e o cookie, e volta para /", async () => {
    const token = await requestToken("a@example.com");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    const session = jar.get(SESSION_COOKIE_NAME)?.value ?? "";

    expect(await settle(signOutAction())).toEqual({ redirect: "/" });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(false);
    expect(await getSessionRepository().getUserId(session)).toBeNull();
  });

  it("sem sessão, só volta para /", async () => {
    expect(await settle(signOutAction())).toEqual({ redirect: "/" });
  });
});

describe("confirmLoginAction: retorno que não é o link de um setup salvo aqui (T13)", () => {
  const SCENE = {
    ...createEmptyScene(),
    itens: [{ slot: "mouse" as const, produto_id: "mouse-a" }],
  };

  async function savedHere(): Promise<{ slug: string; cookie: string; secret: string }> {
    const { setup, segredo } = await getSetupRepository().create({ cena: SCENE, dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    const cookie = `setupscape_edicao_${setup.slug}`;
    jar.set(cookie, { value: segredo });
    return { slug: setup.slug, cookie, secret: segredo };
  }

  async function confirmFrom(returnTo: string, email = "dono@example.com") {
    const token = await requestToken(email, returnTo);
    return settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
  }

  async function expectUntouched(slug: string, cookie: string, secret: string) {
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect(jar.get(cookie)?.value).toBe(secret);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  }

  it.each([
    ["/s/../x", "/x"],
    ["/s/abc?x", "/s/abc?x"],
    ["/s/ABC", "/s/ABC"],
    ["/s/", "/s/"],
  ])("retorno %s: entra e volta para %s, sem assumir nada", async (returnTo, redirect) => {
    const { slug, cookie, secret } = await savedHere();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    expect(await confirmFrom(returnTo)).toEqual({ redirect });
    expect(claim).not.toHaveBeenCalled();
    await expectUntouched(slug, cookie, secret);
  });

  it("retorno com o slug em outra caixa é outro setup: não assume o salvo aqui", async () => {
    const { slug, cookie, secret } = await savedHere();
    const swapped = [...slug]
      .map((char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase()))
      .join("");
    if (swapped === slug) throw new Error("slug só com dígitos: rode de novo");
    expect(await confirmFrom(`/s/${swapped}`)).toEqual({ redirect: `/s/${swapped}` });
    await expectUntouched(slug, cookie, secret);
  });

  it("retorno para uma subpágina do setup (/s/<slug>/extra): não assume", async () => {
    const { slug, cookie, secret } = await savedHere();
    expect(await confirmFrom(`/s/${slug}/extra`)).toEqual({ redirect: `/s/${slug}/extra` });
    await expectUntouched(slug, cookie, secret);
  });

  it("retorno /s/<slug>?x=1#topo ou /s/../s/<slug>: é o mesmo setup e ele passa para a conta", async () => {
    const first = await savedHere();
    expect(await confirmFrom(`/s/${first.slug}?x=1#topo`)).toEqual({
      redirect: `/s/${first.slug}?x=1#topo`,
    });
    expect(jar.has(first.cookie)).toBe(false);
    expect((await getSetupRepository().getBySlug(first.slug))?.expira_em).toBeNull();

    const second = await savedHere();
    // Outro e-mail: o limite de pedidos por e-mail não deixa pedir dois links seguidos.
    expect(await confirmFrom(`/s/../s/${second.slug}`, "outro@example.com")).toEqual({
      redirect: `/s/${second.slug}`,
    });
    expect((await getSetupRepository().getBySlug(second.slug))?.expira_em).toBeNull();
  });

  it("setup que já é da mesma conta (cookie que sobrou): entra, segue da conta e o cookie some", async () => {
    const { slug, cookie, secret } = await savedHere();
    const userId = (await getUserRepository().findOrCreateByEmail("dono@example.com")).id;
    await getSetupRepository().claim({ slug, dono_id: userId, segredo: secret });
    expect(await confirmFrom(`/s/${slug}`)).toEqual({ redirect: `/s/${slug}` });
    expect(jar.has(cookie)).toBe(false);
    expect((await getSetupRepository().listByOwner(userId)).total).toBe(1);
  });

  it("setup que expirou entre salvar e entrar: entra, nada é assumido e o cookie some", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = new Date("2026-12-04T12:00:00.000Z");
      vi.setSystemTime(start);
      const { slug, cookie } = await savedHere();
      vi.setSystemTime(start.getTime() + 7 * 24 * 60 * 60 * 1000);
      expect(await confirmFrom(`/s/${slug}`)).toEqual({ redirect: `/s/${slug}` });
      expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
      expect(jar.has(cookie)).toBe(false);
      expect(await getSetupRepository().getBySlug(slug)).toBeNull();
      const userId = (await getUserRepository().findOrCreateByEmail("dono@example.com")).id;
      expect((await getSetupRepository().listByOwner(userId)).total).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
