import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface CookieRecord {
  value: string;
  options?: Record<string, unknown>;
}

const jar = vi.hoisted(() => new Map<string, CookieRecord>());
/** O que cada `cookies().delete` recebeu: só o nome ou o objeto com Secure e Path. */
const deletions = vi.hoisted(() => [] as Record<string, unknown>[]);

/** Cabeçalhos do POST da action: por padrão, um clique na própria página do site. */
const request = vi.hoisted(() => ({ headers: {} as Record<string, string> }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(request.headers),
  cookies: async () => ({
    get: (name: string) => {
      const cookie = jar.get(name);
      return cookie ? { name, value: cookie.value } : undefined;
    },
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      jar.set(name, { value, options });
    },
    delete: (cookie: string | { name: string }) => {
      const deletion = typeof cookie === "string" ? { name: cookie } : cookie;
      deletions.push(deletion);
      jar.delete(deletion.name);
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
const { LOGIN_TOKEN_TTL_MS, SESSION_TTL_MS } = await import("@/lib/auth/repository");
const { TOKEN_PATTERN, hashToken } = await import("@/lib/auth/token");
const { MAIL_OUTBOX_FILE } = await import("@/lib/auth/dev-mail-sender");
const { AppUrlError } = await import("@/lib/auth/app-url");
const { CLAIM_SETUP_FIELD, CLAIM_SETUP_VALUE } = await import("@/lib/auth/login-form");
const { LOGIN_BROWSER_COOKIE } = await import("@/lib/auth/login-browser");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const LIMITER_KEY = Symbol.for("setupscape.loginRequestLimiter");
const APP_URL = "https://setupscape.example";
/** Clique na própria página: o Next roda atrás de um proxy e o Origin é o de APP_URL. */
const SAME_ORIGIN_POST = { host: "localhost:3000", origin: APP_URL, "sec-fetch-site": "same-origin" };
/** "Entrar e guardar o setup": o botão manda este campo junto do token. */
const CLAIM = { [CLAIM_SETUP_FIELD]: CLAIM_SETUP_VALUE };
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
  deletions.length = 0;
  request.headers = { ...SAME_ORIGIN_POST };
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

describe("requestLoginAction: pedido que não vem de uma página do site (T76)", () => {
  it.each([
    ["Origin de outro site", { host: "setupscape.example", origin: "https://evil.example" }],
    ["sem Origin", { host: "setupscape.example" }],
    [
      "sem Origin, com Referer do próprio site",
      { host: "setupscape.example", referer: `${APP_URL}/entrar`, "sec-fetch-site": "same-origin" },
    ],
    ["Origin null", { host: "setupscape.example", origin: "null" }],
    [
      "Sec-Fetch-Site cross-site, mesmo com o Origin de APP_URL",
      { host: "setupscape.example", origin: APP_URL, "sec-fetch-site": "cross-site" },
    ],
    [
      "outro subdomínio (same-site)",
      { host: "setupscape.example", origin: "https://app.setupscape.example", "sec-fetch-site": "same-site" },
    ],
  ])("%s: o erro curto do formulário, sem token, sem cookie e sem gastar o limite", async (_, headers) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    request.headers = headers;
    const state = await requestLoginAction(
      INITIAL_LOGIN_REQUEST_STATE,
      form({ email: "dono@example.com", returnTo: "/s/abc" }),
    );
    expect(state).toEqual({ status: "send_failed", email: "dono@example.com" });
    expect(warn).toHaveBeenCalledOnce();
    expect(jar.size).toBe(0);
    await expect(readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8")).rejects.toThrow();
    await expect(readFile(path.join(dir, "login-tokens.json"), "utf8")).rejects.toThrow();

    // O limite de pedidos não contou: da página do site, o mesmo e-mail recebe o link na hora.
    request.headers = { ...SAME_ORIGIN_POST };
    await requestToken("dono@example.com");
    expect(await outboxLinks()).toHaveLength(1);
  });

  it("no desenvolvimento sem APP_URL, o POST da própria página segue mandando o link", async () => {
    vi.stubEnv("APP_URL", "");
    request.headers = {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
    };
    const state = await requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, form({ email: "a@example.com" }));
    expect(state).toEqual({ status: "accepted", email: "a@example.com" });
    expect(jar.has(LOGIN_BROWSER_COOKIE)).toBe(true);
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

  it("em produção, o cookie de sessão sai com Secure (com APP_URL https, também com __Host-)", async () => {
    const token = await requestToken("a@example.com");
    vi.stubEnv("NODE_ENV", "production");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(jar.get(`__Host-${SESSION_COOKIE_NAME}`)?.options).toMatchObject({
      secure: true,
      httpOnly: true,
    });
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

describe("confirmLoginAction com \"Entrar e guardar o setup\" assume o setup salvo sem conta (T13, T57)", () => {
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
    const result = await settle(
      confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })),
    );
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
    const result = await settle(
      confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })),
    );
    expect(result).toEqual({ redirect: `/s/${slug}` });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("cookie com o segredo errado: entra, o setup segue sem dono e o cookie some", async () => {
    const first = await savedHere();
    const second = await savedHere();
    jar.set(first.cookie, { value: second.secret });
    const token = await requestToken("dono@example.com", `/s/${first.slug}`);
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })));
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
    const result = await settle(
      confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })),
    );
    expect(result).toEqual({ redirect: `/s/${slug}` });
    expect((await getSetupRepository().listByOwner("usuario-antigo")).total).toBe(1);
    expect((await getSetupRepository().listByOwner(await ownerOf("dono@example.com"))).total).toBe(0);
  });

  it("retorno para outra página: nenhum setup é assumido, mesmo com cookie", async () => {
    const { slug, cookie } = await savedHere();
    const token = await requestToken("dono@example.com", "/");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })));
    expect(jar.has(cookie)).toBe(true);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("falha ao assumir não desfaz o login: vai para o log e o cookie fica", async () => {
    const { slug, cookie } = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${slug}`);
    vi.spyOn(getSetupRepository(), "claim").mockRejectedValue(new Error("disco cheio"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await settle(
      confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })),
    );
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

  /** Pede o link a partir de `returnTo` e confirma com "Entrar e guardar o setup". */
  async function confirmFrom(returnTo: string, email = "dono@example.com") {
    const token = await requestToken(email, returnTo);
    return settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })));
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

describe("confirmLoginAction: o login sozinho nunca move o setup (T57)", () => {
  const SCENE = {
    ...createEmptyScene(),
    itens: [{ slot: "cadeira" as const, produto_id: "cadeira-a" }],
  };

  /** Setup sem dono, com o segredo no cookie deste navegador (como faz o salvar). */
  async function savedHere(): Promise<{ slug: string; cookie: string; secret: string }> {
    const { setup, segredo } = await getSetupRepository().create({ cena: SCENE, dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    const cookie = `setupscape_edicao_${setup.slug}`;
    jar.set(cookie, { value: segredo });
    return { slug: setup.slug, cookie, secret: segredo };
  }

  async function setupsOf(email: string): Promise<number> {
    const userId = (await getUserRepository().findOrCreateByEmail(email)).id;
    return (await getSetupRepository().listByOwner(userId)).total;
  }

  async function expectStillAnonymous(saved: { slug: string; cookie: string; secret: string }) {
    expect((await getSetupRepository().getBySlug(saved.slug))?.expira_em).not.toBeNull();
    // O cookie fica: a dona do setup ainda pode guardá-lo na própria conta depois.
    expect(jar.get(saved.cookie)?.value).toBe(saved.secret);
  }

  it("\"Só entrar\" (sem o campo de guardar): entra e volta ao setup, que segue sem dono", async () => {
    const saved = await savedHere();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    const token = await requestToken("dono@example.com", `/s/${saved.slug}`);
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(result).toEqual({ redirect: `/s/${saved.slug}` });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect(claim).not.toHaveBeenCalled();
    await expectStillAnonymous(saved);
    expect(await setupsOf("dono@example.com")).toBe(0);
  });

  it.each([
    ["vazio", ""],
    ["outro valor", "nao"],
    ["em maiúsculas", CLAIM_SETUP_VALUE.toUpperCase()],
    ["com espaço", ` ${CLAIM_SETUP_VALUE}`],
  ])("campo de guardar %s não conta como escolha: o setup segue sem dono", async (_, value) => {
    const saved = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${saved.slug}`);
    const fields = { token, [CLAIM_SETUP_FIELD]: value };
    expect(await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form(fields)))).toEqual({
      redirect: `/s/${saved.slug}`,
    });
    await expectStillAnonymous(saved);
  });

  it("\"Entrar e guardar o setup\": o setup passa para a conta do link e o cookie some", async () => {
    const saved = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${saved.slug}`);
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })));
    expect((await getSetupRepository().getBySlug(saved.slug))?.expira_em).toBeNull();
    expect(jar.has(saved.cookie)).toBe(false);
    expect(await setupsOf("dono@example.com")).toBe(1);
  });

  it("slug ou retorno mandados no formulário são ignorados: só o retorno guardado no pedido do link conta", async () => {
    const fromLink = await savedHere();
    const fromForm = await savedHere();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    const token = await requestToken("dono@example.com", `/s/${fromLink.slug}`);
    const fields = {
      token,
      ...CLAIM,
      slug: fromForm.slug,
      returnTo: `/s/${fromForm.slug}`,
      retorno: `/s/${fromForm.slug}`,
      voltar: `/s/${fromForm.slug}`,
    };
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form(fields)));
    expect(result).toEqual({ redirect: `/s/${fromLink.slug}` });
    expect(claim).toHaveBeenCalledOnce();
    expect(claim.mock.calls[0]?.[0]).toMatchObject({ slug: fromLink.slug });
    expect((await getSetupRepository().getBySlug(fromLink.slug))?.expira_em).toBeNull();
    await expectStillAnonymous(fromForm);
    expect(await setupsOf("dono@example.com")).toBe(1);
  });

  it("pedido sem retorno para um setup: \"guardar\" com o slug no formulário não move nada", async () => {
    const saved = await savedHere();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    const token = await requestToken("dono@example.com");
    const fields = { token, ...CLAIM, slug: saved.slug, returnTo: `/s/${saved.slug}` };
    const result = await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form(fields)));
    expect(result).toEqual({ redirect: "/" });
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
    expect(claim).not.toHaveBeenCalled();
    await expectStillAnonymous(saved);
    expect(await setupsOf("dono@example.com")).toBe(0);
  });

  it("campo de guardar repetido: vale o primeiro valor, então \"nao\" antes de \"sim\" não move", async () => {
    const saved = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${saved.slug}`);
    const data = form({ token });
    data.append(CLAIM_SETUP_FIELD, "nao");
    data.append(CLAIM_SETUP_FIELD, CLAIM_SETUP_VALUE);
    expect(await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, data))).toEqual({
      redirect: `/s/${saved.slug}`,
    });
    await expectStillAnonymous(saved);
  });

  it.each([
    ["sem a chave do pedido (nunca pediu link aqui)", null],
    ["com a chave de um pedido próprio, de outro link", "propria"],
  ] as const)(
    "ataque: outra conta pede o link em outro navegador com o retorno do setup daqui; mesmo mandando o campo de guardar, %s, o setup fica",
    async (_, victimKey) => {
      const saved = await savedHere();
      // O pedido sai do navegador de quem ataca: a chave dele fica lá, não aqui.
      const token = await requestToken("atacante@example.com", `/s/${saved.slug}`);
      jar.delete(LOGIN_BROWSER_COOKIE);
      if (victimKey === "propria") await requestToken("vitima@example.com");
      const claim = vi.spyOn(getSetupRepository(), "claim");
      const result = await settle(
        confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })),
      );
      expect(result).toEqual({ redirect: `/s/${saved.slug}` });
      expect(claim).not.toHaveBeenCalled();
      await expectStillAnonymous(saved);
      expect(await setupsOf("atacante@example.com")).toBe(0);
    },
  );

  it("a chave do pedido sai do navegador quando o token é gasto, com ou sem guardar", async () => {
    const first = await savedHere();
    const token = await requestToken("dono@example.com", `/s/${first.slug}`);
    expect(jar.has(LOGIN_BROWSER_COOKIE)).toBe(true);
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(jar.has(LOGIN_BROWSER_COOKIE)).toBe(false);

    const second = await savedHere();
    const again = await requestToken("outro@example.com", `/s/${second.slug}`);
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token: again, ...CLAIM })));
    expect(jar.has(LOGIN_BROWSER_COOKIE)).toBe(false);
    expect((await getSetupRepository().getBySlug(second.slug))?.expira_em).toBeNull();
  });

  it("link inválido não gasta a chave do pedido", async () => {
    await requestToken("dono@example.com");
    const key = jar.get(LOGIN_BROWSER_COOKIE)?.value;
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token: "c".repeat(43) })));
    expect(jar.get(LOGIN_BROWSER_COOKIE)?.value).toBe(key);
  });
});

describe("requestLoginAction grava a chave do pedido neste navegador (T57)", () => {
  async function storedHashes(): Promise<(string | null)[]> {
    const text = await readFile(path.join(dir, "login-tokens.json"), "utf8");
    return (JSON.parse(text) as { login_tokens: { navegador_hash: string | null }[] }).login_tokens.map(
      (record) => record.navegador_hash,
    );
  }

  it("cookie httpOnly, SameSite=Lax, com a vida do link; o token guarda só o hash da chave", async () => {
    const before = Date.now();
    await requestToken("dono@example.com", "/s/abc");
    const cookie = jar.get(LOGIN_BROWSER_COOKIE);
    expect(cookie?.value).toMatch(TOKEN_PATTERN);
    expect(cookie?.options).toMatchObject({ httpOnly: true, sameSite: "lax", secure: false, path: "/" });
    const expires = (cookie?.options?.expires as Date).getTime();
    expect(expires - before).toBeGreaterThanOrEqual(LOGIN_TOKEN_TTL_MS - 5_000);
    expect(expires - before).toBeLessThanOrEqual(LOGIN_TOKEN_TTL_MS + 5_000);
    expect(await storedHashes()).toEqual([hashToken(cookie?.value ?? "")]);
    const file = await readFile(path.join(dir, "login-tokens.json"), "utf8");
    expect(file).not.toContain(cookie?.value);
  });

  it("em produção, o cookie da chave do pedido sai com Secure (com APP_URL https, também com __Host-)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    // Em produção só o e-mail de desenvolvimento explícito grava a caixa de saída.
    vi.stubEnv("DEV_MAIL_IN_PRODUCTION", "1");
    await requestToken("dono@example.com");
    expect(jar.get(`__Host-${LOGIN_BROWSER_COOKIE}`)?.options).toMatchObject({
      secure: true,
      httpOnly: true,
    });
  });

  it("um segundo pedido deste navegador reaproveita a chave: os dois links valem aqui", async () => {
    await requestToken("a@example.com");
    const key = jar.get(LOGIN_BROWSER_COOKIE)?.value ?? "";
    await requestToken("b@example.com");
    expect(jar.get(LOGIN_BROWSER_COOKIE)?.value).toBe(key);
    expect(await storedHashes()).toEqual([hashToken(key), hashToken(key)]);
  });

  it("chave fora do formato no cookie é trocada por uma nova", async () => {
    jar.set(LOGIN_BROWSER_COOKIE, { value: "curto" });
    await requestToken("a@example.com");
    const key = jar.get(LOGIN_BROWSER_COOKIE)?.value ?? "";
    expect(key).toMatch(TOKEN_PATTERN);
    expect(await storedHashes()).toEqual([hashToken(key)]);
  });

  it("e-mail inválido: nenhum cookie", async () => {
    await requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, form({ email: "nada" }));
    expect(jar.has(LOGIN_BROWSER_COOKIE)).toBe(false);
  });
});

describe("confirmLoginAction: pedido que não vem de uma página do site (T57)", () => {
  const SCENE = {
    ...createEmptyScene(),
    itens: [{ slot: "mouse" as const, produto_id: "mouse-a" }],
  };

  it.each([
    ["Origin de outro site", { host: "setupscape.example", origin: "https://evil.example" }],
    ["sem Origin", { host: "setupscape.example" }],
    ["Origin null", { host: "setupscape.example", origin: "null" }],
    [
      "Sec-Fetch-Site cross-site, mesmo com o Origin de APP_URL",
      { host: "setupscape.example", origin: APP_URL, "sec-fetch-site": "cross-site" },
    ],
    [
      "outro subdomínio (same-site)",
      { host: "setupscape.example", origin: "https://app.setupscape.example", "sec-fetch-site": "same-site" },
    ],
    [
      "sem Origin, com Referer do próprio site",
      { host: "setupscape.example", referer: `${APP_URL}/entrar/confirmar`, "sec-fetch-site": "same-origin" },
    ],
  ])("%s: recusa sem abrir sessão, sem gastar o token e sem mover o setup", async (_, headers) => {
    const { setup, segredo } = await getSetupRepository().create({ cena: SCENE, dono_id: null });
    const cookie = `setupscape_edicao_${setup.slug}`;
    jar.set(cookie, { value: segredo ?? "" });
    const token = await requestToken("dono@example.com", `/s/${setup.slug}`);
    const claim = vi.spyOn(getSetupRepository(), "claim");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    request.headers = headers;
    const refused = await settle(
      confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token, ...CLAIM })),
    );
    expect(refused).toEqual({ state: { status: "refused" } });
    expect(warn).toHaveBeenCalledOnce();
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(false);
    expect(jar.get(cookie)?.value).toBe(segredo);
    expect(claim).not.toHaveBeenCalled();
    expect((await getSetupRepository().getBySlug(setup.slug))?.expira_em).not.toBeNull();

    // O link continua valendo: clicado na página do site, entra.
    request.headers = { ...SAME_ORIGIN_POST };
    expect(await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })))).toEqual({
      redirect: `/s/${setup.slug}`,
    });
  });

  it("sem APP_URL no desenvolvimento: Origin com o host do pedido entra", async () => {
    vi.stubEnv("APP_URL", "");
    // O pedido do link sai da mesma página: sem APP_URL, vale o host do pedido.
    request.headers = { host: "localhost:3210", origin: "http://localhost:3210" };
    const token = await requestToken("a@example.com");
    expect(await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })))).toEqual({
      redirect: "/",
    });
  });
});

describe("em produção com APP_URL https, os cookies do login levam __Host- (T76)", () => {
  const LOGIN_COOKIE = `__Host-${LOGIN_BROWSER_COOKIE}`;
  const SESSION_COOKIE = `__Host-${SESSION_COOKIE_NAME}`;

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    // Em produção só o e-mail de desenvolvimento explícito grava a caixa de saída.
    vi.stubEnv("DEV_MAIL_IN_PRODUCTION", "1");
  });

  it("pedir, entrar e sair usam o mesmo nome, e apagam com Secure e Path=/", async () => {
    const token = await requestToken("dono@example.com");
    expect([...jar.keys()]).toEqual([LOGIN_COOKIE]);
    expect(jar.get(LOGIN_COOKIE)?.options).toMatchObject({ secure: true, path: "/" });

    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect([...jar.keys()]).toEqual([SESSION_COOKIE]);
    expect(jar.get(SESSION_COOKIE)?.options).toMatchObject({ secure: true, httpOnly: true, path: "/" });
    expect(deletions).toEqual([{ name: LOGIN_COOKIE, path: "/", secure: true }]);

    const session = jar.get(SESSION_COOKIE)?.value ?? "";
    expect(await getSessionRepository().getUserId(session)).not.toBeNull();
    expect(await settle(signOutAction())).toEqual({ redirect: "/" });
    expect(jar.size).toBe(0);
    expect(deletions.at(-1)).toEqual({ name: SESSION_COOKIE, path: "/", secure: true });
    expect(await getSessionRepository().getUserId(session)).toBeNull();
  });

  it("um cookie de sessão com o nome sem prefixo não é lido: entrar não mexe naquela sessão", async () => {
    const planted = await getSessionRepository().create(
      (await getUserRepository().findOrCreateByEmail("outro@example.com")).id,
    );
    jar.set(SESSION_COOKIE_NAME, { value: planted.token });
    const token = await requestToken("dono@example.com");
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect(await getSessionRepository().getUserId(planted.token)).not.toBeNull();
    const userId = await getSessionRepository().getUserId(jar.get(SESSION_COOKIE)?.value ?? "");
    expect((await getUserRepository().getById(userId ?? ""))?.email).toBe("dono@example.com");
  });

  it("com APP_URL http (build testado localmente), os nomes ficam os de sempre", async () => {
    vi.stubEnv("APP_URL", "http://localhost:3000");
    request.headers = { host: "localhost:3000", origin: "http://localhost:3000" };
    const token = await requestToken("dono@example.com");
    expect([...jar.keys()]).toEqual([LOGIN_BROWSER_COOKIE]);
    await settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, form({ token })));
    expect([...jar.keys()]).toEqual([SESSION_COOKIE_NAME]);
    expect(deletions).toEqual([{ name: LOGIN_BROWSER_COOKIE, path: "/", secure: true }]);
  });
});
