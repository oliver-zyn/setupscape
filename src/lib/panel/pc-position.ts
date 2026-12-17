import type { PcBlocker } from "@/lib/scene/assembly";
import type { DrawerSide, PcDeskPosition, PcPosition } from "@/lib/scene/slots";

/** Valor do rádio "Automático": a cena sem `posicao`. */
export const PC_POSITION_AUTO = "auto";

export type PcPositionChoice = PcPosition | typeof PC_POSITION_AUTO;

export interface PcPositionOption {
  value: PcPositionChoice;
  label: string;
}

/** As opções do grupo "Posição do gabinete", na ordem do painel. */
export const PC_POSITION_OPTIONS: readonly PcPositionOption[] = [
  { value: PC_POSITION_AUTO, label: "Automático" },
  { value: "chao", label: "No chão" },
  { value: "mesa_direita", label: "Na mesa, à direita" },
  { value: "mesa_esquerda", label: "Na mesa, à esquerda" },
];

/** O rádio da posição gravada na cena (sem o campo, "Automático"). */
export function pcPositionChoice(
  posicao: PcPosition | undefined,
): PcPositionChoice {
  return posicao ?? PC_POSITION_AUTO;
}

/** A posição a gravar a partir do rádio (`null`: tira o campo, o automático). */
export function pcPositionOf(choice: PcPositionChoice): PcPosition | null {
  return choice === PC_POSITION_AUTO ? null : choice;
}

/** A opção é um lado do tampo (as que podem não caber). */
export function isDeskPosition(
  value: PcPositionChoice | undefined,
): value is PcDeskPosition {
  return value === "mesa_direita" || value === "mesa_esquerda";
}

const SIDE: Readonly<Record<PcDeskPosition, string>> = {
  mesa_direita: "à direita",
  mesa_esquerda: "à esquerda",
};

const BLOCKER: Readonly<Record<PcBlocker, string>> = {
  borda: "passa da borda da mesa",
  monitor: "encosta no monitor ou no braço",
  teclado_mouse: "cobre o lugar do teclado ou do mouse",
  extra: "encosta no item da mesa",
};

/** Por que a posição na mesa não cabe, para o texto perto da opção bloqueada. */
export function pcBlockedReason(
  posicao: PcDeskPosition,
  blocker: PcBlocker,
): string {
  return `Não cabe ${SIDE[posicao]}: ${BLOCKER[blocker]}.`;
}

/** Onde o gabinete está no lugar da escolha que não coube. */
const FALLBACK: Readonly<Record<PcPosition, string>> = {
  chao: "no chão",
  mesa_direita: "na mesa, à direita",
  mesa_esquerda: "na mesa, à esquerda",
};

/**
 * O aviso de quando a posição escolhida deixou de caber: onde o gabinete está
 * enquanto isso (`shown`, o automático) e que a escolha volta quando couber.
 */
export function pcRefusedNotice(
  posicao: PcDeskPosition,
  blocker: PcBlocker,
  shown: PcPosition,
): string {
  return `O gabinete não cabe na mesa, ${SIDE[posicao]}, nesta cena (${BLOCKER[blocker]}) e está ${FALLBACK[shown]} até voltar a caber.`;
}

/** As opções do grupo "Lado do gaveteiro". */
export const DRAWER_SIDE_OPTIONS: readonly {
  value: DrawerSide;
  label: string;
}[] = [
  { value: "esquerda", label: "Esquerda" },
  { value: "direita", label: "Direita" },
];
