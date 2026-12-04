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
  readEditSecret,
  type EditCookieJar,
} from "./edit-cookie";
import { generateEditSecret } from "./edit-secret";
import { ANONYMOUS_SETUP_TTL_MS } from "./expiration";
import { createFileSetupRepository } from "./file-repository";
import type { SetupRepository } from "./repository";

const SLUG = "Ab3dE5gH9k";
const START = new Date("2026-12-04T12:00:00.000Z");

/** Pote de cookies em memória com a mesma forma de `cookies()` do Next. */
function memoryJar(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const jar: EditCookieJar = {
    get: (name) => (values.has(name) ? { value: values.get(name) ?? "" } : undefined),
    set: (name, value) => {
      values.set(name, value);
    },
    delete: (name) => {
      values.delete(name);
    },
  };
  return { jar, values };
}

describe("editCookieName", () => {
  it("prefixa o slug", () => {
    expect(editCookieName(SLUG)).toBe(`setupscape_edicao_${SLUG}`);
    expect(EDIT_COOKIE_PREFIX).toBe("setupscape_edicao_");
  });

  it.each(["", "curto", "Ab3dE5gH9k!", "Ab3dE5gH9k0", "../Ab3dE5g", "Ab3dE5gH9;"])(
    "slug fora do formato (%j) não vira nome de cookie",
    (slug) => {
      expect(editCookieName(slug)).toBeNull();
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
    expect(readEditSecret(jar, SLUG)).toBe(secret);
  });

  it("cookie ausente, de outro slug ou fora do formato: null", () => {
    const secret = generateEditSecret();
    expect(readEditSecret(memoryJar().jar, SLUG)).toBeNull();
    expect(readEditSecret(memoryJar({ setupscape_edicao_Zz3dE5gH9k: secret }).jar, SLUG)).toBeNull();
    expect(
      readEditSecret(memoryJar({ [`setupscape_edicao_${SLUG}`]: "abc" }).jar, SLUG),
    ).toBeNull();
  });

  it("slug inválido nem consulta o cookie", () => {
    const get = vi.fn();
    expect(readEditSecret({ get }, "nao-e-slug")).toBeNull();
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
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo });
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
    });
    expect(result).toBe("no_secret");
    expect(claim).not.toHaveBeenCalled();
    expect((await repo.getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("cookie com o segredo errado: forbidden, o setup segue sem dono e o cookie some", async () => {
    const { slug, cookie } = await createAnonymous();
    const { jar, values } = memoryJar({ [cookie]: generateEditSecret() });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo });
    expect(result).toBe("forbidden");
    expect(values.has(cookie)).toBe(false);
    expect((await repo.getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("setup que já tem outro dono: forbidden, sem trocar o dono", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    await repo.claim({ slug, dono_id: "usuario-1", segredo });
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-2", setups: repo });
    expect(result).toBe("forbidden");
    expect(values.has(cookie)).toBe(false);
    expect((await repo.listByOwner("usuario-1")).total).toBe(1);
    expect((await repo.listByOwner("usuario-2")).total).toBe(0);
  });

  it("setup expirado: not_found e o cookie some", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const result = await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo });
    expect(result).toBe("not_found");
    expect(values.has(cookie)).toBe(false);
  });

  it("falha do repositório sobe e o cookie fica para tentar de novo", async () => {
    const { slug, segredo, cookie } = await createAnonymous();
    const { jar, values } = memoryJar({ [cookie]: segredo });
    const claim = vi.fn<SetupRepository["claim"]>().mockRejectedValue(new Error("disco cheio"));
    await expect(
      claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: { claim } }),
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
    expect(editCookieName(slug)).toBeNull();
    const get = vi.fn();
    expect(readEditSecret({ get }, slug)).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("todo slug sorteado vira um nome de cookie válido pela RFC 6265 (token)", async () => {
    const { generateSlug } = await import("./slug");
    for (let i = 0; i < 200; i += 1) {
      expect(editCookieName(generateSlug())).toMatch(/^setupscape_edicao_[0-9A-Za-z]{10}$/);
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
      delete: (name) => {
        cookies.delete(name);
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
      await claimWithEditCookie({ jar, slug: SLUG, donoId: "usuario-1", setups: { claim } }),
    ).toBe("claimed");
    expect(claim).toHaveBeenCalledWith({ slug: SLUG, dono_id: "usuario-1", segredo });
    expect(headers.getSetCookie()).toEqual([
      `${cookie}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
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
    expect(await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo })).toBe(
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
    expect(await claimWithEditCookie({ jar, slug, donoId: "usuario-1", setups: repo })).toBe(
      "claimed",
    );
    expect(values.has(cookie)).toBe(false);
    expect(await repo.getBySlug(slug)).toEqual(before);
  });

  it("slug que não existe: not_found e o cookie (inútil) some", async () => {
    const { jar, values } = memoryJar({ [`setupscape_edicao_${SLUG}`]: generateEditSecret() });
    expect(await claimWithEditCookie({ jar, slug: SLUG, donoId: "usuario-1", setups: repo })).toBe(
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
      await claimWithEditCookie({ jar, slug: first.slug, donoId: "usuario-1", setups: repo }),
    ).toBe("claimed");
    expect([...values.keys()]).toEqual([second.cookie]);
    expect((await repo.getBySlug(second.slug))?.expira_em).not.toBeNull();
  });
});

describe("editCookiesToDrop", () => {
  const names = (count: number) =>
    Array.from({ length: count }, (_, index) => `setupscape_edicao_A${String(index).padStart(9, "0")}`);

  it("o limite é 20, contando o cookie novo", () => {
    expect(MAX_EDIT_COOKIES).toBe(20);
    expect(editCookiesToDrop(names(18))).toEqual([]);
    expect(editCookiesToDrop(names(19))).toEqual([]);
    expect(editCookiesToDrop(names(20))).toEqual(names(1));
  });

  it("com sobra, saem os primeiros do cabeçalho (os mais antigos)", () => {
    expect(editCookiesToDrop(names(25))).toEqual(names(6));
  });

  it("ignora outros cookies e nomes repetidos", () => {
    const list = ["setupscape_sessao", ...names(3), "tema", names(1)[0] ?? ""];
    expect(editCookiesToDrop(list, 3)).toEqual(names(1));
    expect(editCookiesToDrop(["setupscape_sessao", "tema"], 1)).toEqual([]);
  });

  it("limite 1: sai todo cookie de edição antigo", () => {
    expect(editCookiesToDrop(names(2), 1)).toEqual(names(2));
  });
});
