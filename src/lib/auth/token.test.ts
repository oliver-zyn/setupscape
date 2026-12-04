import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TOKEN_HASH_PATTERN, TOKEN_PATTERN, generateToken, hashToken, isTokenFormat } from "./token";

describe("tokens", () => {
  it("gera 32 bytes aleatórios em base64url, sem repetir", () => {
    const tokens = Array.from({ length: 200 }, generateToken);
    for (const token of tokens) {
      expect(token).toMatch(TOKEN_PATTERN);
      expect(Buffer.from(token, "base64url")).toHaveLength(32);
    }
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it("o hash é o SHA-256 em hexadecimal e não contém o token", () => {
    const token = generateToken();
    const hash = hashToken(token);
    expect(hash).toMatch(TOKEN_HASH_PATTERN);
    expect(hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hash).not.toContain(token);
    expect(hashToken(token)).toBe(hash);
  });

  it.each([
    ["vazio", ""],
    ["curto", "a".repeat(42)],
    ["longo", "a".repeat(44)],
    ["com caractere fora do base64url", `${"a".repeat(42)}+`],
    ["com preenchimento", `${"a".repeat(42)}=`],
    ["número", 42],
    ["undefined", undefined],
  ])("isTokenFormat recusa %s", (_, value) => {
    expect(isTokenFormat(value)).toBe(false);
  });
});

describe("tokens: alfabeto e adulteração", () => {
  it("só usa o alfabeto base64url (nunca +, / ou =) e sempre 43 caracteres", () => {
    const chars = new Set(Array.from({ length: 2_000 }, generateToken).join(""));
    for (const char of chars) expect(char).toMatch(/^[A-Za-z0-9_-]$/);
    expect(chars.has("+") || chars.has("/") || chars.has("=")).toBe(false);
    expect(generateToken()).toHaveLength(43);
  });

  it("isTokenFormat aceita os tokens gerados e 43 caracteres com - e _", () => {
    expect(isTokenFormat(generateToken())).toBe(true);
    expect(isTokenFormat(`${"-".repeat(21)}${"_".repeat(22)}`)).toBe(true);
  });

  it("trocar qualquer caractere do token muda o hash", () => {
    const token = generateToken();
    const original = hashToken(token);
    for (let i = 0; i < token.length; i += 1) {
      const swapped = token[i] === "A" ? "B" : "A";
      const tampered = `${token.slice(0, i)}${swapped}${token.slice(i + 1)}`;
      expect(hashToken(tampered)).not.toBe(original);
    }
  });

  it("hashToken de texto vazio não lança e dá o SHA-256 da string vazia", () => {
    expect(hashToken("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it.each([
    ["com quebra de linha no fim", () => `${generateToken()}\n`],
    ["com espaço no começo", () => ` ${generateToken().slice(1)}`],
    ["com letra cirílica parecida", () => `${"a".repeat(42)}\u0430`],
    ["null", () => null],
    ["objeto String", () => new String(generateToken())],
    ["lista com um token", () => [generateToken()]],
  ])("isTokenFormat recusa token adulterado ou de outro tipo: %s", (_, make) => {
    expect(isTokenFormat(make())).toBe(false);
  });
});
