const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** 62^10 ≈ 8 × 10^17 combinações (cerca de 59 bits): não dá para adivinhar. */
export const SLUG_LENGTH = 10;

export const SLUG_PATTERN = /^[0-9A-Za-z]{10}$/;

/**
 * Maior múltiplo de 62 que cabe num byte (248). Bytes acima são descartados
 * para todas as letras saírem com a mesma chance.
 */
const UNBIASED_BYTE_LIMIT = 256 - (256 % ALPHABET.length);

/**
 * Slug público do link `/s/[slug]`: 10 caracteres base62 sorteados com
 * crypto.getRandomValues. Nunca sequencial nem derivado do id.
 */
export function generateSlug(): string {
  let slug = "";
  while (slug.length < SLUG_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(SLUG_LENGTH * 2));
    for (const byte of bytes) {
      if (byte >= UNBIASED_BYTE_LIMIT) continue;
      slug += ALPHABET[byte % ALPHABET.length];
      if (slug.length === SLUG_LENGTH) break;
    }
  }
  return slug;
}

export function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}
