import { describe, expect, it } from "vitest";
import { normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("tira espaços das pontas e passa para minúsculas", () => {
    expect(normalizeEmail("  Fulano.Silva@Example.COM ")).toBe("fulano.silva@example.com");
  });

  it.each([
    ["texto sem arroba", "fulano"],
    ["vazio", ""],
    ["com quebra de linha", "a@example.com\r\nBcc: b@example.com"],
    ["acima de 254 caracteres", `${"a".repeat(64)}@${"b".repeat(186)}.com`],
    ["não texto", 123],
  ])("recusa %s", (_, value) => {
    expect(normalizeEmail(value)).toBeNull();
  });

  it("aceita 254 caracteres", () => {
    const email = `${"a".repeat(64)}@${["b".repeat(60), "c".repeat(60), "d".repeat(60), "e".repeat(2), "com"].join(".")}`;
    expect(email).toHaveLength(254);
    expect(normalizeEmail(email)).toBe(email);
  });
});

/** Endereço de 252 + `extra` caracteres, com rótulos de domínio de até 63. */
function addressOfLength(total: number): string {
  const local = "a".repeat(64);
  const fixed = local.length + 1 + 60 * 3 + 3 + "com".length;
  const label = "e".repeat(total - fixed - 1);
  return `${local}@${["b".repeat(60), "c".repeat(60), "d".repeat(60), label, "com"].join(".")}`;
}

describe("normalizeEmail: casos de borda", () => {
  it("255 caracteres com rótulos válidos é recusado; 254 com espaços nas pontas é aceito", () => {
    expect(addressOfLength(255)).toHaveLength(255);
    expect(normalizeEmail(addressOfLength(255))).toBeNull();
    expect(addressOfLength(254)).toHaveLength(254);
    expect(normalizeEmail(`  ${addressOfLength(254)}\t`)).toBe(addressOfLength(254));
  });

  it("254 caracteres em maiúsculas é aceito e vira minúsculas", () => {
    expect(normalizeEmail(addressOfLength(254).toUpperCase())).toBe(addressOfLength(254));
  });

  it.each([
    ["tab e quebra de linha nas pontas", "\tDono@Example.com\n", "dono@example.com"],
    ["espaço não separável nas pontas", "\u00a0dono@example.com\u00a0", "dono@example.com"],
    ["subendereço com +", "Dono+Setup@Example.com", "dono+setup@example.com"],
    ["subdomínio", "a@mail.exemplo.com.br", "a@mail.exemplo.com.br"],
    ["apóstrofo", "O'Brien@example.com", "o'brien@example.com"],
    ["domínio IDN em punycode", "a@xn--exemplo-9ua.com", "a@xn--exemplo-9ua.com"],
  ])("aceita %s", (_, value, expected) => {
    expect(normalizeEmail(value)).toBe(expected);
  });

  it.each([
    ["sem domínio de topo", "a@b"],
    ["arroba dupla", "a@@example.com"],
    ["sem parte local", "@example.com"],
    ["sem domínio", "a@"],
    ["ponto no começo", ".a@example.com"],
    ["ponto no fim da parte local", "a.@example.com"],
    ["pontos seguidos na parte local", "a..b@example.com"],
    ["pontos seguidos no domínio", "a@example..com"],
    ["ponto no fim do domínio", "a@example.com."],
    ["domínio começando com hífen", "a@-example.com"],
    ["domínio de topo de 1 letra", "a@example.c"],
    ["IP literal", "a@[127.0.0.1]"],
    ["parte local entre aspas", '"a b"@example.com'],
    ["espaço no meio", "a b@example.com"],
    ["dois endereços com vírgula", "a@example.com,b@example.com"],
    ["dois endereços com ponto e vírgula", "a@example.com;b@example.com"],
    ["entre sinais de menor e maior", "<a@example.com>"],
    ["caractere nulo", "a@example.com\u0000"],
    ["quebra de linha no meio", "a@exam\nple.com"],
    ["null", null],
    ["undefined", undefined],
    ["objeto", { email: "a@example.com" }],
  ])("recusa %s", (_, value) => {
    expect(normalizeEmail(value)).toBeNull();
  });

  it.each([
    ["acento na parte local", "usuário@exemplo.com"],
    ["cedilha no domínio", "joao@exemplo.ção"],
    ["letra de largura total", "ａ@example.com"],
    ["espaço de largura zero", "a@\u200bexample.com"],
    ["espaço não separável no meio", "a\u00a0@example.com"],
    ["I com ponto do turco", "İ@example.com"],
  ])("recusa unicode fora do ASCII: %s", (_, value) => {
    expect(normalizeEmail(value)).toBeNull();
  });

  it("o resultado é sempre ASCII minúsculo e normalizar de novo não muda nada", () => {
    const inputs = [
      "  Fulano@Example.COM ",
      "\u212Aelvin@Example.com", // sinal de Kelvin: vira "k" ao passar para minúsculas
      "Dono+Setup@Example.com",
      "usuário@exemplo.com",
      addressOfLength(254).toUpperCase(),
    ];
    for (const input of inputs) {
      const email = normalizeEmail(input);
      if (email === null) continue;
      expect(email).toMatch(/^[\x21-\x7e]+$/);
      expect(email).toBe(email.toLowerCase());
      expect(normalizeEmail(email)).toBe(email);
    }
  });
});
