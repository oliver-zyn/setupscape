import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataDirError } from "./data-dir";
import {
  MailConfigError,
  getCatalogRepository,
  getLoginTokenRepository,
  getMailSender,
  getSessionRepository,
  getSetupRepository,
  getUserRepository,
} from "./repositories";

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");

function clearAdapters() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
}

beforeEach(clearAdapters);

afterEach(() => {
  vi.unstubAllEnvs();
  clearAdapters();
});

describe("fábrica de adaptadores", () => {
  it("devolve sempre a mesma instância de cada adaptador", () => {
    expect(getCatalogRepository()).toBe(getCatalogRepository());
    expect(getSetupRepository()).toBe(getSetupRepository());
    expect(getMailSender()).toBe(getMailSender());
    expect(getUserRepository()).toBe(getUserRepository());
    expect(getLoginTokenRepository()).toBe(getLoginTokenRepository());
    expect(getSessionRepository()).toBe(getSessionRepository());
  });

  it("o catálogo responde a partir de data/catalog", async () => {
    const lamp = await getCatalogRepository().getById("luminaria-articulada-preta");
    expect(lamp?.categoria).toBe("lamp");
  });

  it("em produção, sem serviço de e-mail, getMailSender lança um erro claro", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEV_MAIL_IN_PRODUCTION", "");
    expect(() => getMailSender()).toThrow(MailConfigError);
    expect(() => getMailSender()).toThrow(/envio de e-mail não configurado/);
    vi.stubEnv("DEV_MAIL_IN_PRODUCTION", "true");
    expect(() => getMailSender()).toThrow(MailConfigError);
  });

  it("em produção, DEV_MAIL_IN_PRODUCTION=1 libera o e-mail de desenvolvimento", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEV_MAIL_IN_PRODUCTION", "1");
    expect(getMailSender()).toBe(getMailSender());
  });

  it("recusa DATA_DIR fora do projeto ou em public", () => {
    vi.stubEnv("DATA_DIR", "public/dados");
    expect(() => getSetupRepository()).toThrow(DataDirError);
    expect(() => getMailSender()).toThrow(DataDirError);
    expect(() => getUserRepository()).toThrow(DataDirError);
    expect(() => getLoginTokenRepository()).toThrow(DataDirError);
    expect(() => getSessionRepository()).toThrow(DataDirError);
    vi.stubEnv("DATA_DIR", "../fora-do-projeto");
    expect(() => getSetupRepository()).toThrow(DataDirError);
    expect(() => getMailSender()).toThrow(DataDirError);
  });

  it("um DATA_DIR recusado não fica guardado: corrigido, volta a funcionar", () => {
    vi.stubEnv("DATA_DIR", "..");
    expect(() => getSetupRepository()).toThrow(DataDirError);
    vi.stubEnv("DATA_DIR", ".data");
    expect(getSetupRepository()).toBe(getSetupRepository());
    expect(getMailSender()).toBe(getMailSender());
  });
});
