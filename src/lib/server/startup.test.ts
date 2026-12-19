import { describe, expect, it, vi } from "vitest";
import { DataDirError } from "./data-dir";
import { prepareServer } from "./startup";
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

  it("em produção sem TRUST_PROXY: avisa que o limite de links vale para todos juntos", async () => {
    const log = logger();
    await prepareServer({ NODE_ENV: "production", FILE_STORE_IN_PRODUCTION: "1" }, ROOT, log);
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining("TRUST_PROXY não definida"));
  });
});
