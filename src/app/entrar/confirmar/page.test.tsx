import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmLoginForm } from "@/components/auth/ConfirmLoginForm";
import { ExpiredLinkNotice } from "@/components/auth/ExpiredLinkNotice";
import { LOGIN_BROWSER_COOKIE } from "@/lib/auth/login-browser";
import { generateToken, hashToken } from "@/lib/auth/token";
import { createEmptyScene } from "@/lib/scene/schema";
import { getLoginTokenRepository, getSetupRepository } from "@/lib/server/repositories";
import ConfirmLoginPage from "./page";

/** Cookies do navegador que abriu o link. */
const browserCookies = vi.hoisted(() => new Map<string, string>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = browserCookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
  }),
}));

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const EMAIL = "fulano.silva+setup@example.com";
let dir: string;

function resetAdapters() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
}

/** Elementos da árvore devolvida pela página, sem renderizar os componentes. */
function elements(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  return [node, ...elements(node.props.children)];
}

async function render(query: Record<string, string | string[] | undefined>) {
  const tree = await ConfirmLoginPage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve(query),
  } as PageProps<"/entrar/confirmar">);
  const all = elements(tree);
  return {
    form: all.find((element) => element.type === ConfirmLoginForm),
    notice: all.find((element) => element.type === ExpiredLinkNotice),
    text: JSON.stringify(all.map((element) => element.props)),
  };
}

async function issue(): Promise<string> {
  return (await getLoginTokenRepository().create({ email: EMAIL, retorno: "/s/abc" })).token;
}

beforeEach(async () => {
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-entrar-confirmar-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  resetAdapters();
  browserCookies.clear();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  resetAdapters();
  browserCookies.clear();
  await rm(dir, { recursive: true, force: true });
});

describe("/entrar/confirmar", () => {
  it("token válido: mostra o botão com o e-mail mascarado, sem o e-mail inteiro nas props", async () => {
    const token = await issue();
    const page = await render({ token });
    expect(page.notice).toBeUndefined();
    expect(page.form?.props).toEqual({ token, maskedEmail: "fu***@ex***.com", offerClaim: false });
    expect(page.text).not.toContain(EMAIL);
    expect(page.text).not.toContain("fulano");
    expect(page.text).not.toContain("example");
  });

  it.each([
    ["repetido com o válido primeiro", (token: string) => ({ token: [token, "outro"] }), true],
    ["repetido duas vezes igual", (token: string) => ({ token: [token, token] }), true],
    ["repetido com o válido depois", (token: string) => ({ token: ["outro", token] }), false],
    ["repetido com vazio primeiro", (token: string) => ({ token: ["", token] }), false],
    ["vazio", () => ({ token: "" }), false],
    ["lista vazia", () => ({ token: [] }), false],
    ["ausente", () => ({}), false],
    ["só em outro parâmetro", (token: string) => ({ tokens: token }), false],
  ])("token %s", async (_, query, showsForm) => {
    const token = await issue();
    const page = await render(query(token));
    expect(page.form !== undefined).toBe(showsForm);
    expect(page.notice !== undefined).toBe(!showsForm);
    if (showsForm) {
      expect(page.form?.props).toEqual({ token, maskedEmail: "fu***@ex***.com", offerClaim: false });
    }
    expect(page.text).not.toContain(EMAIL);
    // Abrir a página nunca gasta o token: o clique em "Entrar" ainda funciona.
    expect(await getLoginTokenRepository().consume(token)).toEqual({
      email: EMAIL,
      retorno: "/s/abc",
      navegador_hash: null,
    });
  });

  it("token já consumido: aviso de link inválido, sem e-mail nenhum", async () => {
    const token = await issue();
    await getLoginTokenRepository().consume(token);
    const page = await render({ token });
    expect(page.form).toBeUndefined();
    expect(page.notice).toBeDefined();
    expect(page.text).not.toContain("***");
  });
});

describe("/entrar/confirmar com o setup do retorno salvo neste navegador (T57)", () => {
  /** Chave do pedido de login deste navegador (o cookie que o pedido grava). */
  const BROWSER_KEY = generateToken();

  async function savedHere(): Promise<{ slug: string; secret: string }> {
    const cena = { ...createEmptyScene(), itens: [{ slot: "mouse" as const, produto_id: "mouse-a" }] };
    const { setup, segredo } = await getSetupRepository().create({ cena, dono_id: null });
    if (segredo === null) throw new Error("setup sem dono precisa vir com segredo");
    browserCookies.set(`setupscape_edicao_${setup.slug}`, segredo);
    browserCookies.set(LOGIN_BROWSER_COOKIE, BROWSER_KEY);
    return { slug: setup.slug, secret: segredo };
  }

  it("link pedido neste navegador: pergunta com a conta mascarada, sem mover nada nem gastar o token", async () => {
    const { slug } = await savedHere();
    const { token } = await getLoginTokenRepository().create({
      email: EMAIL,
      retorno: `/s/${slug}`,
      navegador_hash: hashToken(BROWSER_KEY),
    });
    const page = await render({ token });
    expect(page.form?.props).toEqual({ token, maskedEmail: "fu***@ex***.com", offerClaim: true });
    expect(page.text).not.toContain(BROWSER_KEY);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
    expect(await getLoginTokenRepository().peek(token)).not.toBeNull();
  });

  it("ataque: link pedido por outra conta em outro navegador com o retorno do setup daqui: só Entrar, com a conta do link mascarada", async () => {
    const { slug, secret } = await savedHere();
    const { token } = await getLoginTokenRepository().create({
      email: "atacante@example.com",
      retorno: `/s/${slug}`,
      navegador_hash: hashToken(generateToken()),
    });
    const page = await render({ token });
    expect(page.form?.props).toEqual({ token, maskedEmail: "at***@ex***.com", offerClaim: false });
    expect(page.text).not.toContain("atacante");
    expect(page.text).not.toContain(secret);
    expect((await getSetupRepository().getBySlug(slug))?.expira_em).not.toBeNull();
  });

  it("sem o cookie do setup: só o botão Entrar", async () => {
    const { slug } = await savedHere();
    browserCookies.delete(`setupscape_edicao_${slug}`);
    const { token } = await getLoginTokenRepository().create({
      email: EMAIL,
      retorno: `/s/${slug}`,
      navegador_hash: hashToken(BROWSER_KEY),
    });
    expect((await render({ token })).form?.props).toMatchObject({ offerClaim: false });
  });
});
