/**
 * Teclado do menu preso a um botão, no padrão de menu da WAI-ARIA: setas em volta, Home e End nas pontas, uma
 * letra vai ao item que começa com ela, Esc fecha e devolve o foco e Tab fecha e segue.
 */

/** Qual item recebe o foco quando o menu abre pelo teclado. */
export type MenuOpening = "first" | "last";

/** O que uma tecla faz com o menu aberto. */
export type MenuKeyResult =
  | { kind: "focus"; index: number }
  | { kind: "close"; returnFocus: boolean }
  | { kind: "none" };

/** Tecla no botão fechado: Enter e Espaço ficam com o clique (abre no primeiro); as setas abrem já na ponta. */
export function openingForKey(key: string): MenuOpening | null {
  if (key === "ArrowDown") return "first";
  if (key === "ArrowUp") return "last";
  return null;
}

/** Índice do item onde o menu abre. */
export function openingIndex(opening: MenuOpening, count: number): number {
  return opening === "first" ? 0 : Math.max(0, count - 1);
}

/** Tecla com o menu aberto e o foco em `current`, com os rótulos na ordem da tela. */
export function menuKeyResult(
  key: string,
  current: number,
  labels: readonly string[],
): MenuKeyResult {
  const count = labels.length;
  if (key === "Escape") return { kind: "close", returnFocus: true };
  if (key === "Tab") return { kind: "close", returnFocus: false };
  if (count === 0) return { kind: "none" };
  switch (key) {
    case "ArrowDown":
      return { kind: "focus", index: (current + 1) % count };
    case "ArrowUp":
      return { kind: "focus", index: (current - 1 + count) % count };
    case "Home":
      return { kind: "focus", index: 0 };
    case "End":
      return { kind: "focus", index: count - 1 };
  }
  const index = typeAheadIndex(key, current, labels);
  return index === null ? { kind: "none" } : { kind: "focus", index };
}

/** Letra ou algarismo: o próximo item cujo rótulo começa com ele, dando a volta (sem maiúsculas nem acentos). */
function typeAheadIndex(key: string, current: number, labels: readonly string[]): number | null {
  if (!/^[\p{L}\p{N}]$/u.test(key)) return null;
  const wanted = fold(key);
  for (let step = 1; step <= labels.length; step += 1) {
    const index = (current + step) % labels.length;
    if (fold(labels[index] ?? "").startsWith(wanted)) return index;
  }
  return null;
}

function fold(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
}
