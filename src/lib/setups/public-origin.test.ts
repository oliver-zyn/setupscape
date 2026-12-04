import { describe, expect, it } from "vitest";
import { AppUrlError, DEV_APP_URL } from "@/lib/auth/app-url";
import { resolvePublicOrigin } from "./public-origin";

function headers(values: Record<string, string>) {
  const map = new Map(Object.entries(values));
  return { get: (name: string) => map.get(name) ?? null };
}

const LOCAL = headers({ host: "localhost:3210" });

describe("resolvePublicOrigin", () => {
  it("com APP_URL, usa só a origem dela, em produção e no desenvolvimento", () => {
    for (const NODE_ENV of ["production", "development"]) {
      expect(
        resolvePublicOrigin({ NODE_ENV, APP_URL: " https://setupscape.example/qualquer?x=1 " }, LOCAL),
      ).toBe("https://setupscape.example");
    }
  });

  it("em produção sem APP_URL, falha em vez de cair em localhost ou na requisição", () => {
    for (const APP_URL of [undefined, "", "   "]) {
      expect(() => resolvePublicOrigin({ NODE_ENV: "production", APP_URL }, LOCAL)).toThrow(
        AppUrlError,
      );
    }
  });

  it("APP_URL inválida falha também no desenvolvimento", () => {
    for (const APP_URL of ["setupscape.example", "ftp://setupscape.example"]) {
      expect(() => resolvePublicOrigin({ NODE_ENV: "development", APP_URL }, LOCAL)).toThrow(
        AppUrlError,
      );
    }
  });

  it("no desenvolvimento sem APP_URL, usa a origem da requisição, com a porta certa", () => {
    expect(resolvePublicOrigin({ NODE_ENV: "development" }, LOCAL)).toBe("http://localhost:3210");
    expect(resolvePublicOrigin({ NODE_ENV: "test" }, headers({ host: "LocalHost:80" }))).toBe(
      "http://localhost",
    );
    expect(
      resolvePublicOrigin(
        { NODE_ENV: "development" },
        headers({
          host: "127.0.0.1:3210",
          "x-forwarded-host": "dev.example:8443, proxy.local",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe("https://dev.example:8443");
  });

  it("no desenvolvimento, sem requisição ou com cabeçalho estranho, cai em DEV_APP_URL", () => {
    const env = { NODE_ENV: "development" };
    expect(resolvePublicOrigin(env, null)).toBe(DEV_APP_URL);
    expect(resolvePublicOrigin(env, headers({}))).toBe(DEV_APP_URL);
    for (const bad of [
      headers({ host: "evil.example/caminho" }),
      headers({ host: "a b" }),
      headers({ host: "localhost:3210", "x-forwarded-proto": "javascript" }),
      headers({ host: "user@evil.example" }),
      headers({ host: "evil.example?x=1" }),
      headers({ host: "evil.example#x" }),
    ]) {
      expect(resolvePublicOrigin(env, bad)).toBe(DEV_APP_URL);
    }
  });
});

describe("resolvePublicOrigin: falha fechado fora do desenvolvimento", () => {
  it("sem APP_URL, só development e test usam a requisição; staging ou NODE_ENV ausente falham", () => {
    expect(resolvePublicOrigin({ NODE_ENV: "test" }, LOCAL)).toBe("http://localhost:3210");
    for (const NODE_ENV of ["staging", "preview", "", undefined]) {
      expect(() => resolvePublicOrigin({ NODE_ENV }, LOCAL), String(NODE_ENV)).toThrow(AppUrlError);
    }
  });

  it("com APP_URL, staging usa a APP_URL normalmente", () => {
    expect(
      resolvePublicOrigin({ NODE_ENV: "staging", APP_URL: "https://staging.setupscape.example/" }, LOCAL),
    ).toBe("https://staging.setupscape.example");
  });
});

describe("resolvePublicOrigin: bordas", () => {
  it("APP_URL com caminho e barra no fim: só a origem, sem barra", () => {
    for (const APP_URL of [
      "https://setupscape.example/",
      "https://setupscape.example/app/",
      "https://setupscape.example/app/s/",
      "https://SetupScape.Example:443/",
    ]) {
      expect(resolvePublicOrigin({ NODE_ENV: "production", APP_URL }, LOCAL), APP_URL).toBe(
        "https://setupscape.example",
      );
    }
    expect(
      resolvePublicOrigin({ NODE_ENV: "production", APP_URL: "http://setupscape.example:8080/x/" }, LOCAL),
    ).toBe("http://setupscape.example:8080");
  });

  it("x-forwarded-host malicioso no desenvolvimento: não cai no host, vai para DEV_APP_URL", () => {
    const env = { NODE_ENV: "development" };
    for (const forwarded of [
      "evil.example/phish",
      "evil.example\@localhost",
      "localhost:3210@evil.example",
      "evil.example:99999",
      "evil.example:abc",
      "<script>",
      "evil.example?x=1",
    ]) {
      const result = resolvePublicOrigin(env, headers({ host: "localhost:3210", "x-forwarded-host": forwarded }));
      expect(result, forwarded).toBe(DEV_APP_URL);
    }
  });

  it("com APP_URL, nenhum cabeçalho do pedido muda a origem", () => {
    const forged = headers({
      host: "evil.example",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "https",
    });
    expect(
      resolvePublicOrigin({ NODE_ENV: "development", APP_URL: "http://localhost:3000" }, forged),
    ).toBe("http://localhost:3000");
  });

  it("em produção sem APP_URL, falha mesmo com cabeçalhos de pedido válidos", () => {
    const valid = headers({ host: "setupscape.example", "x-forwarded-proto": "https" });
    expect(() => resolvePublicOrigin({ NODE_ENV: "production" }, valid)).toThrow(AppUrlError);
    expect(() => resolvePublicOrigin({ NODE_ENV: "production" }, null)).toThrow(AppUrlError);
  });
});
