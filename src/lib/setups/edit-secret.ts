import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Segredo de edição de um setup sem dono: só quem recebeu a resposta do
 * `create` consegue assumi-lo depois, mesmo que o link público circule.
 * Em texto aberto ele só existe nessa resposta; o repositório guarda o hash.
 */
const SECRET_BYTES = 32;

/** 32 bytes em base64url, sem preenchimento: 43 caracteres. */
export const EDIT_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** SHA-256 em hexadecimal minúsculo. */
export const EDIT_SECRET_HASH_PATTERN = /^[0-9a-f]{64}$/;

export function generateEditSecret(): string {
  return randomBytes(SECRET_BYTES).toString("base64url");
}

export function hashEditSecret(secret: string): string {
  return sha256(secret).toString("hex");
}

/**
 * Confere o segredo com o hash guardado em tempo constante. Segredo ausente
 * ou fora do formato, hash null ou ilegível: false. Nunca lança.
 */
export function verifyEditSecret(secret: unknown, storedHash: string | null): boolean {
  if (typeof secret !== "string" || !EDIT_SECRET_PATTERN.test(secret)) return false;
  if (storedHash === null || !EDIT_SECRET_HASH_PATTERN.test(storedHash)) return false;
  return timingSafeEqual(sha256(secret), Buffer.from(storedHash, "hex"));
}

function sha256(text: string): Buffer {
  return createHash("sha256").update(text, "utf8").digest();
}
