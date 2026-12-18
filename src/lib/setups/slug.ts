/** Base62 sem `0`, `O`, `I` e `l`, que se confundem quando o link é lido numa imagem ou digitado. */
export const SLUG_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** 58^10 ≈ 4,3 × 10^17 combinações (cerca de 58 bits): não dá para adivinhar. */
export const SLUG_LENGTH = 10;

/** 10 caracteres base62: os slugs antigos, de antes do alfabeto sem parecidos, podem ter `0`, `O`, `I` e `l`. */
export const SLUG_PATTERN = /^[0-9A-Za-z]{10}$/;

/** Formato dos slugs sorteados hoje: só o alfabeto sem caracteres parecidos. */
export const NEW_SLUG_PATTERN = new RegExp(`^[${SLUG_ALPHABET}]{${SLUG_LENGTH}}$`);

/** Maior múltiplo de 58 que cabe num byte (232): bytes acima são descartados para não enviesar o sorteio. */
const UNBIASED_BYTE_LIMIT = 256 - (256 % SLUG_ALPHABET.length);

/** 10 caracteres sorteados com crypto.getRandomValues; nunca sequencial nem derivado do id. */
export function generateSlug(): string {
  let slug = "";
  while (slug.length < SLUG_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(SLUG_LENGTH * 2));
    for (const byte of bytes) {
      if (byte >= UNBIASED_BYTE_LIMIT) continue;
      slug += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
      if (slug.length === SLUG_LENGTH) break;
    }
  }
  return slug;
}

/** Só texto: `["Ab3dE5gH9k"]` vindo de fora viraria "Ab3dE5gH9k" dentro do `test` e passaria. */
export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.test(value);
}
