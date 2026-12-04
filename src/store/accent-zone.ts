import type { SlotGroupId } from "@/lib/scene/slots";

/**
 * Luz por zona (`docs/UI_DIRECTION.md`): a casca do editor põe a zona ativa
 * em `data-accent` e, dali para dentro, o `--accent` vale a cor dela. Cada
 * grupo de peças é uma zona de mesmo nome; o painel da cena (mesa, quarto) é
 * o `ambiente`; sem nada escolhido, `neutro`. O `globals.css` tem uma cor
 * por zona nos dois temas (conferido pelo `theme-tokens.test.ts`).
 */
export const ACCENT_ZONES = [
  "neutro",
  "pc",
  "monitor",
  "perifericos",
  "cadeira",
  "extras",
  "ambiente",
] as const;

export type AccentZone = (typeof ACCENT_ZONES)[number];

/**
 * Onde a pessoa mexeu por último: nas peças (painel de peças, marcador da
 * cena, aba "Peças") ou no painel da cena (mesa, quarto, aba "Cena").
 */
export type WorkArea = "pecas" | "cena";

/** Cada grupo de peças acende a zona de mesmo nome. */
export function zoneOfGroup(group: SlotGroupId): AccentZone {
  return group;
}

export interface ZoneInputs {
  /** Grupo aberto no painel de peças. */
  group: SlotGroupId | null;
  area: WorkArea;
  /** O painel da cena está à mostra: painéis abertos; no celular, gaveta aberta na aba "Cena". */
  scenePanelShown: boolean;
}

/**
 * A zona ativa. Mexendo no painel da cena (com ele à mostra), `ambiente`;
 * senão, a do grupo aberto, e `neutro` sem grupo. Por isso a zona volta ao
 * neutro ao fechar o grupo, ao sair do painel da cena sem grupo aberto (foco
 * ou toque no painel de peças, um marcador, a aba "Peças") e ao esconder o
 * painel da cena sem grupo aberto. Ela nunca volta sozinha, por tempo.
 */
export function accentZone({ group, area, scenePanelShown }: ZoneInputs): AccentZone {
  if (area === "cena" && scenePanelShown) {
    return "ambiente";
  }
  return group === null ? "neutro" : zoneOfGroup(group);
}
