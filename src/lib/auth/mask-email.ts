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

/** O que o leitor de tela ouve no lugar do `***`. */
export const SPOKEN_HIDDEN_PART = "parte oculta";

/** Quando nada do e-mail fica à mostra (texto que não era e-mail). */
export const SPOKEN_HIDDEN_EMAIL = "endereço oculto";

/** Os sinais que um e-mail aceito pode ter, ditos por extenso: o leitor de tela pula pontuação. */
const SPOKEN_SIGNS: Readonly<Record<string, string>> = {
  ".": "ponto",
  "+": "mais",
  "-": "hífen",
  _: "sublinhado",
  "'": "apóstrofo",
};

/** Letra por letra ("fu" vira "f u"): o pedaço de um nome lido como palavra não se entende. */
function spell(text: string): string {
  return [...text].map((char) => SPOKEN_SIGNS[char] ?? char).join(" ");
}

/** O TLD à mostra (".com.br") lido como palavras: "ponto com ponto br". */
function speakSuffix(suffix: string): string {
  return suffix
    .split(".")
    .filter(Boolean)
    .map((label) => `${SPOKEN_SIGNS["."]} ${label}`)
    .join(" ");
}

/** Um lado do `@`: o começo soletrado, a parte oculta e o que vem depois dela. */
function speakSide(side: string): string {
  const hidden = side.indexOf(HIDDEN_PART);
  if (hidden < 0) return spell(side);
  const start = side.slice(0, hidden);
  const rest = side.slice(hidden + HIDDEN_PART.length);
  return [start ? spell(start) : null, SPOKEN_HIDDEN_PART, rest ? speakSuffix(rest) : null]
    .filter((part) => part !== null)
    .join(", ");
}

/**
 * O e-mail mascarado (de `maskEmail`) como o leitor de tela deve ler, já que
 * "fu***@ex***.com" sai como "fu asterisco asterisco…" ou com o pedaço lido
 * como palavra: `fu***@ex***.com.br` vira "f u, parte oculta, arroba e x,
 * parte oculta, ponto com ponto br". Só usa o texto já mascarado: o e-mail
 * inteiro nunca chega aqui. O `***` sozinho vira "endereço oculto".
 */
export function spokenMaskedEmail(masked: string): string {
  const at = masked.lastIndexOf("@");
  if (masked === HIDDEN_PART || at < 0) return SPOKEN_HIDDEN_EMAIL;
  return `${speakSide(masked.slice(0, at))}, arroba ${speakSide(masked.slice(at + 1))}`;
}
