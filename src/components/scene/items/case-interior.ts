import type { InteriorBody } from "@/lib/scene/assembly-body";
import type { InteriorDisplay } from "./InteriorView";

/** As duas laterais do gabinete: o vidro e a tampa fechada (`casePiece`). */
export const SIDE_PARTS = ["part_glass_panel", "part_side_panel"] as const;

/** O interior aparece: no modo "Ver por dentro", ou de longe pelo vidro na qualidade com `interiorDetail`. */
export function showsInterior(display: InteriorDisplay, interior: Pick<InteriorBody, "glass">): boolean {
  return display.open || (display.detail && interior.glass);
}

const NO_SNAPSHOT_PARTS: Readonly<Record<string, boolean>> = {};

/**
 * A lateral que a captura da cena (o card, a imagem do link) mostra: no
 * "Ver por dentro" a tela tira o vidro ou a tampa, mas a imagem sai com o
 * gabinete fechado como na cena. Fora dele, nada muda na captura.
 */
export function snapshotSideParts(
  parts: Readonly<Record<string, boolean>>,
  open: boolean,
): Readonly<Record<string, boolean>> {
  if (!open) return NO_SNAPSHOT_PARTS;
  return Object.fromEntries(SIDE_PARTS.map((side) => [side, parts[side] ?? false]));
}

/**
 * As partes do gabinete desenhado: com as peças à mostra (`detailed`), sem o
 * interior simplificado e sem as `part_fan_N` (as ventoinhas de verdade
 * entram nos encaixes); sem elas, as partes da cena, e os nós escondidos
 * voltam. No modo "Ver por dentro" (`open`), sem a lateral, vidro ou tampa.
 */
export function caseParts(
  parts: Readonly<Record<string, boolean>>,
  hiddenNodes: readonly string[],
  { detailed, open }: { detailed: boolean; open: boolean },
): Readonly<Record<string, boolean>> {
  const next: Record<string, boolean> = { ...parts };
  for (const node of hiddenNodes) {
    next[node] = detailed ? false : (parts[node] ?? true);
  }
  for (const side of SIDE_PARTS) {
    if (open) next[side] = false;
  }
  return next;
}
