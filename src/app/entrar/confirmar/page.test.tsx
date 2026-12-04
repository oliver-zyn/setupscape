import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmLoginForm } from "@/components/auth/ConfirmLoginForm";
import { ExpiredLinkNotice } from "@/components/auth/ExpiredLinkNotice";
import { getLoginTokenRepository } from "@/lib/server/repositories";
import ConfirmLoginPage from "./page";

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
});

afterEach(async () => {
  vi.unstubAllEnvs();
  resetAdapters();
  await rm(dir, { recursive: true, force: true });
});

describe("/entrar/confirmar", () => {
  it("token válido: mostra o botão com o e-mail mascarado, sem o e-mail inteiro nas props", async () => {
    const token = await issue();
    const page = await render({ token });
    expect(page.notice).toBeUndefined();
    expect(page.form?.props).toEqual({ token, maskedEmail: "fu***@ex***.com" });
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
    if (showsForm) expect(page.form?.props).toEqual({ token, maskedEmail: "fu***@ex***.com" });
    expect(page.text).not.toContain(EMAIL);
    // Abrir a página nunca gasta o token: o clique em "Entrar" ainda funciona.
    expect(await getLoginTokenRepository().consume(token)).toEqual({ email: EMAIL, retorno: "/s/abc" });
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
