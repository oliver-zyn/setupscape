import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataDirError } from "./data-dir";
import { getSql } from "./db";
import { getSetupImageStore, getSetupRepository } from "./repositories";
import { StorageConfigError } from "./storage";

vi.mock("./db", () => ({ getSql: vi.fn(() => ({})) }));

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");

function clearAdapters() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
}

beforeEach(() => {
  clearAdapters();
  vi.mocked(getSql).mockClear();
  vi.stubEnv("DATABASE_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  clearAdapters();
});

describe("fábrica de adaptadores", () => {
  it("devolve sempre a mesma instância de cada adaptador", () => {
    expect(getSetupRepository()).toBe(getSetupRepository());
    expect(getSetupImageStore()).toBe(getSetupImageStore());
  });

  it("sem DATABASE_URL, fica nos arquivos e não abre o banco", () => {
    getSetupRepository();
    getSetupImageStore();
    expect(getSql).not.toHaveBeenCalled();
  });

  it("com DATABASE_URL, setups e imagens vão para o Postgres", () => {
    vi.stubEnv("DATABASE_URL", "postgres://app:senha@db:5432/setupscape");
    getSetupRepository();
    getSetupImageStore();
    expect(vi.mocked(getSql).mock.calls).toEqual([
      ["postgres://app:senha@db:5432/setupscape"],
      ["postgres://app:senha@db:5432/setupscape"],
    ]);
  });

  it("em produção, sem DATABASE_URL, lança um erro claro", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getSetupRepository()).toThrow(StorageConfigError);
    expect(() => getSetupImageStore()).toThrow(/DATABASE_URL não definida/);
  });

  it("recusa DATA_DIR fora do projeto ou em public", () => {
    vi.stubEnv("DATA_DIR", "public/dados");
    expect(() => getSetupRepository()).toThrow(DataDirError);
    expect(() => getSetupImageStore()).toThrow(DataDirError);
    vi.stubEnv("DATA_DIR", "../fora-do-projeto");
    expect(() => getSetupRepository()).toThrow(DataDirError);
  });

  it("um DATA_DIR recusado não fica guardado: corrigido, volta a funcionar", () => {
    vi.stubEnv("DATA_DIR", "..");
    expect(() => getSetupRepository()).toThrow(DataDirError);
    vi.stubEnv("DATA_DIR", ".data");
    expect(getSetupRepository()).toBe(getSetupRepository());
  });
});
