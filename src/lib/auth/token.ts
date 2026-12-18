import { createHash, randomBytes } from "node:crypto";

/**
 * Tokens de login e de sessão; o disco guarda só o SHA-256. A busca pelo hash não precisa de tempo constante: o
 * hash de um token de 256 bits não dá para adivinhar nem ajuda a montar um token.
 */
const TOKEN_BYTES = 32;

/** 32 bytes em base64url, sem preenchimento: 43 caracteres. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** SHA-256 em hexadecimal minúsculo. */
export const TOKEN_HASH_PATTERN = /^[0-9a-f]{64}$/;

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isTokenFormat(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}
