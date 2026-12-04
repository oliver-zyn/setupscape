import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { USERS_FILE, createFileUserRepository } from "./file-user-repository";
import { AuthValidationError } from "./repository";

const NOW = new Date("2026-12-04T12:00:00.000Z");
let dir: string;
let warn: Mock<(message: string) => void>;

function repository() {
  return createFileUserRepository({ dir, now: () => NOW, logger: { warn } });
}

async function stored(): Promise<{ users: unknown[] }> {
  return JSON.parse(await readFile(path.join(dir, USERS_FILE), "utf8"));
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-users-"));
  warn = vi.fn<(message: string) => void>();
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createFileUserRepository", () => {
  it("cria a conta com o e-mail normalizado e a acha de novo, por e-mail ou id", async () => {
    const created = await repository().findOrCreateByEmail("  Fulano@Example.COM ");
    expect(created).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      email: "fulano@example.com",
      criado_em: NOW.toISOString(),
    });
    expect(await repository().findOrCreateByEmail("fulano@example.com")).toEqual(created);
    expect(await repository().getById(created.id)).toEqual(created);
    expect(await stored()).toEqual({ users: [created] });
  });

  it("pedidos simultâneos do mesmo e-mail (inclusive em outra instância) não duplicam a conta", async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        (i % 2 ? repository() : createFileUserRepository({ dir, logger: { warn } })).findOrCreateByEmail(
          i % 3 ? "Dono@Example.com" : "dono@example.com",
        ),
      ),
    );
    expect(new Set(results.map((user) => user.id)).size).toBe(1);
    expect((await stored()).users).toHaveLength(1);
  });

  it("e-mails diferentes viram contas diferentes", async () => {
    const a = await repository().findOrCreateByEmail("a@example.com");
    const b = await repository().findOrCreateByEmail("b@example.com");
    expect(a.id).not.toBe(b.id);
  });

  it("recusa e-mail inválido sem gravar", async () => {
    await expect(repository().findOrCreateByEmail("não é e-mail")).rejects.toThrow(
      AuthValidationError,
    );
    await expect(readFile(path.join(dir, USERS_FILE), "utf8")).rejects.toThrow();
  });

  it("getById devolve null para id desconhecido ou fora do formato", async () => {
    await repository().findOrCreateByEmail("a@example.com");
    expect(await repository().getById("00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await repository().getById("../etc/passwd")).toBeNull();
  });

  it("registro inválido ou repetido fica de fora, continua no arquivo e gera aviso", async () => {
    const valid = { id: "6f1c1f4e-8f5b-4f7a-9d55-2f1d1b7a0c11", email: "a@example.com", criado_em: NOW.toISOString() };
    const upper = { ...valid, id: "7f1c1f4e-8f5b-4f7a-9d55-2f1d1b7a0c11", email: "B@Example.com" };
    const duplicate = { ...valid, id: "8f1c1f4e-8f5b-4f7a-9d55-2f1d1b7a0c11" };
    await writeFile(
      path.join(dir, USERS_FILE),
      `﻿${JSON.stringify({ users: [valid, upper, duplicate] })}`,
    );
    expect(await repository().getById(valid.id)).toEqual(valid);
    expect(await repository().getById(upper.id)).toBeNull();
    expect(await repository().getById(duplicate.id)).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("2 registro(s)"));
    await repository().findOrCreateByEmail("c@example.com");
    expect((await stored()).users).toEqual(expect.arrayContaining([valid, upper, duplicate]));
  });

  it("JSON ilegível é guardado à parte e a lista recomeça vazia", async () => {
    await writeFile(path.join(dir, USERS_FILE), "{ quebrado");
    const user = await repository().findOrCreateByEmail("a@example.com");
    expect(await stored()).toEqual({ users: [user] });
    const files = await readdir(dir);
    expect(files.some((file) => file.startsWith("users.corrompido-"))).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("estava ilegível"));
  });
});

describe("createFileUserRepository: casos de borda", () => {
  it("sem arquivo, getById devolve null e não cria o arquivo", async () => {
    expect(await repository().getById("6f1c1f4e-8f5b-4f7a-9d55-2f1d1b7a0c11")).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it("e-mails diferentes pedidos ao mesmo tempo viram contas diferentes, sem perder nenhuma", async () => {
    const emails = Array.from({ length: 15 }, (_, i) => `pessoa${i}@example.com`);
    const users = await Promise.all(
      emails.map((email, i) =>
        (i % 2 ? repository() : createFileUserRepository({ dir, logger: { warn } })).findOrCreateByEmail(email),
      ),
    );
    expect(new Set(users.map((user) => user.id)).size).toBe(15);
    expect((await stored()).users).toHaveLength(15);
  });

  it("persiste entre instâncias: a conta criada numa é achada por id em outra", async () => {
    const created = await createFileUserRepository({ dir, logger: { warn } }).findOrCreateByEmail(
      "a@example.com",
    );
    const later = createFileUserRepository({ dir, logger: { warn } });
    expect(await later.getById(created.id)).toEqual(created);
    expect(await later.findOrCreateByEmail(" A@EXAMPLE.COM ")).toEqual(created);
  });

  it.each([
    ["acento", "usuário@exemplo.com"],
    ["255 caracteres", `${"a".repeat(64)}@${["b".repeat(60), "c".repeat(60), "d".repeat(60), "eee", "com"].join(".")}`],
    ["vazio", "   "],
  ])("recusa e-mail inválido (%s) sem criar o arquivo", async (_, email) => {
    await expect(repository().findOrCreateByEmail(email)).rejects.toThrow(AuthValidationError);
    expect(await readdir(dir)).toEqual([]);
  });

  it.each([
    ["lista solta", "[]"],
    ["users que não é lista", '{"users": {}}'],
  ])("JSON no formato errado (%s) vai para quarentena", async (_, content) => {
    await writeFile(path.join(dir, USERS_FILE), content);
    const user = await repository().findOrCreateByEmail("a@example.com");
    expect(await stored()).toEqual({ users: [user] });
    expect((await readdir(dir)).some((file) => file.startsWith("users.corrompido-"))).toBe(true);
  });
});
