import { mkdir, mkdtemp, rm } from "node:fs/promises";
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
    // Na ordem em que entraram, como o cabeçalho Cookie (do mais antigo ao mais novo).
    getAll: () => [...jar].map(([name, cookie]) => ({ name, value: cookie.value })),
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

const { claimSetupAction, saveSetupAction } = await import("./actions");
const { getSessionRepository, getSetupRepository, getUserRepository } = await import(
  "@/lib/server/repositories"
);
const { INITIAL_SAVE_SETUP_STATE, SCENE_FIELD, TITLE_FIELD } = await import(
  "@/lib/setups/save-form"
);
const { SESSION_COOKIE_NAME } = await import("@/lib/auth/session-cookie");
const { EDIT_SECRET_PATTERN } = await import("@/lib/setups/edit-secret");
const { ANONYMOUS_SETUP_TTL_MS } = await import("@/lib/setups/expiration");
const { MAX_SCENE_BYTES } = await import("@/lib/setups/setup");
const { createEmptyScene } = await import("@/lib/scene/schema");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const EDIT_PREFIX = "setupscape_edicao_";
/** Em produção com APP_URL https, o cookie de edição ganha `__Host-` (T76). */
const HOST_EDIT_PREFIX = `__Host-${EDIT_PREFIX}`;
const SAME_ORIGIN_POST = {
  host: "localhost:3000",
  origin: "http://localhost:3000",
  "sec-fetch-site": "same-origin",
};
let dir: string;

const SCENE = {
  ...createEmptyScene(),
  itens: [
    { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
    { slot: "cadeira", produto_id: "cadeira-a", cor: "#FF0000" },
  ],
};

function resetAdapters() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
}

function sceneForm(raw: string): FormData {
  const data = new FormData();
  data.set(SCENE_FIELD, raw);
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

/** Salva e devolve o slug do redirecionamento para /s/<slug>. */
async function saveAndGetSlug(raw = JSON.stringify(SCENE)): Promise<string> {
  const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
  if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
  const slug = /^\/s\/([0-9A-Za-z]{10})$/.exec(result.redirect)?.[1];
  if (!slug) throw new Error(`redirecionamento inesperado: ${result.redirect}`);
  return slug;
}

async function signIn(email = "dono@example.com"): Promise<string> {
  const user = await getUserRepository().findOrCreateByEmail(email);
  const session = await getSessionRepository().create(user.id);
  jar.set(SESSION_COOKIE_NAME, { value: session.token });
  return user.id;
}

function editCookies(): [string, CookieRecord][] {
  return [...jar].filter(([name]) => name.startsWith(EDIT_PREFIX));
}

beforeEach(async () => {
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-setup-actions-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  resetAdapters();
  jar.clear();
  deletions.length = 0;
  request.headers = { ...SAME_ORIGIN_POST };
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetAdapters();
  jar.clear();
  await rm(dir, { recursive: true, force: true });
});

describe("saveSetupAction sem sessão", () => {
  it("salva, expira em 7 dias e vai para o link público", async () => {
    const before = Date.now();
    const slug = await saveAndGetSlug();
    const setup = await getSetupRepository().getBySlug(slug);
    expect(setup?.cena.itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
      { slot: "cadeira", produto_id: "cadeira-a", cor: "#ff0000" },
    ]);
    const expires = Date.parse(setup?.expira_em ?? "");
    expect(expires - before).toBeGreaterThanOrEqual(ANONYMOUS_SETUP_TTL_MS - 5_000);
    expect(expires - before).toBeLessThanOrEqual(ANONYMOUS_SETUP_TTL_MS + 5_000);
  });

  it("guarda o segredo num cookie httpOnly do slug, que serve para assumir o setup", async () => {
    const slug = await saveAndGetSlug();
    const setup = await getSetupRepository().getBySlug(slug);
    const cookie = jar.get(`${EDIT_PREFIX}${slug}`);
    expect(cookie?.value).toMatch(EDIT_SECRET_PATTERN);
    expect(cookie?.options).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      expires: new Date(setup?.expira_em ?? ""),
    });
    expect(editCookies()).toHaveLength(1);

    const claimed = await getSetupRepository().claim({
      slug,
      dono_id: "usuario-1",
      segredo: cookie?.value,
    });
    expect(claimed.ok).toBe(true);
  });

  it("o segredo não vai no endereço do redirecionamento", async () => {
    const result = await settle(
      saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(JSON.stringify(SCENE))),
    );
    const [[, cookie] = []] = editCookies();
    expect(result).toEqual({ redirect: expect.stringMatching(/^\/s\/[0-9A-Za-z]{10}$/) });
    expect(JSON.stringify(result)).not.toContain(cookie?.value ?? "-");
  });

  it("em produção, o cookie sai com Secure", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const slug = await saveAndGetSlug();
    expect(jar.get(`${EDIT_PREFIX}${slug}`)?.options).toMatchObject({
      secure: true,
      httpOnly: true,
      sameSite: "lax",
    });
  });

  it("cada salvamento cria um setup novo, com o próprio cookie", async () => {
    const first = await saveAndGetSlug();
    const second = await saveAndGetSlug();
    expect(second).not.toBe(first);
    expect(editCookies().map(([name]) => name).sort()).toEqual(
      [`${EDIT_PREFIX}${first}`, `${EDIT_PREFIX}${second}`].sort(),
    );
  });

  it("com 20 segredos guardados, o mais antigo sai para o novo entrar", async () => {
    const old = Array.from({ length: 20 }, (_, index) => `${EDIT_PREFIX}Old${String(index).padStart(7, "0")}`);
    jar.set(SESSION_COOKIE_NAME, { value: "c".repeat(43) });
    for (const name of old) jar.set(name, { value: "s".repeat(43) });
    jar.set("outro_cookie", { value: "fica" });

    const slug = await saveAndGetSlug();
    const names = editCookies().map(([name]) => name);
    expect(names).toHaveLength(20);
    expect(names).not.toContain(old[0]);
    expect(names).toEqual([...old.slice(1), `${EDIT_PREFIX}${slug}`]);
    expect(jar.get("outro_cookie")?.value).toBe("fica");
    expect(jar.has(SESSION_COOKIE_NAME)).toBe(true);
  });

  it("com menos de 20, nenhum segredo antigo sai", async () => {
    const old = Array.from({ length: 18 }, (_, index) => `${EDIT_PREFIX}Old${String(index).padStart(7, "0")}`);
    for (const name of old) jar.set(name, { value: "s".repeat(43) });
    const slug = await saveAndGetSlug();
    expect(editCookies().map(([name]) => name)).toEqual([...old, `${EDIT_PREFIX}${slug}`]);
  });

  it("em produção com APP_URL https: cookie __Host-, e o limite de 20 apaga com Secure e Path=/ (T76)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://setupscape.example");
    const old = Array.from(
      { length: 20 },
      (_, index) => `${HOST_EDIT_PREFIX}Old${String(index).padStart(7, "0")}`,
    );
    for (const name of old) jar.set(name, { value: "s".repeat(43) });
    // Sem o prefixo, não é deste ambiente: não conta no limite nem sai.
    jar.set(`${EDIT_PREFIX}Legado0000`, { value: "s".repeat(43) });

    const slug = await saveAndGetSlug();
    const names = [...jar.keys()].filter((name) => name.startsWith(HOST_EDIT_PREFIX));
    expect(names).toEqual([...old.slice(1), `${HOST_EDIT_PREFIX}${slug}`]);
    expect(deletions).toEqual([{ name: old[0], path: "/", secure: true }]);
    expect(jar.get(`${HOST_EDIT_PREFIX}${slug}`)?.options).toMatchObject({
      secure: true,
      httpOnly: true,
      path: "/",
    });
    expect(jar.has(`${EDIT_PREFIX}Legado0000`)).toBe(true);
    expect(jar.has(`${EDIT_PREFIX}${slug}`)).toBe(false);
  });
});

describe("saveSetupAction: título opcional", () => {
  function titledForm(titulo: string): FormData {
    const data = sceneForm(JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    return data;
  }

  it("grava o título normalizado no setup, fora da cena", async () => {
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("  Meu   canto ")));
    if (!("redirect" in result)) throw new Error("esperava redirecionar");
    const slug = result.redirect.replace("/s/", "");
    const setup = await getSetupRepository().getBySlug(slug);
    expect(setup?.titulo).toBe("Meu canto");
    expect(JSON.stringify(setup?.cena)).not.toContain("Meu canto");
  });

  it("sem o campo, ou com ele vazio, salva sem título", async () => {
    const slug = await saveAndGetSlug();
    expect((await getSetupRepository().getBySlug(slug))?.titulo).toBeNull();
    const blank = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("   ")));
    if (!("redirect" in blank)) throw new Error("esperava redirecionar");
    expect((await getSetupRepository().getBySlug(blank.redirect.slice(3)))?.titulo).toBeNull();
  });

  it("título longo ou com caractere de controle não salva nada nem deixa cookie", async () => {
    const create = vi.spyOn(getSetupRepository(), "create");
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("a".repeat(61)))).toEqual({
      status: "title_too_long",
    });
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("Meu‮canto"))).toEqual({
      status: "title_invalid",
    });
    const withFile = sceneForm(JSON.stringify(SCENE));
    withFile.set(TITLE_FIELD, new Blob(["Meu canto"]));
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, withFile)).toEqual({
      status: "title_invalid",
    });
    expect(create).not.toHaveBeenCalled();
    expect(editCookies()).toEqual([]);
  });
});

describe("saveSetupAction com sessão", () => {
  it("o setup é da conta, não expira e não deixa cookie de edição", async () => {
    const userId = await signIn();
    const slug = await saveAndGetSlug();
    const setup = await getSetupRepository().getBySlug(slug);
    expect(setup?.expira_em).toBeNull();
    const owned = await getSetupRepository().listByOwner(userId);
    expect(owned.setups.map((item) => item.slug)).toEqual([slug]);
    expect(editCookies()).toEqual([]);
  });

  it("sessão que não vale mais conta como sem conta", async () => {
    jar.set(SESSION_COOKIE_NAME, { value: "c".repeat(43) });
    const slug = await saveAndGetSlug();
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
    expect(jar.has(`${EDIT_PREFIX}${slug}`)).toBe(true);
  });
});

describe("saveSetupAction recusa", () => {
  async function expectRefused(data: FormData, status: string) {
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data))).toEqual({
      state: { status },
    });
    expect(editCookies()).toEqual([]);
  }

  it.each([
    ["JSON quebrado", "{"],
    ["texto vazio", ""],
    ["fora do schema", JSON.stringify({ ...SCENE, versao: 4 })],
    ["slot desconhecido", JSON.stringify({ ...SCENE, itens: [{ slot: "teto", produto_id: "a" }] })],
    ["chave a mais", JSON.stringify({ ...SCENE, dono_id: "outro" })],
  ])("%s: invalid, sem salvar", async (_, raw) => {
    await expectRefused(sceneForm(raw), "invalid");
  });

  it("sem o campo da cena (ou com um arquivo no lugar): invalid", async () => {
    await expectRefused(new FormData(), "invalid");
    const withFile = new FormData();
    withFile.set(SCENE_FIELD, new Blob([JSON.stringify(SCENE)]), "cena.json");
    await expectRefused(withFile, "invalid");
  });

  it("cena sem peças: empty", async () => {
    await expectRefused(sceneForm(JSON.stringify(createEmptyScene())), "empty");
  });

  it("acima de 16 KB: too_large, sem chegar ao JSON.parse", async () => {
    const raw = JSON.stringify({ ...SCENE, sobra: "x".repeat(MAX_SCENE_BYTES) });
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
    expect(editCookies()).toEqual([]);
  });

  it("conta bytes, não caracteres: poucos caracteres de 3 bytes passam do limite", async () => {
    const raw = "€".repeat(Math.ceil(MAX_SCENE_BYTES / 3) + 1);
    expect(raw.length).toBeLessThan(MAX_SCENE_BYTES);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
  });

  it("exatamente 16 KB passa da checagem de tamanho (e cai no parse)", async () => {
    await expectRefused(sceneForm("a".repeat(MAX_SCENE_BYTES)), "invalid");
    await expectRefused(sceneForm("a".repeat(MAX_SCENE_BYTES + 1)), "too_large");
  });

  it("falha ao gravar: failed, com o motivo no log e sem cookie", async () => {
    vi.stubEnv("DATA_DIR", "../fora-do-projeto");
    resetAdapters();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expectRefused(sceneForm(JSON.stringify(SCENE)), "failed");
    expect(error).toHaveBeenCalledOnce();
  });
});

describe("claimSetupAction", () => {
  async function saveAnonymously(): Promise<{ slug: string; cookie: string }> {
    const slug = await saveAndGetSlug();
    return { slug, cookie: `${EDIT_PREFIX}${slug}` };
  }

  it("com sessão e o cookie certo: guarda na conta, para de expirar e apaga o cookie", async () => {
    const { slug, cookie } = await saveAnonymously();
    const userId = await signIn();
    expect(await claimSetupAction(slug)).toEqual({ status: "claimed" });
    expect(jar.has(cookie)).toBe(false);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).toBeNull();
    const owned = await getSetupRepository().listByOwner(userId);
    expect(owned.setups.map((item) => item.slug)).toEqual([slug]);
  });

  it("sem sessão: signed_out, sem mexer no cookie nem no setup", async () => {
    const { slug, cookie } = await saveAnonymously();
    expect(await claimSetupAction(slug)).toEqual({ status: "signed_out" });
    expect(jar.has(cookie)).toBe(true);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("sem o cookie deste setup: no_secret", async () => {
    const { slug, cookie } = await saveAnonymously();
    jar.delete(cookie);
    await signIn();
    expect(await claimSetupAction(slug)).toEqual({ status: "no_secret" });
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("cookie de outro setup não serve: no_secret", async () => {
    const first = await saveAnonymously();
    const second = await saveAnonymously();
    jar.set(first.cookie, { value: jar.get(second.cookie)?.value ?? "" });
    jar.delete(second.cookie);
    await signIn();
    expect(await claimSetupAction(second.slug)).toEqual({ status: "no_secret" });
  });

  it("cookie com o segredo errado: forbidden, o setup segue sem dono e o cookie some", async () => {
    const first = await saveAnonymously();
    const second = await saveAnonymously();
    jar.set(first.cookie, { value: jar.get(second.cookie)?.value ?? "" });
    await signIn();
    expect(await claimSetupAction(first.slug)).toEqual({ status: "forbidden" });
    expect(jar.has(first.cookie)).toBe(false);
    expect((await getSetupRepository().getBySlug(first.slug))?.expira_em).not.toBeNull();
  });

  it("setup que já tem dono: forbidden, sem trocar o dono", async () => {
    const { slug, cookie } = await saveAnonymously();
    const secret = jar.get(cookie)?.value ?? "";
    await getSetupRepository().claim({ slug, dono_id: "usuario-antigo", segredo: secret });
    await signIn();
    expect(await claimSetupAction(slug)).toEqual({ status: "forbidden" });
    expect((await getSetupRepository().listByOwner("usuario-antigo")).total).toBe(1);
  });

  it("slug inválido: no_secret", async () => {
    await signIn();
    expect(await claimSetupAction("../../x")).toEqual({ status: "no_secret" });
  });

  it("falha do repositório: failed, com o motivo no log e o cookie mantido", async () => {
    const { slug, cookie } = await saveAnonymously();
    await signIn();
    vi.spyOn(getSetupRepository(), "claim").mockRejectedValue(new Error("disco cheio"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await claimSetupAction(slug)).toEqual({ status: "failed" });
    expect(error).toHaveBeenCalledOnce();
    expect(jar.has(cookie)).toBe(true);
  });

  it.each([
    ["Origin de outro site", { host: "localhost:3000", origin: "https://evil.example" }],
    ["sem Origin", { host: "localhost:3000" }],
    ["Origin null", { host: "localhost:3000", origin: "null" }],
    [
      "Sec-Fetch-Site cross-site",
      { host: "localhost:3000", origin: "http://localhost:3000", "sec-fetch-site": "cross-site" },
    ],
  ])("pedido de fora do site (%s): refused, sem mexer no cookie nem no setup (T57)", async (_, headers) => {
    const { slug, cookie } = await saveAnonymously();
    const secret = jar.get(cookie)?.value;
    const userId = await signIn();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    request.headers = headers;
    expect(await claimSetupAction(slug)).toEqual({ status: "refused" });
    expect(warn).toHaveBeenCalledOnce();
    expect(claim).not.toHaveBeenCalled();
    expect(jar.get(cookie)?.value).toBe(secret);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
    expect((await getSetupRepository().listByOwner(userId)).total).toBe(0);
  });

  it("em produção com APP_URL https: lê o cookie __Host- e o apaga com Secure e Path=/ (T76)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://setupscape.example");
    const slug = await saveAndGetSlug();
    const cookie = `${HOST_EDIT_PREFIX}${slug}`;
    expect(jar.has(cookie)).toBe(true);
    const user = await getUserRepository().findOrCreateByEmail("dono@example.com");
    const session = await getSessionRepository().create(user.id);
    jar.set(`__Host-${SESSION_COOKIE_NAME}`, { value: session.token });

    expect(await claimSetupAction(slug)).toEqual({ status: "claimed" });
    expect(jar.has(cookie)).toBe(false);
    expect(deletions).toEqual([{ name: cookie, path: "/", secure: true }]);
    expect((await getSetupRepository().listByOwner(user.id)).total).toBe(1);
  });
});

describe("saveSetupAction: limite de 16 KB em bytes UTF-8", () => {
  const encoder = new TextEncoder();
  const bytes = (text: string) => encoder.encode(text).byteLength;

  /** A cena válida com espaços no fim até ter exatamente `size` bytes. */
  function paddedScene(size: number): string {
    const json = JSON.stringify(SCENE);
    return json + " ".repeat(size - bytes(json));
  }

  /** JSON fora do schema com texto de 2, 3 e 4 bytes até ter exatamente `size` bytes. */
  function multibyteJson(size: number): string {
    const head = '{"nota":"😀é';
    const tail = '"}';
    let left = size - bytes(head + tail);
    const euros = Math.floor(left / 3);
    left -= euros * 3;
    return `${head}${"€".repeat(euros)}${"a".repeat(left)}${tail}`;
  }

  it("cena válida com exatamente 16 KB: salva", async () => {
    const raw = paddedScene(MAX_SCENE_BYTES);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES);
    const slug = await saveAndGetSlug(raw);
    expect((await getSetupRepository().getBySlug(slug))?.cena.itens).toHaveLength(3);
  });

  it("a mesma cena com 16 KB + 1 byte: too_large, sem JSON.parse e sem gravar", async () => {
    const raw = paddedScene(MAX_SCENE_BYTES + 1);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
    expect(editCookies()).toEqual([]);
  });

  it("texto multibyte com exatamente 16 KB passa da checagem de tamanho (e cai no schema)", async () => {
    const raw = multibyteJson(MAX_SCENE_BYTES);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES);
    expect(raw.length).toBeLessThan(MAX_SCENE_BYTES / 2);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).toHaveBeenCalledWith(raw);
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "invalid" } });
  });

  it("texto multibyte com 16 KB + 1 byte: too_large, sem JSON.parse", async () => {
    const raw = multibyteJson(MAX_SCENE_BYTES + 1);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES + 1);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
  });

  it("emoji no último byte: 4 bytes contam, não 2 unidades UTF-16", async () => {
    const json = JSON.stringify(SCENE);
    const raw = `${json}${" ".repeat(MAX_SCENE_BYTES - bytes(json) - 3)}😀`;
    expect(raw.length).toBeLessThanOrEqual(MAX_SCENE_BYTES);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES + 1);
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)))).toEqual({
      state: { status: "too_large" },
    });
  });
});

describe("saveSetupAction: entrada inválida nunca derruba a action", () => {
  async function statusOf(raw: string) {
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(editCookies()).toEqual([]);
    return result;
  }

  it.each([
    ["null", "null"],
    ["lista", "[]"],
    ["número", "123"],
    ["texto JSON", '"cena"'],
    ["objeto vazio", "{}"],
    ["só espaços", "   "],
    ["BOM antes do JSON", `﻿${JSON.stringify(SCENE)}`],
    ["undefined", "undefined"],
    ["JSON com vírgula sobrando", `${JSON.stringify(SCENE).slice(0, -1)},}`],
  ])("JSON inválido ou que não é cena (%s): invalid", async (_, raw) => {
    expect(await statusOf(raw)).toEqual({ state: { status: "invalid" } });
  });

  it("lista aninhada 8 mil níveis dentro do limite: invalid, sem lançar", async () => {
    const raw = `${"[".repeat(8191)}${"]".repeat(8191)}`;
    expect(raw.length).toBeLessThanOrEqual(MAX_SCENE_BYTES);
    expect(await statusOf(raw)).toEqual({ state: { status: "invalid" } });
  });

  it.each([
    ["sem versao", { quarto: SCENE.quarto, mesa: SCENE.mesa, itens: SCENE.itens }],
    ["sem quarto", { versao: SCENE.versao, mesa: SCENE.mesa, itens: SCENE.itens }],
    ["sem itens", { versao: SCENE.versao, quarto: SCENE.quarto, mesa: SCENE.mesa }],
    ["item sem produto_id", { ...SCENE, itens: [{ slot: "monitor" }] }],
    ["item sem slot", { ...SCENE, itens: [{ produto_id: "monitor-a" }] }],
  ])("campo ausente (%s): invalid", async (_, scene) => {
    expect(await statusOf(JSON.stringify(scene))).toEqual({ state: { status: "invalid" } });
  });

  it.each([
    ["versao em texto", { ...SCENE, versao: "1" }],
    ["itens como objeto", { ...SCENE, itens: { 0: SCENE.itens[0] } }],
    ["quantidade 3", { ...SCENE, itens: [{ slot: "monitor", produto_id: "m", quantidade: 3 }] }],
    ["quantidade em texto", { ...SCENE, itens: [{ slot: "monitor", produto_id: "m", quantidade: "2" }] }],
    ["produto_id numérico", { ...SCENE, itens: [{ slot: "mouse", produto_id: 42 }] }],
    ["produto_id com maiúsculas", { ...SCENE, itens: [{ slot: "mouse", produto_id: "Mouse-A" }] }],
    ["cor por nome", { ...SCENE, mesa: { ...SCENE.mesa, cor: "red" } }],
    ["quarto nulo", { ...SCENE, quarto: null }],
    ["três monitores", { ...SCENE, itens: [SCENE.itens[0], SCENE.itens[0], SCENE.itens[0]] }],
  ])("tipo ou valor errado (%s): invalid", async (_, scene) => {
    expect(await statusOf(JSON.stringify(scene))).toEqual({ state: { status: "invalid" } });
  });

  it("cena só com quarto e mesa (sem itens): empty, nada gravado", async () => {
    const custom = { ...createEmptyScene(), mesa: { modelo: "desk_120", cor: "#123456" } };
    expect(await statusOf(JSON.stringify(custom))).toEqual({ state: { status: "empty" } });
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm("{}")))).toEqual({
      state: { status: "invalid" },
    });
  });
});

describe("saveSetupAction: peça que o catálogo não tem", () => {
  // Decisão do código: salvar não consulta o catálogo. A cena guarda só
  // referências (o formato do id é validado pelo schema); a página pública
  // deixa a peça de fora e avisa quantas ficaram de fora.
  it("salva a referência como veio; /s/<slug> separa o id em missingProductIds", async () => {
    const { getCatalogRepository } = await import("@/lib/server/repositories");
    const { loadSharedSetup } = await import("@/lib/setups/shared-setup");
    const catalog = getCatalogRepository();
    const [monitor] = (await catalog.search({ categoria: "monitor", limite: 1 })).produtos;
    if (!monitor) throw new Error("o catálogo precisa ter pelo menos um monitor");

    const scene = {
      ...createEmptyScene(),
      itens: [
        { slot: "monitor", produto_id: monitor.id },
        { slot: "mouse", produto_id: "mouse-que-nunca-existiu" },
      ],
    };
    const slug = await saveAndGetSlug(JSON.stringify(scene));
    const stored = await getSetupRepository().getBySlug(slug);
    expect(stored?.cena.itens.map((item) => item.produto_id)).toEqual([
      monitor.id,
      "mouse-que-nunca-existiu",
    ]);

    const data = await loadSharedSetup(slug, { setups: getSetupRepository(), catalog });
    expect(data?.products.map((product) => product.id)).toEqual([monitor.id]);
    expect(data?.missingProductIds).toEqual(["mouse-que-nunca-existiu"]);
  });
});

describe("claimSetupAction: bordas", () => {
  async function saveAnonymously(): Promise<{ slug: string; cookie: string; secret: string }> {
    const slug = await saveAndGetSlug();
    const cookie = `${EDIT_PREFIX}${slug}`;
    return { slug, cookie, secret: jar.get(cookie)?.value ?? "" };
  }

  /** Troca um caractere do segredo mantendo o formato (43 caracteres base64url). */
  function tamper(secret: string): string {
    const last = secret.at(-1) === "A" ? "B" : "A";
    return `${secret.slice(0, -1)}${last}`;
  }

  it("segredo adulterado (mesmo formato, um caractere trocado): forbidden e o cookie some", async () => {
    const { slug, cookie, secret } = await saveAnonymously();
    jar.set(cookie, { value: tamper(secret) });
    expect(jar.get(cookie)?.value).toMatch(EDIT_SECRET_PATTERN);
    await signIn();
    expect(await claimSetupAction(slug)).toEqual({ status: "forbidden" });
    expect(jar.has(cookie)).toBe(false);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it.each([
    ["vazio", ""],
    ["curto", "abc"],
    ["um caractere a mais", "A".repeat(44)],
    ["com caractere fora do base64url", `${"A".repeat(42)}=`],
    ["com espaço", `${"A".repeat(42)} `],
  ])("cookie fora do formato (%s): no_secret, sem chamar o repositório", async (_, value) => {
    const { slug, cookie } = await saveAnonymously();
    jar.set(cookie, { value });
    await signIn();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    expect(await claimSetupAction(slug)).toEqual({ status: "no_secret" });
    expect(claim).not.toHaveBeenCalled();
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("setup que já é do próprio usuário (clique duplo): claimed, dono mantido e cookie apagado", async () => {
    const { slug, cookie, secret } = await saveAnonymously();
    const userId = await signIn();
    await getSetupRepository().claim({ slug, dono_id: userId, segredo: secret });
    jar.set(cookie, { value: secret });
    expect(await claimSetupAction(slug)).toEqual({ status: "claimed" });
    expect(jar.has(cookie)).toBe(false);
    expect((await getSetupRepository().listByOwner(userId)).setups.map((s) => s.slug)).toEqual([
      slug,
    ]);
  });

  it("setup de outra conta, mesmo com o segredo certo no cookie: forbidden", async () => {
    const { slug, cookie, secret } = await saveAnonymously();
    const otherId = (await getUserRepository().findOrCreateByEmail("outra@example.com")).id;
    await getSetupRepository().claim({ slug, dono_id: otherId, segredo: secret });
    jar.set(cookie, { value: secret });
    const userId = await signIn();
    expect(await claimSetupAction(slug)).toEqual({ status: "forbidden" });
    expect(jar.has(cookie)).toBe(false);
    expect((await getSetupRepository().listByOwner(otherId)).total).toBe(1);
    expect((await getSetupRepository().listByOwner(userId)).total).toBe(0);
  });

  it("o segredo vale uma vez: depois do claim, o mesmo segredo não serve para outra conta", async () => {
    const { slug, cookie, secret } = await saveAnonymously();
    const firstId = await signIn("primeira@example.com");
    expect(await claimSetupAction(slug)).toEqual({ status: "claimed" });
    jar.set(cookie, { value: secret });
    await signIn("segunda@example.com");
    expect(await claimSetupAction(slug)).toEqual({ status: "forbidden" });
    expect((await getSetupRepository().listByOwner(firstId)).total).toBe(1);
  });

  it.each([
    ["caminho com ..", "../x"],
    ["com busca", "abc?x"],
    ["curto em maiúsculas", "ABC"],
    ["slug com quebra de linha no fim", "Ab3dE5gH9k\n"],
    ["slug com ponto e vírgula", "Ab3dE5gH9;"],
  ])("slug fora do formato (%s): no_secret, sem ler cookie nem repositório", async (_, slug) => {
    await signIn();
    const claim = vi.spyOn(getSetupRepository(), "claim");
    expect(await claimSetupAction(slug)).toEqual({ status: "no_secret" });
    expect(claim).not.toHaveBeenCalled();
  });

  it("o mesmo slug com outra caixa é outro setup: no_secret e o cookie original fica", async () => {
    const { slug, cookie } = await saveAnonymously();
    const swapped = [...slug]
      .map((char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase()))
      .join("");
    if (swapped === slug) throw new Error("slug só com dígitos: rode de novo");
    await signIn();
    expect(await claimSetupAction(swapped)).toEqual({ status: "no_secret" });
    expect(jar.has(cookie)).toBe(true);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it.each([
    ["número", 1234567890],
    ["null", null],
    ["lista com o slug", ["SLUG"]],
    ["objeto", { slug: "SLUG" }],
  ])(
    "argumento que não é texto (%s, a action é chamável de fora): no_secret, sem mexer no cookie",
    async (_, raw) => {
      const { slug, cookie, secret } = await saveAnonymously();
      const arg = JSON.parse(JSON.stringify(raw).replace("SLUG", slug)) as unknown;
      await signIn();
      expect(await claimSetupAction(arg as string)).toEqual({ status: "no_secret" });
      expect(jar.get(cookie)?.value).toBe(secret);
      expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
    },
  );
});

describe("saveSetupAction: título vindo do formulário, bordas", () => {
  function titledForm(titulo: string): FormData {
    const data = sceneForm(JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    return data;
  }

  async function savedTitle(titulo: string): Promise<string | null | undefined> {
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm(titulo)));
    if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
    return (await getSetupRepository().getBySlug(result.redirect.slice("/s/".length)))?.titulo;
  }

  it("60 emoji (120 unidades UTF-16) passam: o limite é em pontos de código, como no navegador", async () => {
    const emoji = "🎮".repeat(60);
    expect(emoji.length).toBe(120);
    expect(await savedTitle(emoji)).toBe(emoji);
  });

  it("61 pontos de código com emoji e acento combinado: title_too_long, nada gravado", async () => {
    const create = vi.spyOn(getSetupRepository(), "create");
    const long = `${"e\u0301".repeat(30)}🎮`;
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm(long))).toEqual({
      status: "title_too_long",
    });
    expect(create).not.toHaveBeenCalled();
    expect(editCookies()).toEqual([]);
  });

  it("título enorme (forjado fora do formulário) é recusado sem gravar, não cortado", async () => {
    const create = vi.spyOn(getSetupRepository(), "create");
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("x".repeat(10_000)))).toEqual({
      status: "title_too_long",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("controles de direção (RLO, LRI) e de terminal: title_invalid", async () => {
    for (const titulo of ["Meu \u202Ecanto", "Meu \u2066canto\u2069", "Meu\u001B[31mcanto"]) {
      expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm(titulo)), titulo).toEqual({
        status: "title_invalid",
      });
    }
  });

  it("quebras de linha e tabs viram um espaço; HTML fica como texto", async () => {
    expect(await savedTitle("Meu\r\n\tcanto")).toBe("Meu canto");
    expect(await savedTitle("<script>alert(1)</script>")).toBe("<script>alert(1)</script>");
  });

  it("título só de espaços invisíveis comuns (NBSP) é sem título", async () => {
    expect(await savedTitle("\u00A0 \u00A0")).toBeNull();
  });
});
