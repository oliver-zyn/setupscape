import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { MAIL_OUTBOX_FILE, createDevMailSender } from "./dev-mail-sender";
import { MailValidationError, type MailMessage } from "./mail";

const NOW = new Date("2026-12-04T12:00:00.000Z");
const MESSAGE: MailMessage = {
  para: "dono@example.com",
  assunto: "Seu link de acesso",
  texto: "Clique no link para entrar.",
  link: "http://localhost:3000/entrar?token=abc",
};

/** Endereço válido de 252 + `extra` caracteres. */
function longAddress(extra: number): string {
  const domain = ["b".repeat(60), "c".repeat(60), "d".repeat(60), "e".repeat(extra), "com"];
  return `${"a".repeat(64)}@${domain.join(".")}`;
}

let dir: string;
let info: Mock<(message: string) => void>;

function sender() {
  return createDevMailSender({ dir, now: () => NOW, logger: { info } });
}

async function outbox(): Promise<unknown[]> {
  const text = await readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8");
  return text
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-email-"));
  info = vi.fn<(message: string) => void>();
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createDevMailSender", () => {
  it("acrescenta a mensagem à caixa de saída e imprime o link", async () => {
    await sender().send(MESSAGE);
    expect(await outbox()).toEqual([{ enviado_em: NOW.toISOString(), ...MESSAGE }]);
    expect(info).toHaveBeenCalledWith(expect.stringContaining(MESSAGE.link ?? ""));
    expect(info).toHaveBeenCalledWith(expect.stringContaining(MESSAGE.para));
  });

  it("mantém as mensagens anteriores, uma por linha, mesmo em envios simultâneos", async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => sender().send({ ...MESSAGE, assunto: `Mensagem ${i}` })),
    );
    const lines = await outbox();
    expect(lines).toHaveLength(20);
    expect(new Set(lines.map((line) => (line as { assunto: string }).assunto)).size).toBe(20);
  });

  it("funciona sem link", async () => {
    await sender().send({ para: MESSAGE.para, assunto: "Aviso", texto: "Só texto." });
    expect(await outbox()).toEqual([
      { enviado_em: NOW.toISOString(), para: MESSAGE.para, assunto: "Aviso", texto: "Só texto." },
    ]);
  });

  it.each([
    ["e-mail inválido", { para: "não é e-mail" }],
    ["assunto com quebra de linha", { assunto: "Oi\r\nBcc: outro@example.com" }],
    ["link que não é http", { link: "javascript:alert(1)" }],
    ["texto vazio", { texto: "" }],
    ["destinatário com cabeçalho injetado", { para: "dono@example.com\r\nBcc: outro@example.com" }],
    ["destinatário acima de 254 caracteres", { para: longAddress(3) }],
    ["assunto só com espaços", { assunto: "   " }],
    ["assunto acima de 200 caracteres", { assunto: "a".repeat(201) }],
    ["assunto com quebra de linha só no LF", { assunto: "Oi\nBcc: outro@example.com" }],
    ["texto acima de 10.000 caracteres", { texto: "a".repeat(10_001) }],
    ["link file:", { link: "file:///C:/Windows/win.ini" }],
    ["link data:", { link: "data:text/html,<script>alert(1)</script>" }],
    ["link relativo", { link: "/entrar?token=abc" }],
    ["link acima de 2.000 caracteres", { link: `https://example.com/?t=${"a".repeat(2_000)}` }],
  ])("recusa %s sem gravar nada", async (_, change) => {
    await expect(sender().send({ ...MESSAGE, ...change })).rejects.toThrow(MailValidationError);
    await expect(readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8")).rejects.toThrow();
    expect(info).not.toHaveBeenCalled();
  });

  it("recusa campo a mais, inclusive um que sobrescreveria a data de envio", async () => {
    const extra = { ...MESSAGE, enviado_em: "2000-01-01T00:00:00.000Z" } as MailMessage;
    await expect(sender().send(extra)).rejects.toThrow(MailValidationError);
    const bcc = { ...MESSAGE, bcc: "outro@example.com" } as MailMessage;
    await expect(sender().send(bcc)).rejects.toThrow(MailValidationError);
    await expect(readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8")).rejects.toThrow();
  });

  it("aceita link https, destinatário e assunto no limite e texto com várias linhas", async () => {
    expect(longAddress(2)).toHaveLength(254);
    const message = {
      para: longAddress(2),
      assunto: "a".repeat(200),
      texto: "Linha 1\nLinha 2",
      link: "https://setupscape.example/entrar?token=abc",
    };
    await sender().send(message);
    expect(await outbox()).toEqual([{ enviado_em: NOW.toISOString(), ...message }]);
  });

  it("grava o assunto sem os espaços das pontas", async () => {
    await sender().send({ ...MESSAGE, assunto: "  Seu link  " });
    expect(await outbox()).toMatchObject([{ assunto: "Seu link" }]);
  });

  it("cria a pasta se não existe e não apaga uma caixa que já tinha mensagens", async () => {
    const nested = path.join(dir, "sub", "pasta");
    const first = createDevMailSender({ dir: nested, now: () => NOW, logger: { info } });
    await first.send({ ...MESSAGE, assunto: "Primeira" });
    const second = createDevMailSender({ dir: nested, now: () => NOW, logger: { info } });
    await second.send({ ...MESSAGE, assunto: "Segunda" });
    const text = await readFile(path.join(nested, MAIL_OUTBOX_FILE), "utf8");
    const subjects = text
      .trim()
      .split("\n")
      .map((line) => (JSON.parse(line) as { assunto: string }).assunto);
    expect(subjects).toEqual(["Primeira", "Segunda"]);
  });

  it("cada mensagem ocupa uma linha só, mesmo com quebras no texto", async () => {
    await sender().send({ ...MESSAGE, texto: "um\ndois\r\ntrês" });
    const text = await readFile(path.join(dir, MAIL_OUTBOX_FILE), "utf8");
    expect(text.split("\n")).toHaveLength(2);
    expect(await outbox()).toMatchObject([{ texto: "um\ndois\r\ntrês" }]);
  });
});
