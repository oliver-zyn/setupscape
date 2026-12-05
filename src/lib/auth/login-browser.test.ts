import { describe, expect, it } from "vitest";
import {
  LOGIN_BROWSER_COOKIE,
  isSameLoginBrowser,
  loginBrowserCookieDeletion,
  loginBrowserCookieName,
  loginBrowserCookieOptions,
  loginBrowserKeyFor,
  readLoginBrowserKey,
} from "./login-browser";
import { LOGIN_TOKEN_TTL_MS } from "./repository";
import { TOKEN_PATTERN, generateToken, hashToken } from "./token";

/** Desenvolvimento: os nomes de sempre, sem `__Host-`. */
const DEV_ENV = { NODE_ENV: "development" };
const HTTPS_PRODUCTION = { NODE_ENV: "production", APP_URL: "https://setupscape.example" };

function jarWith(value?: string, name: string = LOGIN_BROWSER_COOKIE) {
  return {
    get: (cookie: string) => (cookie === name && value !== undefined ? { value } : undefined),
  };
}

describe("loginBrowserCookieOptions", () => {
  it("httpOnly, SameSite=Lax, caminho / e a vida do link (15 min a partir do pedido)", () => {
    const at = new Date("2026-12-04T12:00:00.000Z");
    expect(loginBrowserCookieOptions(at, "development")).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      expires: new Date(at.getTime() + LOGIN_TOKEN_TTL_MS),
    });
    expect(loginBrowserCookieOptions(at, "production").secure).toBe(true);
  });
});

describe("readLoginBrowserKey e loginBrowserKeyFor", () => {
  it("chave no formato: lida e reaproveitada (os links pedidos antes continuam valendo)", () => {
    const key = generateToken();
    expect(readLoginBrowserKey(jarWith(key), DEV_ENV)).toBe(key);
    expect(loginBrowserKeyFor(jarWith(key), DEV_ENV)).toBe(key);
  });

  it.each([
    ["ausente", undefined],
    ["vazia", ""],
    ["curta", "abc"],
    ["com caractere fora do base64url", `${"A".repeat(42)}=`],
  ])("chave %s: null na leitura e uma nova, aleatória, no pedido", (_, value) => {
    expect(readLoginBrowserKey(jarWith(value), DEV_ENV)).toBeNull();
    const first = loginBrowserKeyFor(jarWith(value), DEV_ENV);
    expect(first).toMatch(TOKEN_PATTERN);
    expect(loginBrowserKeyFor(jarWith(value), DEV_ENV)).not.toBe(first);
  });
});

describe("nome do cookie da chave do pedido (T76)", () => {
  it("no desenvolvimento, o de sempre; em produção com APP_URL https, com __Host-", () => {
    expect(loginBrowserCookieName(DEV_ENV)).toBe("setupscape_pedido_login");
    expect(loginBrowserCookieName(HTTPS_PRODUCTION)).toBe("__Host-setupscape_pedido_login");
    expect(loginBrowserCookieDeletion(HTTPS_PRODUCTION)).toEqual({
      name: "__Host-setupscape_pedido_login",
      path: "/",
      secure: true,
    });
  });

  it("em produção com https, lê só o cookie com __Host-: o nome sem prefixo não conta", () => {
    const key = generateToken();
    expect(readLoginBrowserKey(jarWith(key, "__Host-setupscape_pedido_login"), HTTPS_PRODUCTION)).toBe(key);
    expect(readLoginBrowserKey(jarWith(key), HTTPS_PRODUCTION)).toBeNull();
    expect(loginBrowserKeyFor(jarWith(key), HTTPS_PRODUCTION)).not.toBe(key);
    expect(readLoginBrowserKey(jarWith(key, "__Host-setupscape_pedido_login"), DEV_ENV)).toBeNull();
  });
});

describe("isSameLoginBrowser", () => {
  const key = generateToken();

  it("a chave do pedido confere com o hash guardado no token", () => {
    expect(isSameLoginBrowser(key, hashToken(key))).toBe(true);
  });

  it.each([
    ["chave de outro navegador", generateToken(), hashToken(key)],
    ["sem chave (link aberto em outro navegador)", null, hashToken(key)],
    ["token sem hash do navegador", key, null],
    ["hash ilegível", key, "abc"],
    ["hash em maiúsculas", key, hashToken(key).toUpperCase()],
    ["a própria chave no lugar do hash", key, key],
    ["chave fora do formato", "abc", hashToken("abc")],
  ])("%s: false, sem lançar", (_, browserKey, storedHash) => {
    expect(isSameLoginBrowser(browserKey, storedHash)).toBe(false);
  });
});
