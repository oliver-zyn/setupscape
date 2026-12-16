// Expiração do link de 7 dias, ponta a ponta e com relógio controlado: salvar
// pela action, abrir /s/<slug> pela página, copiar com ?base e assumir pelo
// botão ou ao entrar. O "navegador" daqui guarda os cookies como um de
// verdade: passa cada `set` pelo serializador do Next (Set-Cookie, com o
// Expires em segundos) e esquece o cookie no instante em que ele vence.
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface BrowserCookie {
  value: string;
  expires?: Date;
}

const browser = vi.hoisted(() => ({
  cookies: new Map<string, BrowserCookie>(),
  /** Cada cabeçalho Set-Cookie que as actions mandaram, na ordem. */
  setCookie: [] as string[],
  /** Cabeçalhos do pedido (host, x-forwarded-*; nas actions, o Origin da página). */
  requestHeaders: { host: "localhost:3210" } as Record<string, string>,
}));

vi.mock("next/headers", async () => {
  const { parseSetCookie, stringifyCookie } = await import(
    "next/dist/compiled/@edge-runtime/cookies"
  );
  function store(header: string) {
    browser.setCookie.push(header);
    const parsed = parseSetCookie(header);
    if (!parsed) throw new Error(`Set-Cookie ilegível: ${header}`);
    // parseSetCookie devolve o Expires como Date (o tipo também aceita número).
    const expires = parsed.expires === undefined ? undefined : new Date(parsed.expires);
    if (expires !== undefined && expires.getTime() <= Date.now()) {
      browser.cookies.delete(parsed.name);
    } else {
      browser.cookies.set(parsed.name, { value: parsed.value, expires });
    }
  }
  return {
    // A página monta os links com a origem pública: APP_URL é definida no beforeEach.
    headers: async () => new Headers(browser.requestHeaders),
    cookies: async () => ({
      get: (name: string) => {
        const cookie = browser.cookies.get(name);
        if (!cookie) return undefined;
        if (cookie.expires !== undefined && cookie.expires.getTime() <= Date.now()) {
          browser.cookies.delete(name);
          return undefined;
        }
        return { name, value: cookie.value };
      },
      // Os que ainda valem, na ordem em que entraram (como o cabeçalho Cookie).
      getAll: () =>
        [...browser.cookies]
          .filter(([, cookie]) => cookie.expires === undefined || cookie.expires.getTime() > Date.now())
          .map(([name, cookie]) => ({ name, value: cookie.value })),
      set: (name: string, value: string, options: Record<string, unknown> = {}) => {
        store(stringifyCookie({ name, value, path: "/", ...options }));
      },
      // Como o ResponseCookies do Next: valor vazio, Expires em 1970 e Path=/
      // (com o objeto, os atributos dele, como Secure, vão junto).
      delete: (cookie: string | { name: string }) => {
        const options = typeof cookie === "string" ? { name: cookie } : cookie;
        store(stringifyCookie({ path: "/", ...options, value: "", expires: new Date(0) }));
      },
    }),
  };
});

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}

class NotFoundSignal extends Error {
  constructor() {
    super("notFound");
  }
}

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
  notFound: () => {
    throw new NotFoundSignal();
  },
}));

const { claimSetupAction, saveSetupAction } = await import("./actions");
const { default: SharedSetupPage, generateMetadata } = await import("./[slug]/page");
const { ShareActions } = await import("@/components/share/ShareActions");
const { SetupPageShell } = await import("@/components/setup-page/SetupPageShell");
const { AppUrlError, DEV_APP_URL } = await import("@/lib/auth/app-url");
const { SETUPS_FILE } = await import("@/lib/setups/file-repository");
const { confirmLoginAction, requestLoginAction } = await import("../entrar/actions");
const { ExpirationNotice } = await import("@/components/share/ExpirationNotice");
const { getSessionRepository, getSetupRepository, getUserRepository } = await import(
  "@/lib/server/repositories"
);
const {
  CLAIM_SETUP_FIELD,
  CLAIM_SETUP_VALUE,
  INITIAL_CONFIRM_LOGIN_STATE,
  INITIAL_LOGIN_REQUEST_STATE,
} = await import("@/lib/auth/login-form");
const { SESSION_COOKIE_NAME } = await import("@/lib/auth/session-cookie");
const { MAIL_OUTBOX_FILE } = await import("@/lib/auth/dev-mail-sender");
const { INITIAL_SAVE_SETUP_STATE, SCENE_FIELD, TITLE_FIELD } = await import(
  "@/lib/setups/save-form"
);
const { ANONYMOUS_SETUP_TTL_MS } = await import("@/lib/setups/expiration");
const { loadBaseScene } = await import("@/lib/setups/shared-setup");
const { createEmptyScene } = await import("@/lib/scene/schema");

type ExpirationNoticeProps = Parameters<typeof ExpirationNotice>[0];

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const LIMITER_KEY = Symbol.for("setupscape.loginRequestLimiter");
const EDIT_PREFIX = "setupscape_edicao_";
const DAY_MS = 24 * 60 * 60 * 1000;
/** Milissegundos zerados: o Expires do cookie (em segundos) cai exatamente em expira_em. */
const START = new Date("2026-12-04T12:00:00.000Z");
const EXPIRES_AT = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);

const SCENE = {
  ...createEmptyScene(),
  itens: [
    { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }, { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
    { slot: "extra", tipo: "planta" },
  ],
};

let dir: string;

function resetGlobals() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  delete (globalThis as Record<symbol, unknown>)[LIMITER_KEY];
}

function at(time: Date | number) {
  vi.setSystemTime(time);
}

async function settle<T>(action: Promise<T>): Promise<{ redirect: string } | { state: T }> {
  try {
    return { state: await action };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirect: error.url };
    throw error;
  }
}

async function save(scene: unknown = SCENE): Promise<string> {
  const data = new FormData();
  data.set(SCENE_FIELD, JSON.stringify(scene));
  const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data));
  const slug = "redirect" in result ? /^\/s\/([0-9A-Za-z]{10})$/.exec(result.redirect)?.[1] : null;
  if (!slug) throw new Error(`esperava ir para /s/<slug>: ${JSON.stringify(result)}`);
  return slug;
}

async function signIn(email = "dono@example.com"): Promise<string> {
  const user = await getUserRepository().findOrCreateByEmail(email);
  const session = await getSessionRepository().create(user.id);
  browser.cookies.set(SESSION_COOKIE_NAME, { value: session.token });
  return user.id;
}

/** Pede o link a partir de `returnTo` e confirma com "Entrar e guardar o setup". */
async function signInByMagicLink(email: string, returnTo: string) {
  const request = new FormData();
  request.set("email", email);
  request.set("returnTo", returnTo);
  expect((await requestLoginAction(INITIAL_LOGIN_REQUEST_STATE, request)).status).toBe("accepted");
  const outbox = await readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8");
  const link = (JSON.parse(outbox.trim().split("\n").at(-1) ?? "{}") as { link: string }).link;
  const confirm = new FormData();
  confirm.set("token", new URL(link).searchParams.get("token") ?? "");
  confirm.set(CLAIM_SETUP_FIELD, CLAIM_SETUP_VALUE);
  return settle(confirmLoginAction(INITIAL_CONFIRM_LOGIN_STATE, confirm));
}

/** O navegador ainda manda o cookie do segredo deste slug (existe e não venceu)? */
function hasEditCookie(slug: string): boolean {
  const cookie = browser.cookies.get(`${EDIT_PREFIX}${slug}`);
  return cookie !== undefined && (cookie.expires?.getTime() ?? Infinity) > Date.now();
}

/** Abre /s/<slug> como o Next: null se a página chamou notFound(). */
async function openSharedPage(slug: string): Promise<unknown> {
  try {
    return await SharedSetupPage({
      params: Promise.resolve({ slug }),
      searchParams: Promise.resolve({}),
    });
  } catch (error) {
    if (error instanceof NotFoundSignal) return null;
    throw error;
  }
}

/** As props do primeiro elemento do tipo dado, procurando em todas as props (os espaços da casca). */
function findProps<P>(node: unknown, type: unknown, seen = new Set<unknown>()): P | undefined {
  if (node === null || typeof node !== "object" || seen.has(node)) return undefined;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findProps<P>(child, type, seen);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  if (node.type === type) return node.props as P;
  for (const value of Object.values(node.props as Record<string, unknown>)) {
    const found = findProps<P>(value, type, seen);
    if (found) return found;
  }
  return undefined;
}

interface ActionsProps {
  href: string;
  card: { link: string; title: string | null };
}

/** O título grande da página (o h1 da casca). */
function heading(page: unknown): string | undefined {
  return findProps<{ heading: string }>(page, SetupPageShell)?.heading;
}

async function expirationNotice(slug: string): Promise<ExpirationNoticeProps | undefined> {
  const page = await openSharedPage(slug);
  expect(page, `/s/${slug} deveria abrir`).not.toBeNull();
  return findProps<ExpirationNoticeProps>(page, ExpirationNotice);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(START);
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-expiration-flow-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  vi.stubEnv("APP_URL", "https://setupscape.example");
  resetGlobals();
  browser.cookies.clear();
  browser.setCookie.length = 0;
  browser.requestHeaders = { host: "localhost:3210", origin: "http://localhost:3210" };
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetGlobals();
  browser.cookies.clear();
  await rm(dir, { recursive: true, force: true });
});

describe("setup salvo sem conta", () => {
  it("expira_em é a criação + 7 dias e o cookie do segredo vence no mesmo instante", async () => {
    const slug = await save();
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).toBe(EXPIRES_AT.toISOString());
    expect(browser.setCookie).toHaveLength(1);
    expect(browser.setCookie[0]).toMatch(
      new RegExp(
        `^${EDIT_PREFIX}${slug}=[A-Za-z0-9_-]{43}; Path=/; ` +
          `Expires=${EXPIRES_AT.toUTCString()}; HttpOnly; SameSite=lax$`,
      ),
    );
  });

  it("abre até 1 ms antes de expira_em, com o aviso e o caminho para guardar na conta", async () => {
    const slug = await save();
    at(EXPIRES_AT.getTime() - 1);
    expect(await getSetupRepository().getBySlug(slug)).not.toBeNull();
    expect(hasEditCookie(slug)).toBe(true);
    expect(await expirationNotice(slug)).toMatchObject({
      expiresLabel: "11 de dezembro de 2026 às 09:00",
      claimMode: "login",
      loginHref: `/entrar?voltar=%2Fs%2F${slug}`,
    });
    expect(await loadBaseScene(slug, getSetupRepository)).toMatchObject({ status: "copied" });
  });

  it("a partir de expira_em: 404 na página, ?base vazio e o cookie já sumiu", async () => {
    const slug = await save();
    at(EXPIRES_AT);
    expect(await getSetupRepository().getBySlug(slug)).toBeNull();
    expect(await openSharedPage(slug)).toBeNull();
    expect(await loadBaseScene(slug, getSetupRepository)).toEqual({
      status: "missing",
      scene: createEmptyScene(),
    });
    expect(hasEditCookie(slug)).toBe(false);
  });

  it("depois de expirar, ninguém assume: sem o cookie, no_secret; com um cookie que sobrou, not_found", async () => {
    const slug = await save();
    const secret = browser.cookies.get(`${EDIT_PREFIX}${slug}`)?.value ?? "";
    at(EXPIRES_AT);
    const userId = await signIn();
    expect(await claimSetupAction(slug)).toEqual({ status: "no_secret" });

    // Relógio do navegador atrasado: o cookie ainda chega, mas o setup venceu.
    browser.cookies.set(`${EDIT_PREFIX}${slug}`, { value: secret });
    expect(await claimSetupAction(slug)).toEqual({ status: "not_found" });
    expect(hasEditCookie(slug)).toBe(false);
    expect((await getSetupRepository().listByOwner(userId)).total).toBe(0);
    expect(await openSharedPage(slug)).toBeNull();
  });

  it("o cookie nunca dura mais que o setup: com milissegundos, vence no segundo anterior", async () => {
    const start = new Date("2026-12-04T12:00:00.750Z");
    const expiresAt = new Date(start.getTime() + ANONYMOUS_SETUP_TTL_MS);
    at(start);
    const slug = await save();
    expect(browser.setCookie[0]).toContain("Expires=Fri, 11 Dec 2026 12:00:00 GMT;");

    at(expiresAt.getTime() - 751);
    expect(hasEditCookie(slug)).toBe(true);
    at(expiresAt.getTime() - 750);
    expect(hasEditCookie(slug)).toBe(false);
    expect(await getSetupRepository().getBySlug(slug)).not.toBeNull();
    expect((await expirationNotice(slug))?.claimMode).toBe("none");
    at(expiresAt);
    expect(await getSetupRepository().getBySlug(slug)).toBeNull();
  });

  it("dois salvamentos: cada um com o próprio prazo e o próprio cookie", async () => {
    const first = await save();
    at(START.getTime() + DAY_MS);
    const second = await save();
    expect(browser.setCookie.map((header) => header.split("=")[0])).toEqual([
      `${EDIT_PREFIX}${first}`,
      `${EDIT_PREFIX}${second}`,
    ]);
    at(EXPIRES_AT);
    expect(await getSetupRepository().getBySlug(first)).toBeNull();
    expect(hasEditCookie(first)).toBe(false);
    expect(await getSetupRepository().getBySlug(second)).not.toBeNull();
    expect(hasEditCookie(second)).toBe(true);
    at(EXPIRES_AT.getTime() + DAY_MS);
    expect(await getSetupRepository().getBySlug(second)).toBeNull();
    expect(hasEditCookie(second)).toBe(false);
  });
});

describe("setup com dono nunca expira", () => {
  it("salvo com sessão: sem prazo, sem cookie e abre anos depois", async () => {
    await signIn();
    const slug = await save();
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).toBeNull();
    expect(browser.setCookie).toEqual([]);

    for (const later of [EXPIRES_AT.getTime(), START.getTime() + 10 * 365 * DAY_MS]) {
      at(later);
      expect(await expirationNotice(slug)).toMatchObject({ expiresLabel: null, claimMode: "none" });
      expect(await loadBaseScene(slug, getSetupRepository)).toMatchObject({ status: "copied" });
    }
  });

  it("guardado na conta pelo botão no último milissegundo: o cookie some e o setup fica", async () => {
    const slug = await save();
    at(EXPIRES_AT.getTime() - 1);
    const userId = await signIn();
    expect((await expirationNotice(slug))?.claimMode).toBe("button");
    expect(await claimSetupAction(slug)).toEqual({ status: "claimed" });
    expect(browser.setCookie.at(-1)).toBe(
      `${EDIT_PREFIX}${slug}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
    );
    expect(hasEditCookie(slug)).toBe(false);

    for (const later of [EXPIRES_AT.getTime(), START.getTime() + 10 * 365 * DAY_MS]) {
      at(later);
      expect(await expirationNotice(slug)).toMatchObject({ expiresLabel: null, claimMode: "none" });
      expect((await getSetupRepository().listByOwner(userId)).setups.map((s) => s.slug)).toEqual([
        slug,
      ]);
    }
  });

  it("guardado na conta ao entrar a partir de /s/<slug>: não expira mais", async () => {
    const slug = await save();
    at(START.getTime() + 6 * DAY_MS);
    expect(await signInByMagicLink("dono@example.com", `/s/${slug}`)).toEqual({
      redirect: `/s/${slug}`,
    });
    expect(hasEditCookie(slug)).toBe(false);

    at(EXPIRES_AT.getTime() + 365 * DAY_MS);
    expect(await getSetupRepository().getBySlug(slug)).toMatchObject({ expira_em: null });
    expect(await openSharedPage(slug)).not.toBeNull();
  });
});

describe("a página pública não leva o segredo para o navegador", () => {
  function strings(value: unknown, seen = new Set<unknown>()): string[] {
    if (typeof value === "string") return [value];
    if (value === null || typeof value !== "object" || seen.has(value)) return [];
    seen.add(value);
    if (isValidElement(value)) return strings(value.props, seen);
    return Object.values(value).flatMap((item) => strings(item, seen));
  }

  it("nenhuma prop da árvore tem o segredo, mesmo com o cookie presente", async () => {
    const slug = await save();
    const secret = browser.cookies.get(`${EDIT_PREFIX}${slug}`)?.value ?? "";
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await signIn();
    const page = await openSharedPage(slug);
    expect(findProps<ExpirationNoticeProps>(page, ExpirationNotice)?.claimMode).toBe("button");
    const texts = strings(page);
    expect(texts).toContain(slug);
    expect(texts.filter((text) => text.includes(secret))).toEqual([]);
  });

  it("sem o cookie deste navegador (link recebido de outra pessoa): só o aviso, sem guardar", async () => {
    const slug = await save();
    browser.cookies.delete(`${EDIT_PREFIX}${slug}`);
    expect(await expirationNotice(slug)).toMatchObject({ claimMode: "none" });
    await signIn();
    expect(await expirationNotice(slug)).toMatchObject({ claimMode: "none" });
  });
});

describe("Montar o meu (?base) a partir de um setup sem conta", () => {
  it("a cópia salva vira um setup novo, com prazo próprio, e o original não muda", async () => {
    const original = await save();
    at(START.getTime() + 6 * DAY_MS);
    const base = await loadBaseScene(original, getSetupRepository);
    if (base.status !== "copied") throw new Error(`esperava a cópia: ${base.status}`);

    // Mexer na cena aberta no editor não toca no setup guardado.
    base.scene.itens.pop();
    base.scene.mesa.cor = "#000000";
    const stored = await getSetupRepository().getBySlug(original);
    expect(stored?.cena.itens).toHaveLength(3);
    expect(stored?.cena.mesa.cor).toBe("#f1f1f1");

    const copy = await save(base.scene);
    expect(copy).not.toBe(original);
    expect((await getSetupRepository().getBySlug(copy))?.expira_em).toBe(
      new Date(START.getTime() + 13 * DAY_MS).toISOString(),
    );
    expect((await getSetupRepository().getBySlug(original))?.cena).toEqual(stored?.cena);

    at(EXPIRES_AT);
    expect(await getSetupRepository().getBySlug(original)).toBeNull();
    expect((await getSetupRepository().getBySlug(copy))?.cena.itens).toEqual([
      { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }, { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
    ]);
  });

  it("copiar o setup de outra pessoa, sem conta: a cópia é sem dono e expira em 7 dias", async () => {
    await signIn("autor@example.com");
    const original = await save();
    browser.cookies.delete(SESSION_COOKIE_NAME);
    const base = await loadBaseScene(original, getSetupRepository);
    if (base.status !== "copied") throw new Error(`esperava a cópia: ${base.status}`);
    const copy = await save(base.scene);
    expect((await getSetupRepository().getBySlug(copy))?.expira_em).toBe(EXPIRES_AT.toISOString());
    expect(hasEditCookie(copy)).toBe(true);
    expect(hasEditCookie(original)).toBe(false);
  });
});

describe("links e título da página do setup", () => {
  async function saveTitled(titulo: string): Promise<string> {
    const data = new FormData();
    data.set(SCENE_FIELD, JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data));
    if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
    return result.redirect.slice("/s/".length);
  }

  const metadataOf = (slug: string) =>
    generateMetadata({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

  it("copiar link, card e prévia usam APP_URL, nunca a origem da requisição", async () => {
    const slug = await saveTitled("  Meu   canto ");
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `https://setupscape.example/s/${slug}`,
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card).toMatchObject({
      link: `setupscape.example/s/${slug}`,
      title: "Meu canto",
    });
    expect(heading(page)).toBe("Meu canto");
    const metadata = await metadataOf(slug);
    expect(String(metadata.metadataBase)).toBe("https://setupscape.example/");
    expect(metadata.title).toBe("Meu canto");
    expect(metadata.openGraph).toMatchObject({ title: "Meu canto · Setupscape", url: `/s/${slug}` });
  });

  it("setup sem título continua com o título padrão", async () => {
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(heading(page)).toBe("Setup compartilhado");
    expect(findProps<ActionsProps>(page, ShareActions)?.card.title).toBeNull();
    expect((await metadataOf(slug)).title).toBe("Setup compartilhado");
  });

  it("no desenvolvimento sem APP_URL, os links usam a origem da requisição", async () => {
    vi.stubEnv("APP_URL", "");
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `http://localhost:3210/s/${slug}`,
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card.link).toBe(`localhost:3210/s/${slug}`);
  });

  it("em produção sem APP_URL, página e metadata falham em vez de mostrar localhost", async () => {
    const slug = await save();
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(openSharedPage(slug)).rejects.toThrow(AppUrlError);
    await expect(metadataOf(slug)).rejects.toThrow(AppUrlError);
  });
});

describe("links, slug e título da página do setup: bordas", () => {
  async function saveTitled(titulo: string): Promise<string> {
    const data = new FormData();
    data.set(SCENE_FIELD, JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data));
    if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
    return result.redirect.slice("/s/".length);
  }

  const metadataOf = (slug: string) =>
    generateMetadata({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

  /** Alguma prop da árvore injeta HTML cru? */
  function hasRawHtml(node: unknown): boolean {
    if (Array.isArray(node)) return node.some(hasRawHtml);
    if (!isValidElement(node)) return false;
    const props = node.props as { dangerouslySetInnerHTML?: unknown; children?: unknown };
    return props.dangerouslySetInnerHTML !== undefined || hasRawHtml(props.children);
  }

  it("APP_URL com caminho e barra no fim: só a origem entra nos links e na prévia", async () => {
    vi.stubEnv("APP_URL", "https://setupscape.example/app/");
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `https://setupscape.example/s/${slug}`,
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card.link).toBe(
      `setupscape.example/s/${slug}`,
    );
    expect(String((await metadataOf(slug)).metadataBase)).toBe("https://setupscape.example/");
  });

  it("com APP_URL, um x-forwarded-host forjado não muda nenhum link", async () => {
    browser.requestHeaders = {
      host: "localhost:3210",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "https",
    };
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `https://setupscape.example/s/${slug}`,
    );
    expect(String((await metadataOf(slug)).metadataBase)).toBe("https://setupscape.example/");
  });

  it("no desenvolvimento sem APP_URL, x-forwarded-host com caminho, usuário ou lixo cai em DEV_APP_URL", async () => {
    vi.stubEnv("APP_URL", "");
    const slug = await save();
    for (const forwarded of [
      "evil.example/phish",
      "user@evil.example",
      "evil.example?x=1",
      "evil.example#x",
      "evil example",
      "evil.example:99999",
    ]) {
      browser.requestHeaders = { host: "localhost:3210", "x-forwarded-host": forwarded };
      const page = await openSharedPage(slug);
      const href = findProps<{ href: string }>(page, ShareActions)?.href;
      expect(href, forwarded).toBe(`${DEV_APP_URL}/s/${slug}`);
      expect(String((await metadataOf(slug)).metadataBase), forwarded).toBe(`${DEV_APP_URL}/`);
    }
  });

  it("slug antigo (com 0, O, I e l) de um registro sem título abre com o título padrão", async () => {
    const old = {
      id: "6f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
      slug: "0OIl0OIl0O",
      dono_id: "usuario-1",
      segredo_hash: null,
      cena: SCENE,
      expira_em: null,
      criado_em: START.toISOString(),
      atualizado_em: START.toISOString(),
    };
    await writeFile(path.join(dir, SETUPS_FILE), JSON.stringify({ setups: [old] }), "utf8");
    const page = await openSharedPage("0OIl0OIl0O");
    expect(page).not.toBeNull();
    expect(heading(page)).toBe("Setup compartilhado");
    expect(findProps<ActionsProps>(page, ShareActions)?.href).toBe(
      "https://setupscape.example/s/0OIl0OIl0O",
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card.title).toBeNull();
    const metadata = await metadataOf("0OIl0OIl0O");
    expect(metadata.title).toBe("Setup compartilhado");
    expect(metadata.openGraph).toMatchObject({ url: "/s/0OIl0OIl0O" });
  });

  it("slug inválido ou inexistente: 404, e a metadata não lança nem vira endereço", async () => {
    for (const slug of [
      "0OIl0OIl0",
      "0OIl0OIl0OO",
      "Ab3dE5gH9-",
      "Ab3dE5gH9 ",
      "Ab3dE5gH9é",
      "../../etc/",
      "",
      "Zx8cV7bN6m",
    ]) {
      expect(await openSharedPage(slug), JSON.stringify(slug)).toBeNull();
      const metadata = await metadataOf(slug);
      expect(metadata.title, JSON.stringify(slug)).toBe("Setup compartilhado");
      if (slug !== "Zx8cV7bN6m") {
        expect((metadata.openGraph as { url?: unknown }).url, JSON.stringify(slug)).toBeUndefined();
      }
    }
  });

  it("título com HTML vai como texto para o h1, o card e o <title>, sem HTML cru na árvore", async () => {
    const html = `<script>alert("x")</script> <img src=x onerror=alert(1)>`;
    const slug = await saveTitled(html);
    const page = await openSharedPage(slug);
    expect(heading(page)).toBe(html);
    expect(findProps<ActionsProps>(page, ShareActions)?.card.title).toBe(html);
    expect(hasRawHtml(page)).toBe(false);
    const metadata = await metadataOf(slug);
    expect(metadata.title).toBe(html);
    expect(metadata.openGraph).toMatchObject({ title: `${html} · Setupscape` });
  });

  it("título com emoji e acentos combinados no limite chega inteiro à página", async () => {
    const title = `🎮 Cafe\u0301 `.repeat(7).trim().concat("!!!!!");
    expect(Array.from(title)).toHaveLength(60);
    const slug = await saveTitled(title);
    const page = await openSharedPage(slug);
    expect(heading(page)).toBe(title);
    expect((await metadataOf(slug)).title).toBe(title);
  });
});
