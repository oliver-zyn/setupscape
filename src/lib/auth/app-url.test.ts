import { describe, expect, it } from "vitest";
import { AppUrlError, appUrlForMetadata, DEV_APP_URL, resolveAppUrl } from "./app-url";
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

describe("appUrlForMetadata", () => {
  it("lê APP_URL e, sem ela em desenvolvimento, usa localhost:3000", () => {
    expect(appUrlForMetadata({ APP_URL: "https://setupscape.app/qualquer" })).toBe(
      "https://setupscape.app",
    );
    expect(appUrlForMetadata({ NODE_ENV: "development" })).toBe(DEV_APP_URL);
  });

  it("em produção sem APP_URL, ou com APP_URL inválida, devolve null em vez de quebrar a página", () => {
    expect(appUrlForMetadata({ NODE_ENV: "production" })).toBeNull();
    expect(appUrlForMetadata({ APP_URL: "ftp://setupscape.app" })).toBeNull();
    expect(appUrlForMetadata({ APP_URL: "não é url" })).toBeNull();
  });
});

describe("appUrlForMetadata: casos de borda", () => {
  it.each([
    ["sem NODE_ENV", {}],
    ["em desenvolvimento", { NODE_ENV: "development" }],
    ["em teste", { NODE_ENV: "test" }],
    ["com APP_URL vazia", { APP_URL: "", NODE_ENV: "development" }],
    ["com APP_URL só de espaços", { APP_URL: " \t\n ", NODE_ENV: "development" }],
  ])("fora de produção, sem APP_URL (%s), usa localhost:3000", (_, env) => {
    expect(appUrlForMetadata(env)).toBe(DEV_APP_URL);
  });

  it.each([
    ["sem APP_URL", { NODE_ENV: "production" }],
    ["com APP_URL vazia", { APP_URL: "", NODE_ENV: "production" }],
    ["com APP_URL só de espaços", { APP_URL: "   ", NODE_ENV: "production" }],
  ])("em produção %s devolve null", (_, env) => {
    expect(appUrlForMetadata(env)).toBeNull();
  });

  it.each([
    ["caminho", "https://setupscape.example/app/s/", "https://setupscape.example"],
    ["busca e âncora", "https://setupscape.example/?utm=1#topo", "https://setupscape.example"],
    ["porta", "http://localhost:3210/entrar", "http://localhost:3210"],
    ["espaços nas pontas", "  https://setupscape.example/  ", "https://setupscape.example"],
    ["tab e quebra nas pontas", "\thttps://setupscape.example\n", "https://setupscape.example"],
  ])("com %s, em produção, vira só a origem", (_, value, expected) => {
    expect(appUrlForMetadata({ APP_URL: value, NODE_ENV: "production" })).toBe(expected);
  });

  it("a origem devolvida serve de metadataBase: new URL aceita e resolve caminhos relativos", () => {
    const base = appUrlForMetadata({ APP_URL: " https://setupscape.example/app/ ", NODE_ENV: "production" });
    expect(base).not.toBeNull();
    expect(new URL("/s/Ab3dE9xYz1/opengraph-image", base ?? undefined).href).toBe(
      "https://setupscape.example/s/Ab3dE9xYz1/opengraph-image",
    );
  });

  it.each([
    "não é url",
    "javascript:alert(1)",
    "ftp://setupscape.example",
    "mailto:dono@setupscape.example",
    "data:text/html,oi",
    "setupscape.example",
    "localhost:3000",
    "/s/Ab3dE9xYz1",
    "https://",
    "https://exemplo com espaço.com",
  ])("APP_URL inválida (%s) devolve null, em produção e fora dela", (value) => {
    expect(appUrlForMetadata({ APP_URL: value, NODE_ENV: "production" })).toBeNull();
    expect(appUrlForMetadata({ APP_URL: value, NODE_ENV: "development" })).toBeNull();
  });

  it("só engole o erro de APP_URL: outro erro sobe", () => {
    const env = {
      get APP_URL(): string {
        throw new TypeError("ambiente quebrado");
      },
    };
    expect(() => appUrlForMetadata(env)).toThrow(TypeError);
  });
});
