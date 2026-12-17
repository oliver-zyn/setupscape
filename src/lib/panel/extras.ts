import type { ExtraBlocker } from "@/lib/scene/extra-layout";
import { SLOTS, type SceneSurface } from "@/lib/scene/slots";

/** O rótulo de cada superfície em "Onde fica". */
export const SURFACE_LABELS: Readonly<Record<SceneSurface, string>> = {
  mesa: "Mesa",
  prateleira: "Prateleira",
  chao: "Chão",
  parede: "Parede",
};

const FULL: Readonly<Record<SceneSurface, string>> = {
  mesa: "A mesa está cheia.",
  prateleira: "A prateleira está cheia.",
  chao: "O chão está cheio.",
  parede: "A parede está cheia.",
};

const ON: Readonly<Record<SceneSurface, string>> = {
  mesa: "na mesa",
  prateleira: "na prateleira",
  chao: "no chão",
  parede: "na parede",
};

/** Por que o extra não cabe na superfície, numa frase. */
export function extraBlockedReason(superficie: SceneSurface, blocker: ExtraBlocker): string {
  switch (blocker) {
    case "limite":
      return `A cena já tem ${SLOTS.extra.maxItems} decorações: tire uma antes de pôr outra.`;
    case "cheia":
      return FULL[superficie];
    case "sem_espaco":
      return `Sem espaço ${ON[superficie]}.`;
    case "grande":
      return `Grande demais para ${superficie === "prateleira" ? "a prateleira" : ON[superficie]}.`;
    case "sem_prateleira":
      return "Ponha a prateleira em Decoração.";
    case "prateleira_fora":
      return "A prateleira não coube na parede.";
    case "repetido":
      return "A cena já tem um desses.";
    case "lados":
      return "Sem espaço dos dois lados dos monitores.";
    case "borda":
      return "Sem espaço na borda de trás da mesa, ao lado dos monitores.";
    case "sem_monitor":
      return "Escolha um monitor primeiro.";
    case "barra_luz":
      return "A barra de luz ocupa o topo do monitor.";
    case "folhagem":
      return "Sem espaço à frente da prateleira para os ramos caírem.";
  }
}

/** Motivos que outro lugar ou tirar outro extra não resolvem. */
const NO_PLACE_HINT: ReadonlySet<ExtraBlocker> = new Set(["sem_monitor", "barra_luz", "repetido"]);

/**
 * O aviso de um extra guardado que não aparece na cena: qual e por quê
 * ("Luminária articulada preta" continua no setup, mas não aparece na
 * cena: sem espaço na mesa.). A dica de "Onde fica" só vem quando o extra
 * tem outra superfície para escolher (`canMove`): o que só vai num lugar (a
 * mesa das caixas de som, do microfone e da webcam; a parede do pôster)
 * fica só com o motivo.
 */
export function extraHiddenNotice(
  name: string,
  superficie: SceneSurface,
  blocker: ExtraBlocker,
  canMove: boolean,
): string {
  const reason = extraBlockedReason(superficie, blocker);
  const hint = canMove && !NO_PLACE_HINT.has(blocker) ? ' Escolha outro lugar em "Onde fica" ou tire outra decoração.' : "";
  return `"${name}" continua no setup, mas não aparece na cena: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}${hint}`;
}

const PLACE_LIST = new Intl.ListFormat("pt-BR", { type: "disjunction" });

/** Onde o extra pode ficar, numa frase curta: "Mesa ou prateleira", "Parede". */
export function placeText(permitidas: readonly SceneSurface[]): string {
  const text = PLACE_LIST.format(permitidas.map((superficie) => SURFACE_LABELS[superficie].toLowerCase()));
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}
