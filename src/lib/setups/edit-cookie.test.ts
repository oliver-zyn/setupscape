import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyScene } from "../scene/schema";
import {
  EDIT_COOKIE_PREFIX,
  MAX_EDIT_COOKIES,
  claimWithEditCookie,
  editCookieName,
  editCookieOptions,
  editCookiesToDrop,
  hasEditCookies,
  readEditSecret,
  type EditCookieJar,
} from "./edit-cookie";
import { generateEditSecret } from "./edit-secret";
import { ANONYMOUS_SETUP_TTL_MS } from "./expiration";
import { createFileSetupRepository } from "./file-repository";
import type { SetupRepository } from "./repository";

const SLUG = "Ab3dE5gH9k";
const START = new Date("2026-12-04T12:00:00.000Z");
/** Desenvolvimento: os nomes de sempre, sem `__Host-`. */
const DEV_ENV = { NODE_ENV: "development" };
/** Produção com APP_URL https: os nomes ganham `__Host-` (T76). */
const HTTPS_PRODUCTION = { NODE_ENV: "production", APP_URL: "https://setupscape.example" };

/** Pote de cookies em memória com a mesma forma de `cookies()` do Next. */
function memoryJar(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const jar: EditCookieJar = {
    get: (name) => (values.has(name) ? { value: values.get(name) ?? "" } : undefined),
    set: (name, value) => {
      values.set(name, value);
    },
    delete: (cookie) => {
      values.delete(cookie.name);
    },
  };
  return { jar, values };
}

describe("editCookieName", () => {
  it("prefixa o slug", () => {
    expect(editCookieName(SLUG, DEV_ENV)).toBe(`setupscape_edicao_${SLUG}`);
    expect(EDIT_COOKIE_PREFIX).toBe("setupscape_edicao_");
  });

  it("em produção com APP_URL https, ganha __Host- (T76)", () => {
    expect(editCookieName(SLUG, HTTPS_PRODUCTION)).toBe(`__Host-setupscape_edicao_${SLUG}`);
    expect(editCookieName(SLUG, { NODE_ENV: "production", APP_URL: "http://localhost:3000" })).toBe(
      `setupscape_edicao_${SLUG}`,
    );
    expect(editCookieName("curto", HTTPS_PRODUCTION)).toBeNull();
  });

  it.each(["", "curto", "Ab3dE5gH9k!", "Ab3dE5gH9k0", "../Ab3dE5g", "Ab3dE5gH9;"])(
    "slug fora do formato (%j) não vira nome de cookie",
    (slug) => {
      expect(editCookieName(slug, DEV_ENV)).toBeNull();
    },
  );
});

describe("editCookieOptions", () => {
  it("httpOnly, SameSite=Lax, caminho / e validade igual à do setup", () => {
    const expiraEm = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS).toISOString();
    expect(editCookieOptions(expiraEm, "development")).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      expires: new Date(expiraEm),
    });
  });

  it("Secure só em produção", () => {
    const expiraEm = START.toISOString();
    expect(editCookieOptions(expiraEm, "production").secure).toBe(true);
    expect(editCookieOptions(expiraEm, "test").secure).toBe(false);
    expect(editCookieOptions(expiraEm, undefined).secure).toBe(false);
  });
});

describe("readEditSecret", () => {
  it("devolve o segredo do cookie do slug", () => {
    const secret = generateEditSecret();
    const { jar } = memoryJar({ [`setupscape_edicao_${SLUG}`]: secret });
    expect(readEditSecret(jar, SLUG, DEV_ENV)).toBe(secret);
  });

  it("em produção com APP_URL https, lê só o cookie __Host-: o nome sem prefixo não conta (T76)", () => {
    const secret = generateEditSecret();
    const plain = memoryJar({ [`setupscape_edicao_${SLUG}`]: secret }).jar;
    const host = memoryJar({ [`__Host-setupscape_edicao_${SLUG}`]: secret }).jar;
    expect(readEditSecret(plain, SLUG, HTTPS_PRODUCTION)).toBeNull();
    expect(readEditSecret(host, SLUG, HTTPS_PRODUCTION)).toBe(secret);
    expect(readEditSecret(host, SLUG, DEV_ENV)).toBeNull();
  });

  it("cookie ausente, de outro slug ou fora do formato: null", () => {
    const secret = generateEditSecret();
    expect(readEditSecret(memoryJar().jar, SLUG, DEV_ENV)).toBeNull();
    expect(
      readEditSecret(memoryJar({ setupscape_edicao_Zz3dE5gH9k: secret }).jar, SLUG, DEV_ENV),
    ).toBeNull();
    expect(
      readEditSecret(memoryJar({ [`setupscape_edicao_${SLUG}`]: "abc" }).jar, SLUG, DEV_ENV),
    ).toBeNull();
  });

  it("slug inválido nem consulta o cookie", () => {
    const get = vi.fn();
    expect(readEditSecret({ get }, "nao-e-slug", DEV_ENV)).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});

describe("claimWithEditCookie", () => {
  let dir: string;
  let clock: Date;
  let repo: SetupRepository;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "setupscape-edit-cookie-"));
    clock = START;
    repo = createFileSetupRepository({ dir, now: () => clock, logger: { warn: vi.fn() } });
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function createAnonymous() {
    const { setup, segredo } = await repo.create({ cena: createEmptyScene(), dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    return { slug: setup.slug, segredo, cookie: `setupscape_edicao_${setup.slug}` };
  }

  it("com o cookie certo, o setup passa para a conta, para de expirar e o cookie some", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo, env: DEV_ENV });
    expect(result).toBe("claimed");
    expect(values.has(cookie)).toBe(false);
    expect((await repo.getBySlug(slug))?.expira_em).toBeNull();
    expect((await repo.listByOwner("usuario-1")).setups.map((s) => s.slug)).toEqual([slug]);
  });

  it("sem cookie: no_secret e o repositório nem é chamado", async () => {
    const { slug } = await createAnonymous();
    const claim = vi.fn<SetupRepository["claim"]>();
    const result = await claimWithEditCookie({
      jar: memoryJar().jar,
      slug,
      donoId: "usuario-1",
      setups: { claim },
      env: DEV_ENV,
    });
    expect(result).toBe("no_secret");
    expect(claim).not.toHaveBeenCalled();
    expect((await repo.getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("cookie com o segredo errado: forbidden, o setup segue sem dono e o cookie some", async () => {
    const { slug, cookie } = await createAnonymous();
    const { jar, values } = memoryJar({ [cookie]: generateEditSecret() });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo, env: DEV_ENV });
    expect(result).toBe("forbidden");
    expect(values.has(cookie)).toBe(false);
    expect((await repo.getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("setup que já tem outro dono: forbidden, sem trocar o dono", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    await repo.claim({ slug, dono_id: "usuario-1", segredo });
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-2", setups: repo, env: DEV_ENV });
    expect(result).toBe("forbidden");
    expect(values.has(cookie)).toBe(false);
    expect((await repo.listByOwner("usuario-1")).total).toBe(1);
    expect((await repo.listByOwner("usuario-2")).total).toBe(0);
  });

  it("setup expirado: not_found e o cookie some", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo, env: DEV_ENV });
    expect(result).toBe("not_found");
    expect(values.has(cookie)).toBe(false);
  });

  it("falha do repositório sobe e o cookie fica para tentar de novo", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const claim = vi.fn<SetupRepository["claim"]>().mockRejectedValue(new Error("disco cheio"));
    await expect(
      claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: { claim }, env: DEV_ENV }),
    ).rejects.toThrow("disco cheio");
    expect(values.get(cookie)).toBe(segredo);
  });
});

describe("nome do cookie: só slug válido, nada de injeção", () => {
  it.each([
    ["quebra de linha no fim", `${SLUG}\n`],
    ["CRLF e outro cabeçalho", `${SLUG}\r\nSet-Cookie: x=1`],
    ["atributo injetado", `${SLUG}; Path=/; Domain=evil.com`],
    ["sinal de igual", "Ab3dE5gH9="],
    ["espaço no começo", " Ab3dE5gH9"],
    ["byte nulo", "Ab3dE5gH9\u0000"],
    ["K de Kelvin (parece K)", "Ab3dE5gH9K"],
    ["dígito de largura total", "Ab3dE5gH9９"],
    ["letra acentuada", "Ab3dE5gH9é"],
    ["lista com o slug", [SLUG] as unknown as string],
  ])("%s: sem nome de cookie e sem ler o pote", (_, slug) => {
    expect(editCookieName(slug, DEV_ENV)).toBeNull();
    const get = vi.fn();
    expect(readEditSecret({ get }, slug, DEV_ENV)).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("todo slug sorteado vira um nome de cookie válido pela RFC 6265 (token)", async () => {
    const { generateSlug } = await import("./slug");
    for (let i = 0; i < 200; i += 1) {
      expect(editCookieName(generateSlug(), DEV_ENV)).toMatch(/^setupscape_edicao_[0-9A-Za-z]{10}$/);
    }
  });
});

describe("cabeçalho Set-Cookie do segredo (serializador do Next)", () => {
  const EXPIRES = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS).toISOString();

  async function responseJar() {
    const { ResponseCookies } = await import("next/dist/server/web/spec-extension/cookies");
    const headers = new Headers();
    return { cookies: new ResponseCookies(headers), headers };
  }

  it("desenvolvimento: HttpOnly, SameSite=lax, Path=/ e Expires = expira_em, sem Secure", async () => {
    const secret = generateEditSecret();
    const { cookies, headers } = await responseJar();
    cookies.set(`setupscape_edicao_${SLUG}`, secret, editCookieOptions(EXPIRES, "development"));
    expect(headers.getSetCookie()).toEqual([
      `setupscape_edicao_${SLUG}=${secret}; Path=/; Expires=Fri, 11 Dec 2026 12:00:00 GMT; ` +
        "HttpOnly; SameSite=lax",
    ]);
  });

  it("produção: o mesmo, com Secure", async () => {
    const secret = generateEditSecret();
    const { cookies, headers } = await responseJar();
    cookies.set(`setupscape_edicao_${SLUG}`, secret, editCookieOptions(EXPIRES, "production"));
    expect(headers.getSetCookie()).toEqual([
      `setupscape_edicao_${SLUG}=${secret}; Path=/; Expires=Fri, 11 Dec 2026 12:00:00 GMT; ` +
        "Secure; HttpOnly; SameSite=lax",
    ]);
  });

  it("o segredo vai sem escape (base64url) e não tem Max-Age nem Domain", async () => {
    const secret = generateEditSecret();
    const { cookies, headers } = await responseJar();
    cookies.set(`setupscape_edicao_${SLUG}`, secret, editCookieOptions(EXPIRES, "production"));
    const [header = ""] = headers.getSetCookie();
    expect(header.split(";")[0]).toBe(`setupscape_edicao_${SLUG}=${secret}`);
    expect(header).not.toMatch(/Max-Age|Domain/i);
  });

  it("apagar depois do claim: cabeçalho que vence o cookie no mesmo Path=/", async () => {
    const segredo = generateEditSecret();
    const cookie = `setupscape_edicao_${SLUG}`;
    const { cookies, headers } = await responseJar();
    const jar: EditCookieJar = {
      get: (name) => (name === cookie ? { value: segredo } : undefined),
      set: (name, value, options) => {
        cookies.set(name, value, options);
      },
      delete: (deletion) => {
        cookies.delete(deletion);
      },
    };
    const claim = vi.fn<SetupRepository["claim"]>().mockResolvedValue({
      ok: true,
      setup: {
        slug: SLUG,
        titulo: null,
        cena: createEmptyScene(),
        expira_em: null,
        criado_em: START.toISOString(),
        atualizado_em: START.toISOString(),
      },
    });
    expect(
      await claimWithEditCookie({ jar, slug: SLUG, donoId: "usuario-1", setups: { claim }, env: DEV_ENV }),
    ).toBe("claimed");
    expect(claim).toHaveBeenCalledWith({ slug: SLUG, dono_id: "usuario-1", segredo });
    expect(headers.getSetCookie()).toEqual([
      `${cookie}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
    ]);
  });

  it("produção com APP_URL https: grava __Host- com Secure e Path=/, e apaga com Secure (T76)", async () => {
    const segredo = generateEditSecret();
    const cookie = `__Host-setupscape_edicao_${SLUG}`;
    expect(editCookieName(SLUG, HTTPS_PRODUCTION)).toBe(cookie);
    const { cookies, headers } = await responseJar();
    cookies.set(cookie, segredo, editCookieOptions(EXPIRES, "production"));
    expect(headers.getSetCookie()).toEqual([
      `${cookie}=${segredo}; Path=/; Expires=Fri, 11 Dec 2026 12:00:00 GMT; ` +
        "Secure; HttpOnly; SameSite=lax",
    ]);

    const jar: EditCookieJar = {
      get: (name) => (name === cookie ? { value: segredo } : undefined),
      set: (name, value, options) => {
        cookies.set(name, value, options);
      },
      delete: (deletion) => {
        cookies.delete(deletion);
      },
    };
    const claim = vi.fn<SetupRepository["claim"]>().mockResolvedValue({ ok: false, reason: "not_found" });
    expect(
      await claimWithEditCookie({
        jar,
        slug: SLUG,
        donoId: "usuario-1",
        setups: { claim },
        env: HTTPS_PRODUCTION,
      }),
    ).toBe("not_found");
    expect(headers.getSetCookie()).toEqual([
      `${cookie}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure`,
    ]);
  });
});

describe("claimWithEditCookie: bordas", () => {
  let dir: string;
  let clock: Date;
  let repo: SetupRepository;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "setupscape-edit-cookie-bordas-"));
    clock = START;
    repo = createFileSetupRepository({ dir, now: () => clock, logger: { warn: vi.fn() } });
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function createAnonymous() {
    const { setup, segredo } = await repo.create({ cena: createEmptyScene(), dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    return { slug: setup.slug, segredo, cookie: `setupscape_edicao_${setup.slug}` };
  }

  it("um milissegundo antes de expirar ainda assume", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS - 1);
    const { jar } = memoryJar({ [cookie]: segredo });
    expect(await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo, env: DEV_ENV })).toBe(
      "claimed",
    );
    clock = new Date(START.getTime() + 10 * ANONYMOUS_SETUP_TTL_MS);
    expect((await repo.getBySlug(slug))?.expira_em).toBeNull();
  });

  it("setup que já é do mesmo dono: claimed sem mudar nada e o cookie some", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    await repo.claim({ slug, dono_id: "usuario-1", segredo });
    const before = await repo.getBySlug(slug);
    const { jar, values } = memoryJar({ [cookie]: generateEditSecret() });
    expect(await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo, env: DEV_ENV })).toBe(
      "claimed",
    );
    expect(values.has(cookie)).toBe(false);
    expect(await repo.getBySlug(slug)).toEqual(before);
  });

  it("slug que não existe: not_found e o cookie (inútil) some", async () => {
    const { jar, values } = memoryJar({ [`setupscape_edicao_${SLUG}`]: generateEditSecret() });
    expect(await claimWithEditCookie({ jar, slug: SLUG, donoId: "usuario-1", setups: repo, env: DEV_ENV })).toBe(
      "not_found",
    );
    expect(values.size).toBe(0);
  });

  it("só o cookie do slug pedido é lido e apagado; os de outros setups ficam", async () => {
    const first = await createAnonymous();
    const second = await createAnonymous();
    const { jar, values } = memoryJar({
      [first.cookie]: first.segredo,
      [second.cookie]: second.segredo,
    });
    expect(
      await claimWithEditCookie({ jar, slug: first.slug, donoId: "usuario-1", setups: repo, env: DEV_ENV }),
    ).toBe("claimed");
    expect([...values.keys()]).toEqual([second.cookie]);
    expect((await repo.getBySlug(second.slug))?.expira_em).not.toBeNull();
  });
});

describe("editCookiesToDrop", () => {
  const names = (count: number, prefix = "") =>
    Array.from(
      { length: count },
      (_, index) => `${prefix}setupscape_edicao_A${String(index).padStart(9, "0")}`,
    );
  /** Só os nomes do que sai, no desenvolvimento. */
  const dropped = (list: readonly string[], limit?: number) =>
    editCookiesToDrop(list, DEV_ENV, limit).map((cookie) => cookie.name);

  it("o limite é 20, contando o cookie novo", () => {
    expect(MAX_EDIT_COOKIES).toBe(20);
    expect(dropped(names(18))).toEqual([]);
    expect(dropped(names(19))).toEqual([]);
    expect(dropped(names(20))).toEqual(names(1));
  });

  it("com sobra, saem os primeiros do cabeçalho (os mais antigos)", () => {
    expect(dropped(names(25))).toEqual(names(6));
  });

  it("ignora outros cookies e nomes repetidos", () => {
    const list = ["setupscape_sessao", ...names(3), "tema", names(1)[0] ?? ""];
    expect(dropped(list, 3)).toEqual(names(1));
    expect(dropped(["setupscape_sessao", "tema"], 1)).toEqual([]);
  });

  it("limite 1: sai todo cookie de edição antigo", () => {
    expect(dropped(names(2), 1)).toEqual(names(2));
  });

  it("devolve o que `cookies().delete` recebe: Path=/, e Secure só em produção", () => {
    expect(editCookiesToDrop(names(20), DEV_ENV)).toEqual([
      { name: names(1)[0], path: "/", secure: false },
    ]);
  });

  describe("em produção com APP_URL https, com __Host- (T76)", () => {
    const hostNames = (count: number) => names(count, "__Host-");

    it("o limite de 20 conta os cookies com __Host- e os apaga com Secure e Path=/", () => {
      expect(editCookiesToDrop(hostNames(19), HTTPS_PRODUCTION)).toEqual([]);
      expect(editCookiesToDrop(hostNames(22), HTTPS_PRODUCTION)).toEqual(
        hostNames(3).map((name) => ({ name, path: "/", secure: true })),
      );
    });

    it("cookies de edição sem o prefixo não contam nem saem", () => {
      const list = [...names(25), ...hostNames(19), "__Host-setupscape_sessao"];
      expect(editCookiesToDrop(list, HTTPS_PRODUCTION)).toEqual([]);
      expect(editCookiesToDrop(hostNames(3), DEV_ENV)).toEqual([]);
    });
  });
});

describe("hasEditCookies", () => {
  it("vê um cookie de edição com o nome deste ambiente", () => {
    expect(hasEditCookies(["tema", "setupscape_edicao_Ab3dE5gH9k"], DEV_ENV)).toBe(true);
    expect(hasEditCookies(["__Host-setupscape_edicao_Ab3dE5gH9k"], HTTPS_PRODUCTION)).toBe(true);
  });

  it("sem cookie de edição, ou com o nome de outro ambiente, não", () => {
    expect(hasEditCookies([], DEV_ENV)).toBe(false);
    expect(hasEditCookies(["setupscape_sessao", "setupscape_tema"], DEV_ENV)).toBe(false);
    expect(hasEditCookies(["setupscape_edicao_Ab3dE5gH9k"], HTTPS_PRODUCTION)).toBe(false);
    expect(hasEditCookies([EDIT_COOKIE_PREFIX], DEV_ENV)).toBe(false);
  });
});
