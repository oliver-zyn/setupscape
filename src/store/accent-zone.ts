/**
 * Luz por zona (`docs/UI_DIRECTION.md`): a casca põe a zona ativa em `data-accent`, e dali para dentro o
 * `--accent` vale a cor dela. O `globals.css` tem uma cor por zona nos dois temas.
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
