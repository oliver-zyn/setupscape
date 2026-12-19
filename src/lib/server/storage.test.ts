import { describe, expect, it } from "vitest";
import { StorageConfigError, storageConfig } from "./storage";

const URL = "postgres://app:segredo@db:5432/setupscape";

describe("storageConfig", () => {
  it("com DATABASE_URL: Postgres, em qualquer ambiente", () => {
    expect(storageConfig({ DATABASE_URL: URL })).toEqual({ kind: "postgres", url: URL });
    expect(storageConfig({ DATABASE_URL: ` ${URL} `, NODE_ENV: "production" })).toEqual({ kind: "postgres", url: URL });
    expect(storageConfig({ DATABASE_URL: "postgresql://db/setupscape" }).kind).toBe("postgres");
    expect(storageConfig({ DATABASE_URL: "postgres://app:segredo@/setupscape?host=/var/run/postgresql" }).kind).toBe(
      "postgres",
    );
  });

  it("sem DATABASE_URL, no desenvolvimento e nos testes: arquivo", () => {
    expect(storageConfig({})).toEqual({ kind: "file" });
    expect(storageConfig({ DATABASE_URL: "  ", NODE_ENV: "development" })).toEqual({ kind: "file" });
    expect(storageConfig({ NODE_ENV: "test" })).toEqual({ kind: "file" });
  });

  it("em produção sem DATABASE_URL: erro claro", () => {
    expect(() => storageConfig({ NODE_ENV: "production" })).toThrow(StorageConfigError);
    expect(() => storageConfig({ NODE_ENV: "production" })).toThrow(/DATABASE_URL não definida/);
  });

  it("em produção, arquivo só com FILE_STORE_IN_PRODUCTION=1", () => {
    expect(storageConfig({ NODE_ENV: "production", FILE_STORE_IN_PRODUCTION: "1" })).toEqual({ kind: "file" });
    for (const value of ["true", "sim", "0", ""]) {
      expect(() => storageConfig({ NODE_ENV: "production", FILE_STORE_IN_PRODUCTION: value }), value).toThrow(
        StorageConfigError,
      );
    }
  });

  it.each([
    "mysql://app:segredo@db/setupscape",
    "postgres://",
    "postgres://app:segredo@/setupscape",
    "postgres://app:segredo@/setupscape?host=",
    "db:5432/setupscape",
    "https://app:segredo@db/setupscape",
  ])("DATABASE_URL inválida (%s): erro que não repete o valor", (value) => {
    expect(() => storageConfig({ DATABASE_URL: value })).toThrow(StorageConfigError);
    try {
      storageConfig({ DATABASE_URL: value });
    } catch (error) {
      expect(String(error)).not.toContain("segredo");
    }
  });
});
