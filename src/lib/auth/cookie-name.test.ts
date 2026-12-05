import { ResponseCookies } from "next/dist/server/web/spec-extension/cookies";
import { describe, expect, it } from "vitest";
import {
  HOST_COOKIE_PREFIX,
  cookieDeletion,
  cookieName,
  usesHostCookiePrefix,
  type CookieEnv,
} from "./cookie-name";
import { loginBrowserCookieName, loginBrowserCookieOptions } from "./login-browser";
import { sessionCookieDeletion, sessionCookieName, sessionCookieOptions } from "./session-cookie";

const HTTPS_URL = "https://setupscape.example";
const HTTPS_PRODUCTION = { NODE_ENV: "production", APP_URL: HTTPS_URL };

describe("usesHostCookiePrefix", () => {
  it.each([
    ["produção com APP_URL https", HTTPS_PRODUCTION],
    ["APP_URL https com caminho e espaço em volta", { NODE_ENV: "production", APP_URL: ` ${HTTPS_URL}/app/ ` }],
    ["protocolo em maiúsculas", { NODE_ENV: "production", APP_URL: "HTTPS://setupscape.example" }],
  ])("%s: usa __Host-", (_, env) => {
    expect(usesHostCookiePrefix(env)).toBe(true);
  });

  it.each([
    ["desenvolvimento, mesmo com APP_URL https", { NODE_ENV: "development", APP_URL: HTTPS_URL }],
    ["testes, mesmo com APP_URL https", { NODE_ENV: "test", APP_URL: HTTPS_URL }],
    ["sem NODE_ENV", { APP_URL: HTTPS_URL }],
    ["produção com APP_URL http (build testado localmente)", { NODE_ENV: "production", APP_URL: "http://localhost:3000" }],
    ["produção sem APP_URL", { NODE_ENV: "production" }],
    ["produção com APP_URL vazia", { NODE_ENV: "production", APP_URL: "  " }],
    ["produção com APP_URL inválida", { NODE_ENV: "production", APP_URL: "setupscape.example" }],
    ["desenvolvimento sem nada", {}],
  ])("%s: nomes de sempre", (_, env: CookieEnv) => {
    expect(usesHostCookiePrefix(env)).toBe(false);
  });
});

describe("cookieName e cookieDeletion", () => {
  it("o mesmo nome para ler, gravar e apagar", () => {
    expect(cookieName("setupscape_x", { NODE_ENV: "development" })).toBe("setupscape_x");
    expect(cookieName("setupscape_x", HTTPS_PRODUCTION)).toBe(`${HOST_COOKIE_PREFIX}setupscape_x`);
    expect(cookieDeletion("setupscape_x", { NODE_ENV: "development" })).toEqual({
      name: "setupscape_x",
      path: "/",
      secure: false,
    });
    expect(cookieDeletion("setupscape_x", HTTPS_PRODUCTION)).toEqual({
      name: "__Host-setupscape_x",
      path: "/",
      secure: true,
    });
    expect(
      cookieDeletion("setupscape_x", { NODE_ENV: "production", APP_URL: "http://localhost:3000" }),
    ).toEqual({ name: "setupscape_x", path: "/", secure: true });
  });

  it("cookie de sessão: o de sempre no desenvolvimento, __Host- em produção com https", () => {
    expect(sessionCookieName({ NODE_ENV: "development" })).toBe("setupscape_sessao");
    expect(sessionCookieName({ NODE_ENV: "test", APP_URL: HTTPS_URL })).toBe("setupscape_sessao");
    expect(sessionCookieName(HTTPS_PRODUCTION)).toBe("__Host-setupscape_sessao");
    expect(sessionCookieDeletion(HTTPS_PRODUCTION)).toEqual({
      name: "__Host-setupscape_sessao",
      path: "/",
      secure: true,
    });
  });
});

describe("cookies do login com __Host- (serializador do Next)", () => {
  const EXPIRES = "2026-12-11T12:00:00.000Z";

  function responseJar() {
    const headers = new Headers();
    return { cookies: new ResponseCookies(headers), headers };
  }

  it.each([
    ["sessão", sessionCookieName(HTTPS_PRODUCTION), sessionCookieOptions(EXPIRES, "production")],
    [
      "chave do pedido",
      loginBrowserCookieName(HTTPS_PRODUCTION),
      loginBrowserCookieOptions(new Date(EXPIRES), "production"),
    ],
  ])("%s: o cabeçalho cumpre o que o prefixo exige (Secure, Path=/, sem Domain)", (_, name, options) => {
    const { cookies, headers } = responseJar();
    cookies.set(name, "valor", options);
    const [header = ""] = headers.getSetCookie();
    expect(header.startsWith(`${HOST_COOKIE_PREFIX}setupscape_`)).toBe(true);
    expect(header).toContain("; Secure");
    expect(header).toContain("; Path=/;");
    expect(header).not.toMatch(/Domain/i);
  });

  it("apagar com cookieDeletion sai com Secure e Path=/; só com o nome, sairia sem Secure", () => {
    const { cookies, headers } = responseJar();
    cookies.delete(cookieDeletion("setupscape_sessao", HTTPS_PRODUCTION));
    expect(headers.getSetCookie()).toEqual([
      "__Host-setupscape_sessao=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure",
    ]);

    const plain = responseJar();
    plain.cookies.delete("__Host-setupscape_sessao");
    expect(plain.headers.getSetCookie()[0]).not.toContain("Secure");
  });

  it("onde o nome leva __Host-, as opções de gravação levam Secure", () => {
    const envs: CookieEnv[] = [
      HTTPS_PRODUCTION,
      { NODE_ENV: "production", APP_URL: "http://localhost:3000" },
      { NODE_ENV: "development", APP_URL: HTTPS_URL },
      { NODE_ENV: "test" },
    ];
    for (const env of envs) {
      if (!usesHostCookiePrefix(env)) continue;
      expect(sessionCookieOptions(EXPIRES, env.NODE_ENV)).toMatchObject({ secure: true, path: "/" });
      expect(loginBrowserCookieOptions(new Date(EXPIRES), env.NODE_ENV)).toMatchObject({
        secure: true,
        path: "/",
      });
      expect(cookieDeletion("setupscape_sessao", env).secure).toBe(true);
    }
  });
});
