import * as z from "zod";

/** Limite prático de um endereço de e-mail (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254;

/** Sem espaços nas pontas e em minúsculas: `Fulano@Example.com` e `fulano@example.com` são a mesma conta. */
const EmailSchema = z
  .string()
  .trim()
  .max(EMAIL_MAX_LENGTH)
  .toLowerCase()
  .pipe(z.email());

/** E-mail normalizado, ou null. O tamanho é conferido antes da regex: um texto enorme não passa por ela. */
export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string" || input.trim().length > EMAIL_MAX_LENGTH) return null;
  const parsed = EmailSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}
