import type { ModelParams } from "@/lib/models/params";
import type { Scene, SceneItem } from "./schema";
import { SLOTS } from "./slots";

export type MonitorItem = Extract<SceneItem, { slot: "monitor" }>;

/** Posição do monitor na cena: 0 é o principal, 1 o segundo, à direita dele. */
export type MonitorIndex = 0 | 1;

export const MAX_MONITORS = SLOTS.monitor.maxItems;

/**
 * Largura sobre altura (na escala do catálogo) a partir da qual o monitor é
 * ultrawide: 21:9 dá ~1,34 e 32:9 dá 2; um 16:9 de qualquer tamanho dá ~1.
 */
export const ULTRAWIDE_RATIO = 1.2;

/** Os monitores da cena, na ordem: o primeiro é o principal. */
export function monitorItems(scene: Scene): MonitorItem[] {
  return scene.itens.filter((item): item is MonitorItem => item.slot === "monitor");
}

/** Monitor ultrawide (21:9 ou 32:9) não fica em retrato. */
export function allowsPortrait({ escala }: Pick<ModelParams, "escala">): boolean {
  const x = escala?.x ?? 1;
  const y = escala?.y ?? 1;
  return x / y < ULTRAWIDE_RATIO;
}

/** Um monitor da cena como a montagem o desenha (`shownMonitors` de `assembly.ts`). */
export interface ShownMonitor {
  item: MonitorItem;
  /** Em retrato na cena: o ultrawide fica em paisagem mesmo pedindo retrato. */
  portrait: boolean;
  /** Falso para o segundo monitor que não cabe ao lado do principal nesta mesa. */
  shown: boolean;
}

/** Uma linha das listas: monitores iguais e desenhados viram "2×". */
export interface MonitorLine {
  produtoId: string;
  portrait: boolean;
  quantity: number;
  shown: boolean;
}

/**
 * Junta os monitores desenhados da mesma peça (e da mesma orientação, com
 * `byOrientation`) numa linha; o que não aparece na cena fica numa linha só dele.
 */
export function monitorLines(
  monitors: readonly ShownMonitor[],
  { byOrientation }: { byOrientation: boolean },
): MonitorLine[] {
  const lines: MonitorLine[] = [];
  for (const { item, portrait, shown } of monitors) {
    const same = lines.find(
      (line) =>
        shown &&
        line.shown &&
        line.produtoId === item.produto_id &&
        (!byOrientation || line.portrait === portrait),
    );
    if (same) {
      same.quantity += 1;
    } else {
      lines.push({ produtoId: item.produto_id, portrait, quantity: 1, shown });
    }
  }
  return lines;
}
