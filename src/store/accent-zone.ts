import type { SlotGroupId } from "@/lib/scene/slots";

/**
 * Luz por zona (`docs/UI_DIRECTION.md`): a casca do editor põe a zona ativa
 * em `data-accent` e, dali para dentro, o `--accent` vale a cor dela. Cada
 * grupo de peças é uma zona de mesmo nome; a mesa e o quarto são o
 * `ambiente`; sem grupo aberto, `neutro` (veja `zoneOfEditorGroup`). O `globals.css` tem uma cor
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

/** Cada grupo de peças acende a zona de mesmo nome. */
export function zoneOfGroup(group: SlotGroupId): AccentZone {
  return group;
}
