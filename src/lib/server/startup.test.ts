import { describe, expect, it, vi } from "vitest";
import { DataDirError } from "./data-dir";
import { ProxyConfigError, prepareServer, prepareStorage } from "./startup";
import { StorageConfigError } from "./storage";

const ROOT = process.cwd();

function logger() {
  return { info: vi.fn(), warn: vi.fn() };
}

describe("prepareServer sem banco", () => {
  it("no desenvolvimento, sem DATABASE_URL: sobe com os arquivos, sem aviso", async () => {
    const log = logger();
    await prepareServer({ NODE_ENV: "development" }, ROOT, log);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("em produção sem DATABASE_URL: não sobe", async () => {
    await expect(prepareServer({ NODE_ENV: "production", TRUST_PROXY: "1" }, ROOT, logger())).rejects.toThrow(
      StorageConfigError,
    );
  });

  it("DATABASE_URL inválida: não sobe", async () => {
    await expect(prepareServer({ DATABASE_URL: "mysql://db/setupscape" }, ROOT, logger())).rejects.toThrow(
      StorageConfigError,
    );
  });

  it("DATA_DIR fora do projeto: não sobe", async () => {
    await expect(prepareServer({ DATA_DIR: "../fora" }, ROOT, logger())).rejects.toThrow(DataDirError);
  });

  it("em produção com FILE_STORE_IN_PRODUCTION=1: sobe, avisando que é só para testar o build", async () => {
    const log = logger();
    await prepareServer({ NODE_ENV: "production", FILE_STORE_IN_PRODUCTION: "1", TRUST_PROXY: "1" }, ROOT, log);
    expect(log.warn).toHaveBeenCalledOnce();
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining("FILE_STORE_IN_PRODUCTION=1"));
  });

});

describe("prepareServer e o TRUST_PROXY", () => {
  const production = { NODE_ENV: "production", FILE_STORE_IN_PRODUCTION: "1" };

  it.each([undefined, "", "sim", "-1"])("em produção com TRUST_PROXY %j: não sobe, e diz o que usar", async (value) => {
    const start = prepareServer({ ...production, TRUST_PROXY: value }, ROOT, logger());
    await expect(start).rejects.toThrow(ProxyConfigError);
    await expect(start).rejects.toThrow(/1 atrás de um proxy reverso.*0 sem proxy/);
  });

  it("em produção com TRUST_PROXY=0: sobe, avisando que vale só o limite do site", async () => {
    const log = logger();
    await prepareServer({ ...production, TRUST_PROXY: "0" }, ROOT, log);
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining("TRUST_PROXY=0"));
  });

  it("fora de produção, sem TRUST_PROXY: sobe", async () => {
    await expect(prepareServer({ NODE_ENV: "development" }, ROOT, logger())).resolves.toBeUndefined();
  });

  it("prepareStorage (o db:migrate) não pede TRUST_PROXY", async () => {
    await expect(prepareStorage(production, ROOT, logger())).resolves.toBeUndefined();
  });
});
