import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  EDIT_SECRET_HASH_PATTERN,
  EDIT_SECRET_PATTERN,
  generateEditSecret,
  hashEditSecret,
  verifyEditSecret,
} from "./edit-secret";

describe("generateEditSecret", () => {
  it("sorteia 32 bytes em base64url: 43 caracteres, sem preenchimento", () => {
    const secret = generateEditSecret();
    expect(secret).toMatch(EDIT_SECRET_PATTERN);
    expect(Buffer.from(secret, "base64url")).toHaveLength(32);
  });

  it("não repete", () => {
    const secrets = new Set(Array.from({ length: 200 }, generateEditSecret));
    expect(secrets.size).toBe(200);
  });
});

describe("hashEditSecret", () => {
  it("é o SHA-256 em hex minúsculo", () => {
    const secret = generateEditSecret();
    const expected = createHash("sha256").update(secret).digest("hex");
    expect(hashEditSecret(secret)).toBe(expected);
    expect(hashEditSecret(secret)).toMatch(EDIT_SECRET_HASH_PATTERN);
  });
});

describe("verifyEditSecret", () => {
  const secret = generateEditSecret();
  const hash = hashEditSecret(secret);

  it("aceita o segredo certo", () => {
    expect(verifyEditSecret(secret, hash)).toBe(true);
  });

  it.each<[string, unknown]>([
    ["outro segredo válido", generateEditSecret()],
    ["um caractere trocado", `${secret.slice(0, -1)}${secret.endsWith("A") ? "B" : "A"}`],
    ["curto demais", secret.slice(0, 42)],
    ["longo demais", `${secret}A`],
    ["com preenchimento", `${secret}=`],
    ["caractere fora do base64url", `${secret.slice(0, 42)}+`],
    ["com espaço em volta", ` ${secret}`],
    ["vazio", ""],
    ["undefined", undefined],
    ["null", null],
    ["número", 42],
    ["objeto", { toString: () => secret }],
    ["o próprio hash", hash],
  ])("recusa %s sem lançar", (_, candidate) => {
    expect(verifyEditSecret(candidate, hash)).toBe(false);
  });

  it.each<[string, string | null]>([
    ["hash null (setup já assumido)", null],
    ["hash vazio", ""],
    ["hash curto", hash.slice(0, 62)],
    ["hash longo", `${hash}00`],
    ["hash em maiúsculas", hash.toUpperCase()],
    ["hash que não é hex", "z".repeat(64)],
    ["hash em base64", Buffer.from(hash, "hex").toString("base64")],
  ])("com %s, recusa sem lançar", (_, storedHash) => {
    expect(verifyEditSecret(secret, storedHash)).toBe(false);
  });
});
