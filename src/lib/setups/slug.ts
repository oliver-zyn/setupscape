/**
 * Alfabeto dos slugs novos: base62 sem `0`, `O`, `I` e `l`, que se confundem
 * entre si ou com `1` quando o link é lido numa imagem ou digitado à mão.
 */
export const SLUG_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** 58^10 ≈ 4,3 × 10^17 combinações (cerca de 58 bits): não dá para adivinhar. */
export const SLUG_LENGTH = 10;

/**
 * Formato aceito nos links: 10 caracteres base62. Vale também para os slugs
 * antigos, sorteados antes do alfabeto sem caracteres parecidos, que podem ter
 * `0`, `O`, `I` e `l`: os links já criados continuam abrindo.
 */
export const SLUG_PATTERN = /^[0-9A-Za-z]{10}$/;

/** Formato dos slugs sorteados hoje: só o alfabeto sem caracteres parecidos. */
export const NEW_SLUG_PATTERN = new RegExp(`^[${SLUG_ALPHABET}]{${SLUG_LENGTH}}$`);

/**
 * Maior múltiplo de 58 que cabe num byte (232). Bytes acima são descartados
 * para todas as letras saírem com a mesma chance.
 */
const UNBIASED_BYTE_LIMIT = 256 - (256 % SLUG_ALPHABET.length);

/**
 * Slug público do link `/s/[slug]`: 10 caracteres de SLUG_ALPHABET sorteados
 * com crypto.getRandomValues. Nunca sequencial nem derivado do id.
 */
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

/**
 * Só texto no formato do slug (o antigo, base62, também vale). Valores vindos
 * de fora (argumento de action, parâmetro de rota) podem não ser texto: uma
 * lista `["Ab3dE5gH9k"]` viraria "Ab3dE5gH9k" dentro do `test` e passaria.
 */
export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.test(value);
}
