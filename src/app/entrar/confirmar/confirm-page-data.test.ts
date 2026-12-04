import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LOGIN_TOKENS_FILE,
  createFileLoginTokenRepository,
} from "@/lib/auth/file-login-token-repository";
import { LOGIN_TOKEN_TTL_MS } from "@/lib/auth/repository";
import { generateToken } from "@/lib/auth/token";
import { loadConfirmPageData } from "./confirm-page-data";

const START = new Date("2026-12-04T12:00:00.000Z").getTime();
const EMAIL = "fulano@example.com";
let now: number;
let dir: string;

function tokens() {
  return createFileLoginTokenRepository({ dir, now: () => new Date(now), logger: { warn: () => {} } });
}

async function issue(): Promise<string> {
  return (await tokens().create({ email: EMAIL, retorno: "/s/abc" })).token;
}

beforeEach(async () => {
  now = START;
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-confirmar-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadConfirmPageData", () => {
  it("token válido: devolve o token e só o e-mail mascarado", async () => {
    const token = await issue();
    const data = await loadConfirmPageData(token, tokens());
    expect(data).toEqual({ status: "ready", token, maskedEmail: "fu***@ex***.com" });
    expect(JSON.stringify(data)).not.toContain(EMAIL);
  });

  it("abrir a página não gasta o token: o clique depois ainda entra", async () => {
    const token = await issue();
    const before = await readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8");
    await loadConfirmPageData(token, tokens());
    await loadConfirmPageData(token, tokens());
    expect(await readFile(path.join(dir, LOGIN_TOKENS_FILE), "utf8")).toBe(before);
    expect(await tokens().consume(token)).toEqual({ email: EMAIL, retorno: "/s/abc" });
  });

  it("token repetido na URL: vale o primeiro", async () => {
    const token = await issue();
    expect(await loadConfirmPageData([token, "outro"], tokens())).toMatchObject({
      status: "ready",
      token,
    });
    expect(await loadConfirmPageData(["outro", token], tokens())).toEqual({ status: "invalid" });
  });

  it.each([
    ["o mesmo token duas vezes", (token: string) => [token, token], "ready"],
    ["token e depois vazio", (token: string) => [token, ""], "ready"],
    ["vazio e depois o token", (token: string) => ["", token], "invalid"],
    ["dois vazios", () => ["", ""], "invalid"],
    ["token com espaço e depois o token", (token: string) => [` ${token}`, token], "invalid"],
  ])("query repetida (%s): só o primeiro conta", async (_, param, status) => {
    const token = await issue();
    const data = await loadConfirmPageData(param(token), tokens());
    expect(data.status).toBe(status);
    expect(JSON.stringify(data)).not.toContain(EMAIL);
    // Ler a página, qualquer que seja o resultado, não gasta o token.
    expect(await tokens().consume(token)).toEqual({ email: EMAIL, retorno: "/s/abc" });
  });

  it("e-mail com +tag e subdomínio sai mascarado, sem o usuário nem o domínio", async () => {
    const email = "joao.silva+setup@mail.empresa.com.br";
    const { token } = await tokens().create({ email, retorno: null });
    const data = await loadConfirmPageData(token, tokens());
    expect(data).toEqual({ status: "ready", token, maskedEmail: "jo***@ma***.com.br" });
  });

  it("token vencido: aviso de link inválido", async () => {
    const token = await issue();
    now = START + LOGIN_TOKEN_TTL_MS;
    expect(await loadConfirmPageData(token, tokens())).toEqual({ status: "invalid" });
  });

  it("token já usado: aviso de link inválido", async () => {
    const token = await issue();
    await tokens().consume(token);
    expect(await loadConfirmPageData(token, tokens())).toEqual({ status: "invalid" });
  });

  it.each([
    ["ausente", undefined],
    ["vazio", ""],
    ["fora do formato", "abc"],
    ["lista vazia", []],
  ])("token %s: aviso de link inválido sem ler o arquivo", async (_, param) => {
    let reads = 0;
    const spy = {
      peekEmail: async () => {
        reads += 1;
        return EMAIL;
      },
    };
    expect(await loadConfirmPageData(param, spy)).toEqual({ status: "invalid" });
    expect(reads).toBe(0);
  });

  it("token no formato certo mas desconhecido: aviso de link inválido", async () => {
    await issue();
    expect(await loadConfirmPageData(generateToken(), tokens())).toEqual({ status: "invalid" });
  });
});
