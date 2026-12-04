import * as z from "zod";

/** Limite prático de um endereço de e-mail (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254;

/**
 * E-mail como chave da conta: sem espaços nas pontas e todo em minúsculas,
 * para `Fulano@Example.com` e `fulano@example.com` serem a mesma pessoa.
 */
export const EmailSchema = z
  .string()
  .trim()
  .max(EMAIL_MAX_LENGTH)
  .toLowerCase()
  .pipe(z.email());

/**
 * E-mail normalizado, ou null se não for um e-mail válido. O tamanho é
 * conferido antes da expressão regular, para um texto enorme vindo do
 * formulário não passar por ela.
 */
export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string" || input.trim().length > EMAIL_MAX_LENGTH) return null;
  const parsed = EmailSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}
