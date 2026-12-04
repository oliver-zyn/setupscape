import { describe, expect, it } from "vitest";
import { AppUrlError, DEV_APP_URL, resolveAppUrl } from "./app-url";
import { SESSION_TTL_MS } from "./repository";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "./session-cookie";

describe("resolveAppUrl", () => {
  it("usa a origem de APP_URL, sem barra no fim", () => {
    expect(resolveAppUrl({ APP_URL: "https://setupscape.example/" })).toBe(
      "https://setupscape.example",
    );
    expect(resolveAppUrl({ APP_URL: " http://localhost:3457 ", NODE_ENV: "production" })).toBe(
      "http://localhost:3457",
    );
  });

  it("sem APP_URL, usa localhost em desenvolvimento e lança em produção", () => {
    expect(resolveAppUrl({ NODE_ENV: "development" })).toBe(DEV_APP_URL);
    expect(resolveAppUrl({ APP_URL: "  " })).toBe(DEV_APP_URL);
    expect(() => resolveAppUrl({ NODE_ENV: "production" })).toThrow(AppUrlError);
    expect(() => resolveAppUrl({ NODE_ENV: "production", APP_URL: "" })).toThrow(
      /APP_URL não definida/,
    );
  });

  it.each(["não é url", "javascript:alert(1)", "ftp://setupscape.example"])(
    "recusa APP_URL %s",
    (value) => {
      expect(() => resolveAppUrl({ APP_URL: value })).toThrow(AppUrlError);
    },
  );
});

describe("sessionCookieOptions", () => {
  const expiresAt = "2027-01-03T12:00:00.000Z";

  it("httpOnly, SameSite=Lax, path / e vencimento da sessão", () => {
    expect(SESSION_COOKIE_NAME).toBe("setupscape_sessao");
    expect(sessionCookieOptions(expiresAt, "development")).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      expires: new Date(expiresAt),
    });
  });

  it("Secure só em produção", () => {
    expect(sessionCookieOptions(expiresAt, "production").secure).toBe(true);
    expect(sessionCookieOptions(expiresAt, "test").secure).toBe(false);
  });
});

describe("resolveAppUrl: casos de borda", () => {
  it.each([
    ["caminho", "https://setupscape.example/app/", "https://setupscape.example"],
    ["busca e âncora", "https://setupscape.example/?x=1#y", "https://setupscape.example"],
    ["porta", "http://localhost:3210/entrar", "http://localhost:3210"],
    ["usuário e senha", "https://user:senha@setupscape.example/", "https://setupscape.example"],
    ["maiúsculas no host", "HTTPS://SetupScape.Example", "https://setupscape.example"],
  ])("com %s, vira só a origem", (_, value, expected) => {
    expect(resolveAppUrl({ APP_URL: value, NODE_ENV: "production" })).toBe(expected);
  });

  it("em produção, APP_URL só com espaços conta como ausente e lança", () => {
    expect(() => resolveAppUrl({ APP_URL: "   ", NODE_ENV: "production" })).toThrow(
      /APP_URL não definida/,
    );
  });

  it.each(["/entrar", "localhost:3000", "setupscape.example"])(
    "recusa APP_URL sem esquema http(s): %s",
    (value) => {
      expect(() => resolveAppUrl({ APP_URL: value })).toThrow(AppUrlError);
    },
  );
});

describe("sessionCookieOptions: vencimento", () => {
  it("vence junto com a sessão, 30 dias depois do login", () => {
    const loginAt = Date.parse("2026-12-04T12:00:00.000Z");
    const expiraEm = new Date(loginAt + SESSION_TTL_MS).toISOString();
    const options = sessionCookieOptions(expiraEm, "production");
    expect(options.expires.getTime() - loginAt).toBe(30 * 24 * 60 * 60 * 1000);
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", secure: true, path: "/" });
  });

  it.each([undefined, "development", "test", "Production"])(
    "Secure desligado fora de NODE_ENV=production (%s)",
    (nodeEnv) => {
      expect(sessionCookieOptions("2027-01-03T12:00:00.000Z", nodeEnv).secure).toBe(false);
    },
  );
});
