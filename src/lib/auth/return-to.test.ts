import { describe, expect, it } from "vitest";
import { RETURN_TO_PARAM, loginHref, sanitizeReturnTo } from "./return-to";

describe("sanitizeReturnTo", () => {
  it.each([
    "/",
    "/s/abc123",
    "/s/abc?aba=lista#pecas",
    "/%2F%2Fevil.com",
    "/entrarx",
  ])(
    "aceita o caminho relativo %s",
    (value) => {
      expect(sanitizeReturnTo(value)).toBe(value);
    },
  );

  it.each([
    ["/entrar/../s/abc", "/s/abc"],
    ["/s/./abc?x=1#y", "/s/abc?x=1#y"],
    ["/s/%2e%2e/t/abc", "/t/abc"],
    ["/s/ç", "/s/%C3%A7"],
  ])("devolve %s já resolvido: %s", (value, expected) => {
    expect(sanitizeReturnTo(value)).toBe(expected);
    expect(sanitizeReturnTo(expected)).toBe(expected);
  });

  it.each(["/.//evil.com", "/..//evil.com", "/%2e%2e//evil.com", "/%2E//evil.com"])(
    "recusa %s, que resolve para //evil.com",
    (value) => {
      expect(sanitizeReturnTo(value)).toBeNull();
    },
  );

  it("recusa o que passa de 512 caracteres depois de resolver", () => {
    const value = `/${"ç".repeat(200)}`;
    expect(value.length).toBeLessThanOrEqual(512);
    expect(sanitizeReturnTo(value)).toBeNull();
  });

  it.each([
    ["vazio", ""],
    ["protocolo relativo", "//evil.com"],
    ["protocolo relativo com caminho", "//evil.com/s/abc"],
    ["URL absoluta https", "https://evil.com"],
    ["URL absoluta http", "http://evil.com/s/abc"],
    ["javascript:", "javascript:alert(1)"],
    ["barra invertida", "/\\evil.com"],
    ["barra invertida dupla", "\\\\evil.com"],
    ["barra invertida depois da barra", "/\\/evil.com"],
    ["tab no meio", "/\t/evil.com"],
    ["quebra de linha", "/\n/evil.com"],
    ["espaço", "/ /evil.com"],
    ["caminho sem barra", "s/abc"],
    ["não texto", 123],
    ["null", null],
    ["muito longo", `/${"a".repeat(600)}`],
    ["a própria /entrar (laço depois do login)", "/entrar?voltar=/entrar"],
    ["/entrar/confirmar", "/entrar/confirmar?token=abc"],
    ["/entrar disfarçado", "/s/../Entrar"],
  ])("recusa %s", (_, value) => {
    expect(sanitizeReturnTo(value)).toBeNull();
  });
});

describe("loginHref", () => {
  it("leva o caminho no parâmetro de retorno", () => {
    const href = loginHref("/s/abc?x=1");
    expect(href).toBe(`/entrar?${RETURN_TO_PARAM}=%2Fs%2Fabc%3Fx%3D1`);
    const params = new URL(href, "http://localhost").searchParams;
    expect(params.get(RETURN_TO_PARAM)).toBe("/s/abc?x=1");
  });

  it("sem retorno válido, é só /entrar", () => {
    expect(loginHref()).toBe("/entrar");
    expect(loginHref("//evil.com")).toBe("/entrar");
  });
});

describe("sanitizeReturnTo: casos de borda", () => {
  it.each([
    ["/s/abc?x=1#y"],
    ["/%5Cevil"],
    ["/@evil.com"],
    ["/?next=//evil.com"],
    ["/#//evil.com"],
  ])("aceita %s sem mudar o texto, e ele continua no mesmo site", (value) => {
    expect(sanitizeReturnTo(value)).toBe(value);
    for (const origin of ["https://setupscape.example", "http://localhost:3210"]) {
      expect(new URL(value, origin).origin).toBe(origin);
    }
  });

  it.each([
    ["barra invertida dupla", "\\\\evil"],
    ["//evil.com codificado e sem barra no começo", "%2F%2Fevil.com"],
    ["a própria /entrar", "/entrar"],
    ["/entrar em maiúsculas", "/ENTRAR"],
    ["/entrar com barra no fim", "/entrar/"],
    ["/entrar com âncora", "/entrar#x"],
    ["/entrar/confirmar com busca", "/entrar/confirmar?x"],
    ["/entrar atrás de ./", "/./entrar"],
    ["/entrar atrás de %2e", "/%2e/entrar"],
    ["tab no fim", "/s/abc\t"],
    ["CR LF", "/s/abc\r\n/evil"],
    ["caractere nulo", "/s/abc\u0000"],
    ["DEL", "/s/abc\u007f"],
    ["espaço ideográfico", "/\u3000/evil.com"],
    ["BOM", "/\uFEFF/evil.com"],
    ["separador de linha unicode", "/\u2028/evil.com"],
    ["espaço não separável", "/\u00a0/evil.com"],
    ["data:", "data:text/html,oi"],
    ["undefined", undefined],
    ["objeto", { toString: (): string => "/s/abc" }],
  ])("recusa %s", (_, value) => {
    expect(sanitizeReturnTo(value)).toBeNull();
  });

  it("aceita até 512 caracteres e recusa 513", () => {
    const max = `/${"a".repeat(511)}`;
    expect(sanitizeReturnTo(max)).toBe(max);
    expect(sanitizeReturnTo(`${max}a`)).toBeNull();
  });
});

describe("loginHref: casos de borda", () => {
  it("leva busca e âncora no parâmetro, e o caminho volta inteiro", () => {
    const href = loginHref("/s/abc?x=1#y");
    expect(href.startsWith("/entrar?")).toBe(true);
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/entrar");
    expect(url.hash).toBe("");
    expect(url.searchParams.get(RETURN_TO_PARAM)).toBe("/s/abc?x=1#y");
  });

  it.each([null, "", "/entrar", "/\\evil.com", "https://evil.com", "/s/abc\n"])(
    "com retorno %j, é só /entrar",
    (value) => {
      expect(loginHref(value)).toBe("/entrar");
    },
  );
});

describe("sanitizeReturnTo: segmentos de ponto que viram //host", () => {
  // O roteador do Next, no redirect da server action de login, usa o caminho
  // já resolvido: "/.//evil.com" vira "//evil.com" e o navegador sai do site
  // (visto no Chrome: terminou em https://evil.com/).
  it.each([
    "/.//evil.com",
    "/..//evil.com",
    "/%2e%2e//evil.com",
    "/%2E//evil.com",
    "/s/../..//evil.com",
    "/././/evil.com/s/abc",
  ])("%s não pode ser aceito como está", (value) => {
    const result = sanitizeReturnTo(value);
    if (result === null) return;
    expect(result.startsWith("//")).toBe(false);
    expect(new URL(result, "https://setupscape.example").pathname.startsWith("//")).toBe(false);
  });
});
