import { createHash, randomBytes } from "node:crypto";

/**
 * Tokens de login e de sessão: 32 bytes aleatórios em base64url. Em texto
 * aberto eles só existem no link do e-mail e no cookie; o disco guarda o
 * SHA-256.
 *
 * Os repositórios procuram o registro pelo hash, sem comparação em tempo
 * constante: o hash de um token de 256 bits não dá para adivinhar, e saber
 * que um hash existe (ou quanto tempo a busca leva) não ajuda a montar um
 * token que produza esse hash.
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
