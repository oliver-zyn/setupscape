import { normalizeEmail } from "./email";

/** Marca do trecho escondido: sempre igual, para não revelar o tamanho. */
export const HIDDEN_PART = "***";

/**
 * Segundo nível comum sob um código de país (com.br, co.uk, gov.br...): nesses
 * domínios os dois últimos rótulos formam o TLD que fica à mostra.
 */
const SECOND_LEVEL_LABELS = new Set(["ac", "co", "com", "edu", "gov", "mil", "net", "org"]);

/** Até 2 caracteres do começo, escondendo sempre pelo menos 1: "fulano" vira "fu***". */
function keepStart(text: string): string {
  const visible = Math.max(0, Math.min(2, text.length - 1));
  return `${text.slice(0, visible)}${HIDDEN_PART}`;
}

function suffixSize(labels: string[]): number {
  const last = labels.at(-1) ?? "";
  const secondLast = labels.at(-2) ?? "";
  return labels.length >= 3 && last.length === 2 && SECOND_LEVEL_LABELS.has(secondLast) ? 2 : 1;
}

/** "mail.empresa.com.br" vira "ma***.com.br": subdomínios somem dentro do ***. */
function maskDomain(domain: string): string {
  const labels = domain.split(".");
  const suffix = labels.slice(-suffixSize(labels)).join(".");
  return `${keepStart(labels[0] ?? "")}.${suffix}`;
}

/**
 * E-mail para mostrar na tela sem entregá-lo: até 2 letras do usuário, até 2
 * do domínio e o TLD inteiro (`fulano@example.com` vira `fu***@ex***.com`;
 * `joao@mail.empresa.com.br` vira `jo***@ma***.com.br`). Cada parte esconde
 * pelo menos um caractere, então usuário de 1 letra vira só `***`. Texto que
 * não é e-mail vira `***`, sem nada do original.
 */
export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  if (normalized === null) return HIDDEN_PART;
  const at = normalized.lastIndexOf("@");
  return `${keepStart(normalized.slice(0, at))}@${maskDomain(normalized.slice(at + 1))}`;
}
