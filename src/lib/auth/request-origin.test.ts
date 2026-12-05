import { describe, expect, it } from "vitest";
import { DEV_APP_URL } from "./app-url";
import { isSameOriginRequest } from "./request-origin";

const APP_URL = "https://setupscape.example";
const WITH_APP_URL = { APP_URL, NODE_ENV: "production" };
const WITHOUT_APP_URL = { NODE_ENV: "development" };

function request(fields: Record<string, string>): Headers {
  return new Headers(fields);
}

describe("isSameOriginRequest", () => {
  it("POST da própria página (Origin igual ao host, Sec-Fetch-Site same-origin): aceita", () => {
    const headers = request({
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
    });
    expect(isSameOriginRequest(headers, WITHOUT_APP_URL)).toBe(true);
    expect(isSameOriginRequest(headers, WITH_APP_URL)).toBe(true);
  });

  it("atrás de um proxy: vale o x-forwarded-host, como no Next", () => {
    const headers = request({
      host: "127.0.0.1:8080",
      "x-forwarded-host": "setupscape.example",
      origin: "https://setupscape.example",
    });
    expect(isSameOriginRequest(headers, WITHOUT_APP_URL)).toBe(true);
  });

  it("proxy que manda o próprio host: aceita quando Origin é a origem de APP_URL", () => {
    const headers = request({ host: "127.0.0.1:8080", origin: APP_URL });
    expect(isSameOriginRequest(headers, WITH_APP_URL)).toBe(true);
    expect(isSameOriginRequest(headers, WITHOUT_APP_URL)).toBe(false);
    expect(isSameOriginRequest(headers, { APP_URL: `${APP_URL}/app/` })).toBe(true);
  });

  it.each([
    ["outro site", "https://evil.example"],
    ["outro subdomínio", "https://app.setupscape.example"],
    ["mesmo domínio em outra porta", "https://setupscape.example:8443"],
    ["Origin null (iframe isolado, redirecionamento)", "null"],
    ["Origin vazio", ""],
    ["Origin com caminho", "https://setupscape.example/s/abc"],
    ["Origin com porta padrão escrita", "https://setupscape.example:443"],
    ["Origin com usuário", "https://x@setupscape.example"],
    ["outro protocolo", "ftp://setupscape.example"],
    ["lixo", "setupscape.example"],
  ])("Origin de %s: recusa", (_, origin) => {
    const headers = request({ host: "setupscape.example", origin });
    expect(isSameOriginRequest(headers, WITH_APP_URL)).toBe(false);
  });

  it("sem Origin (o Next deixa passar): recusa, mesmo com Sec-Fetch-Site same-origin", () => {
    expect(isSameOriginRequest(request({ host: "setupscape.example" }), WITH_APP_URL)).toBe(false);
    expect(
      isSameOriginRequest(
        request({ host: "setupscape.example", "sec-fetch-site": "same-origin" }),
        WITH_APP_URL,
      ),
    ).toBe(false);
  });

  it("sem Origin, com Referer do próprio site: recusa (o Referer não substitui o Origin)", () => {
    const headers = request({
      host: "setupscape.example",
      referer: `${APP_URL}/entrar`,
      "sec-fetch-site": "same-origin",
    });
    expect(isSameOriginRequest(headers, WITH_APP_URL)).toBe(false);
  });

  it.each(["cross-site", "same-site", "none", ""])(
    "Sec-Fetch-Site %j: recusa, mesmo com Origin certo",
    (site) => {
      const headers = request({ host: "setupscape.example", origin: APP_URL, "sec-fetch-site": site });
      expect(isSameOriginRequest(headers, WITH_APP_URL)).toBe(false);
    },
  );

  it("sem host nem x-forwarded-host e sem APP_URL: recusa", () => {
    expect(isSameOriginRequest(request({ origin: APP_URL }), WITHOUT_APP_URL)).toBe(false);
  });

  it("host em maiúsculas e x-forwarded-host com vários valores: compara o primeiro, sem caixa", () => {
    expect(
      isSameOriginRequest(request({ host: "SetupScape.Example", origin: APP_URL }), WITHOUT_APP_URL),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request({
          host: "interno:3000",
          "x-forwarded-host": "setupscape.example, proxy.interno",
          origin: APP_URL,
        }),
        WITHOUT_APP_URL,
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request({ host: "setupscape.example", "x-forwarded-host": "evil.example", origin: APP_URL }),
        WITHOUT_APP_URL,
      ),
    ).toBe(false);
  });

  it("sem APP_URL: no desenvolvimento vale também a origem padrão dos links; em produção, só o host", () => {
    const headers = request({ host: "127.0.0.1:3210", origin: DEV_APP_URL });
    expect(isSameOriginRequest(headers, WITHOUT_APP_URL)).toBe(true);
    expect(isSameOriginRequest(headers, { NODE_ENV: "production" })).toBe(false);
  });

  it("APP_URL inválida não aceita nada por ela (e não lança)", () => {
    const headers = request({ host: "interno:3000", origin: "https://setupscape.example" });
    expect(isSameOriginRequest(headers, { APP_URL: "não é url", NODE_ENV: "production" })).toBe(false);
    expect(isSameOriginRequest(headers, { APP_URL: "ftp://x", NODE_ENV: "production" })).toBe(false);
  });
});
