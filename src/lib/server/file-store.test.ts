import { mkdir, mkdtemp, readFile, readdir, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RENAME_ATTEMPTS,
  appendLine,
  enqueueForFile,
  readTextIfExists,
  writeFileAtomic,
} from "./file-store";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, rename: vi.fn(actual.rename) };
});

vi.mock("node:timers/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:timers/promises")>();
  return { ...actual, setTimeout: vi.fn(actual.setTimeout) };
});

const { rename: realRename } =
  await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
const { setTimeout: realSleep } =
  await vi.importActual<typeof import("node:timers/promises")>("node:timers/promises");
const renameMock = vi.mocked(rename);
const sleepMock = vi.mocked(sleep);

function fsError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`falha simulada ${code}`), { code });
}

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-arquivos-"));
});

afterEach(async () => {
  renameMock.mockReset();
  renameMock.mockImplementation(realRename);
  sleepMock.mockReset();
  sleepMock.mockImplementation(realSleep);
  await rm(dir, { recursive: true, force: true });
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe("enqueueForFile", () => {
  it("roda as tarefas do mesmo arquivo uma de cada vez, na ordem", async () => {
    const file = path.join(dir, "a.json");
    const events: string[] = [];
    const task = (name: string) => async () => {
      events.push(`início ${name}`);
      await tick();
      events.push(`fim ${name}`);
      return name;
    };
    const results = await Promise.all([
      enqueueForFile(file, task("1")),
      enqueueForFile(path.join(dir, ".", "a.json"), task("2")),
    ]);
    expect(results).toEqual(["1", "2"]);
    expect(events).toEqual(["início 1", "fim 1", "início 2", "fim 2"]);
  });

  it("uma tarefa que falha não trava as seguintes", async () => {
    const file = path.join(dir, "b.json");
    const failing = enqueueForFile(file, async () => {
      throw new Error("falhou");
    });
    const next = enqueueForFile(file, async () => "seguiu");
    await expect(failing).rejects.toThrow("falhou");
    await expect(next).resolves.toBe("seguiu");
  });

  it("arquivos diferentes não esperam um pelo outro", async () => {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const waiting = enqueueForFile(path.join(dir, "a.json"), async () => {
      await gate;
      return "a";
    });
    const opener = enqueueForFile(path.join(dir, "b.json"), async () => {
      open();
      return "b";
    });
    await expect(Promise.all([waiting, opener])).resolves.toEqual(["a", "b"]);
  });
});

describe("writeFileAtomic e readTextIfExists", () => {
  it("cria a pasta, grava e não deixa temporário", async () => {
    const file = path.join(dir, "sub", "dados.json");
    expect(await readTextIfExists(file)).toBeNull();
    await writeFileAtomic(file, "um");
    await writeFileAtomic(file, "dois");
    expect(await readTextIfExists(file)).toBe("dois");
    expect(await readdir(path.dirname(file))).toEqual(["dados.json"]);
  });

  it("grava UTF-8 sem perder acentos", async () => {
    const file = path.join(dir, "acentos.json");
    await writeFileAtomic(file, "Luminária ergonômica ç ã 東芝");
    expect(await readTextIfExists(file)).toBe("Luminária ergonômica ç ã 東芝");
  });

  it("se a troca falha, o arquivo antigo fica intacto e o temporário some", async () => {
    const file = path.join(dir, "dados.json");
    await writeFileAtomic(file, "antigo");
    renameMock.mockRejectedValueOnce(fsError("ENOSPC"));

    await expect(writeFileAtomic(file, "novo")).rejects.toMatchObject({ code: "ENOSPC" });
    expect(sleepMock).not.toHaveBeenCalled();
    expect(await readFile(file, "utf8")).toBe("antigo");
    expect(await readdir(dir)).toEqual(["dados.json"]);
  });

  it("tenta de novo quando o Windows segura o arquivo por instantes", async () => {
    const file = path.join(dir, "dados.json");
    renameMock.mockRejectedValueOnce(fsError("EPERM")).mockRejectedValueOnce(fsError("EBUSY"));

    await writeFileAtomic(file, "gravado");
    expect(renameMock).toHaveBeenCalledTimes(3);
    expect(sleepMock).toHaveBeenCalledTimes(2);
    expect(await readFile(file, "utf8")).toBe("gravado");
    expect(await readdir(dir)).toEqual(["dados.json"]);
  });

  it("desiste depois de 10 tentativas, cerca de 2 s de espera, sem deixar temporário", async () => {
    const file = path.join(dir, "dados.json");
    await writeFileAtomic(file, "antigo");
    renameMock.mockClear();
    renameMock.mockRejectedValue(fsError("EACCES"));
    sleepMock.mockResolvedValue(undefined);

    await expect(writeFileAtomic(file, "novo")).rejects.toMatchObject({ code: "EACCES" });
    expect(RENAME_ATTEMPTS).toBe(10);
    expect(renameMock).toHaveBeenCalledTimes(10);
    const waits = sleepMock.mock.calls.map(([ms]) => Number(ms));
    expect(waits).toHaveLength(9);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
    const total = waits.reduce((sum, ms) => sum + ms, 0);
    expect(total).toBeGreaterThanOrEqual(1500);
    expect(total).toBeLessThanOrEqual(2500);
    expect(await readFile(file, "utf8")).toBe("antigo");
    expect(await readdir(dir)).toEqual(["dados.json"]);
  });

  it("erro que não é de arquivo ausente chega a quem leu", async () => {
    const folder = path.join(dir, "uma-pasta");
    await mkdir(folder);
    await expect(readTextIfExists(folder)).rejects.toThrow();
  });
});

describe("appendLine", () => {
  it("acrescenta linhas sem apagar as anteriores", async () => {
    const file = path.join(dir, "caixa", "saida.jsonl");
    await appendLine(file, "primeira");
    await appendLine(file, "segunda");
    expect(await readFile(file, "utf8")).toBe("primeira\nsegunda\n");
  });
});
