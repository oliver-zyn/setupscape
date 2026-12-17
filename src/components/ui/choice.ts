import type { ReactNode } from "react";

/**
 * Por que uma opção não dá: o motivo curto, que fica à mostra embaixo do
 * controle ("Não cabe nesta mesa"), e o detalhe, a frase inteira, que
 * aparece no lugar dele com o foco (ou o mouse) na opção e vai para o leitor
 * de tela.
 */
export interface BlockReason {
  reason: string;
  detail?: string;
}

/** O motivo curto com a frase inteira; sem frase, nada bloqueia. */
export function blockReason(reason: string, detail: string | null): BlockReason | null {
  return detail === null ? null : { reason, detail };
}

/** Uma opção de escolha única (pílulas, cartões). */
export interface Choice<T extends string | number> {
  value: T;
  /** O texto visível. */
  label: ReactNode;
  /** Nome para o leitor de tela, quando o texto visível é curto demais ("24″" → "24 polegadas"). */
  spoken?: string;
  /** Medida (polegadas, centímetros): o rótulo vai na mono. */
  measure?: boolean;
  /** Por que a opção não dá; sem motivo, ela fica livre. A escolhida nunca fica bloqueada. */
  blocked?: BlockReason | null;
}

/** As opções bloqueadas de verdade: a escolhida, mesmo com motivo, continua livre. */
export function blockedChoices<T extends string | number>(
  choices: readonly Choice<T>[],
  value: T | null,
): Choice<T>[] {
  return choices.filter((choice) => choice.value !== value && choice.blocked);
}

/** Os motivos curtos à mostra, sem repetir. */
export function shortReasons<T extends string | number>(blocked: readonly Choice<T>[]): string[] {
  return [...new Set(blocked.flatMap((choice) => (choice.blocked ? [choice.blocked.reason] : [])))];
}

/** O texto completo de um bloqueio, para o leitor de tela e o foco: a frase, ou o motivo curto. */
export function fullReason(blocked: BlockReason): string {
  return blocked.detail ?? blocked.reason;
}
