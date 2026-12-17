import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOGIN_TOKENS_FILE,
  createFileLoginTokenRepository,
} from "@/lib/auth/file-login-token-repository";
import { LOGIN_BROWSER_COOKIE } from "@/lib/auth/login-browser";
import { LOGIN_TOKEN_TTL_MS } from "@/lib/auth/repository";
import { generateToken, hashToken } from "@/lib/auth/token";
import { createEmptyScene } from "@/lib/scene/schema";
import { createFileSetupRepository } from "@/lib/setups/file-repository";
import { loadConfirmPageData, type ConfirmPageDeps } from "./confirm-page-data";

const START = new Date("2026-12-04T12:00:00.000Z").getTime();
const EMAIL = "fulano@example.com";
let now: number;
let dir: string;
/** Cookies do navegador que abriu o link. */
let cookies: Map<string, string>;

function tokens() {
  return createFileLoginTokenRepository({ dir, now: () => new Date(now), logger: { warn: () => {} } });
}

function setups() {
  return createFileSetupRepository({ dir, now: () => new Date(now), logger: { warn: () => {} } });
}

function deps(overrides: Partial<ConfirmPageDeps> = {}): ConfirmPageDeps {
  const jar = {
    get: (name: string) => (cookies.has(name) ? { value: cookies.get(name) ?? "" } : undefined),
  };
  // Desenvolvimento: os cookies têm os nomes de sempre, sem `__Host-`.
  const env = { NODE_ENV: "development" };
  return { tokens: tokens(), jar, setups: setups(), env, ...overrides };
}

async function issue(): Promise<string> {
  return (await tokens().create({ email: EMAIL, retorno: "/s/abc" })).token;
}

beforeEach(async () => {
  now = START;
  cookies = new Map();
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-confirmar-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadConfirmPageData", () => {
  it("token válido: devolve o token e só o e-mail mascarado", async () => {
    const token = await issue();
    const data = await loadConfirmPageData(token, deps());
    expect(data).toEqual({ status: "ready", token, maskedEmail: "fu***@ex***.com", offerClaim: false });
    expect(JSON.stringify(data)).not.toContain(EMAIL);
  });

  it("abrir a página não gasta o token: o clique depois ainda entra", async () => {
    const token = await issue();
    const before = await readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8");
    await loadConfirmPageData(token, deps());
    await loadConfirmPageData(token, deps());
    expect(await readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8")).toBe(before);
    expect(await tokens().consume(token)).toEqual({ email: EMAIL, retorno: "/s/abc", navegador_hash: null });
  });

  it("token repetido na URL: vale o primeiro", async () => {
    const token = await issue();
    expect(await loadConfirmPageData([token, "outro"], deps())).toMatchObject({
      status: "ready",
      token,
    });
    expect(await loadConfirmPageData(["outro", token], deps())).toEqual({ status: "invalid" });
  });

  it.each([
    ["o mesmo token duas vezes", (token: string) => [token, token], "ready"],
    ["token e depois vazio", (token: string) => [token, ""], "ready"],
    ["vazio e depois o token", (token: string) => ["", token], "invalid"],
    ["dois vazios", () => ["", ""], "invalid"],
    ["token com espaço e depois o token", (token: string) => [` ${token}`, token], "invalid"],
  ])("query repetida (%s): só o primeiro conta", async (_, param, status) => {
    const token = await issue();
    const data = await loadConfirmPageData(param(token), deps());
    expect(data.status).toBe(status);
    expect(JSON.stringify(data)).not.toContain(EMAIL);
    // Ler a página, qualquer que seja o resultado, não gasta o token.
    expect(await tokens().consume(token)).toEqual({ email: EMAIL, retorno: "/s/abc", navegador_hash: null });
  });

  it("e-mail com +tag e subdomínio sai mascarado, sem o usuário nem o domínio", async () => {
    const email = "joao.silva+setup@mail.empresa.com.br";
    const { token } = await tokens().create({ email, retorno: null });
    const data = await loadConfirmPageData(token, deps());
    expect(data).toEqual({
      status: "ready",
      token,
      maskedEmail: "jo***@ma***.com.br",
      offerClaim: false,
    });
  });

  it("token vencido: aviso de link inválido", async () => {
    const token = await issue();
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await loadConfirmPageData(token, deps())).toEqual({ status: "invalid" });
  });

  it("token já usado: aviso de link inválido", async () => {
    const token = await issue();
    await tokens().consume(token);
    expect(await loadConfirmPageData(token, deps())).toEqual({ status: "invalid" });
  });

  it.each([
    ["ausente", undefined],
    ["vazio", ""],
    ["fora do formato", "abc"],
    ["lista vazia", []],
  ])("token %s: aviso de link inválido sem ler o arquivo", async (_, param) => {
    let reads = 0;
    const spy = {
      peek: async () => {
        reads += 1;
        return { email: EMAIL, retorno: null, navegador_hash: null };
      },
    };
    expect(await loadConfirmPageData(param, deps({ tokens: spy }))).toEqual({ status: "invalid" });
    expect(reads).toBe(0);
  });

  it("token no formato certo mas desconhecido: aviso de link inválido", async () => {
    await issue();
    expect(await loadConfirmPageData(generateToken(), deps())).toEqual({ status: "invalid" });
  });
});

describe("loadConfirmPageData: guardar o setup do retorno (T57)", () => {
  const SCENE = {
    ...createEmptyScene(),
    itens: [{ slot: "monitor" as const, formato: "plano" as const, tamanho: 27, orientacao: "paisagem" as const }],
  };
  /** Chave do pedido de login deste navegador (o cookie que o pedido grava). */
  const BROWSER_KEY = generateToken();

  beforeEach(() => {
    cookies.set(LOGIN_BROWSER_COOKIE, BROWSER_KEY);
  });

  /** Setup salvo sem conta neste navegador: o segredo fica no cookie dele. */
  async function savedHere(): Promise<{ slug: string; secret: string; cookie: string }> {
    const { setup, segredo } = await setups().create({ cena: SCENE, dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    const cookie = `setupscape_edicao_${setup.slug}`;
    cookies.set(cookie, segredo);
    return { slug: setup.slug, secret: segredo, cookie };
  }

  /** Link pedido neste navegador (padrão) ou em outro, com outra chave ou sem nenhuma. */
  async function pageFor(
    email: string,
    retorno: string | null,
    requestedBy: "here" | "elsewhere" | "no_key" = "here",
  ) {
    const navegador_hash = {
      here: hashToken(BROWSER_KEY),
      elsewhere: hashToken(generateToken()),
      no_key: null,
    }[requestedBy];
    const { token } = await tokens().create({ email, retorno, navegador_hash });
    return { token, data: await loadConfirmPageData(token, deps()) };
  }

  it("link pedido aqui, retorno /s/<slug> com o cookie do setup sem dono: pergunta, sem gastar o token nem mexer no setup", async () => {
    const { slug } = await savedHere();
    const { token, data } = await pageFor(EMAIL, `/s/${slug}`);
    expect(data).toEqual({ status: "ready", token, maskedEmail: "fu***@ex***.com", offerClaim: true });
    expect((await setups().getBySlug(slug))?.expira_em).not.toBeNull();
    expect(await tokens().consume(token)).toMatchObject({ email: EMAIL, retorno: `/s/${slug}` });
  });

  it.each([
    ["com a chave do navegador de quem atacou", "elsewhere"],
    ["sem chave de navegador", "no_key"],
  ] as const)(
    "ataque: link pedido em outro navegador (%s) com o retorno do setup daqui: só Entrar, com a conta do link mascarada",
    async (_, requestedBy) => {
      const { slug, secret } = await savedHere();
      const { data } = await pageFor("atacante@golpe.example.com.br", `/s/${slug}`, requestedBy);
      expect(data).toMatchObject({ status: "ready", maskedEmail: "at***@go***.com.br", offerClaim: false });
      expect(JSON.stringify(data)).not.toContain("atacante");
      expect(JSON.stringify(data)).not.toContain(secret);
    },
  );

  it("link pedido aqui, mas a chave do navegador sumiu ou foi trocada: só Entrar", async () => {
    const { slug } = await savedHere();
    cookies.delete(LOGIN_BROWSER_COOKIE);
    expect((await pageFor(EMAIL, `/s/${slug}`)).data).toMatchObject({ offerClaim: false });
    cookies.set(LOGIN_BROWSER_COOKIE, generateToken());
    expect((await pageFor("b@example.com", `/s/${slug}`)).data).toMatchObject({ offerClaim: false });
    cookies.set(LOGIN_BROWSER_COOKIE, "curto");
    expect((await pageFor("c@example.com", `/s/${slug}`)).data).toMatchObject({ offerClaim: false });
  });

  it("retorno com busca ou âncora no mesmo setup: pergunta", async () => {
    const { slug } = await savedHere();
    expect((await pageFor(EMAIL, `/s/${slug}?x=1#topo`)).data).toMatchObject({ offerClaim: true });
  });

  it("sem o cookie deste setup (salvo em outro aparelho): só Entrar", async () => {
    const { slug, cookie } = await savedHere();
    cookies.delete(cookie);
    expect((await pageFor(EMAIL, `/s/${slug}`)).data).toMatchObject({ offerClaim: false });
  });

  it("cookie de outro setup ou fora do formato: só Entrar", async () => {
    const first = await savedHere();
    const second = await savedHere();
    cookies.delete(second.cookie);
    expect((await pageFor(EMAIL, `/s/${second.slug}`)).data).toMatchObject({ offerClaim: false });
    cookies.set(first.cookie, "curto");
    expect((await pageFor("b@example.com", `/s/${first.slug}`)).data).toMatchObject({
      offerClaim: false,
    });
  });

  it("setup que já tem dono ou que expirou: só Entrar", async () => {
    const owned = await savedHere();
    await setups().claim({ slug: owned.slug, dono_id: "usuario-1", segredo: owned.secret });
    cookies.set(owned.cookie, owned.secret);
    expect((await pageFor(EMAIL, `/s/${owned.slug}`)).data).toMatchObject({ offerClaim: false });

    const expired = await savedHere();
    now = START + 7 * 24 * 60 * 60 * 1000;
    expect((await pageFor("b@example.com", `/s/${expired.slug}`)).data).toMatchObject({
      offerClaim: false,
    });
  });

  it.each([
    ["sem retorno", null],
    ["a página inicial", "/"],
    ["uma subpágina do setup", "/s/SLUG/extra"],
  ])("retorno %s: só Entrar, sem consultar setup nenhum", async (_, retorno) => {
    const { slug } = await savedHere();
    const getBySlug = vi.fn(setups().getBySlug);
    const { token } = await tokens().create({
      email: EMAIL,
      retorno: retorno?.replace("SLUG", slug) ?? null,
      navegador_hash: hashToken(BROWSER_KEY),
    });
    const data = await loadConfirmPageData(token, deps({ setups: { getBySlug } }));
    expect(data).toMatchObject({ status: "ready", offerClaim: false });
    expect(getBySlug).not.toHaveBeenCalled();
  });

  it("em produção com APP_URL https, a chave do pedido e o segredo vêm dos cookies __Host- (T76)", async () => {
    const { slug, secret, cookie } = await savedHere();
    const env = { NODE_ENV: "production", APP_URL: "https://setupscape.example" };
    const { token } = await tokens().create({
      email: EMAIL,
      retorno: `/s/${slug}`,
      navegador_hash: hashToken(BROWSER_KEY),
    });
    // Só os nomes sem prefixo (plantados por um subdomínio, por exemplo): não contam.
    expect(await loadConfirmPageData(token, deps({ env }))).toMatchObject({ offerClaim: false });
    cookies.set(`__Host-${LOGIN_BROWSER_COOKIE}`, BROWSER_KEY);
    expect(await loadConfirmPageData(token, deps({ env }))).toMatchObject({ offerClaim: false });
    cookies.set(`__Host-${cookie}`, secret);
    expect(await loadConfirmPageData(token, deps({ env }))).toMatchObject({ offerClaim: true });
  });
});
