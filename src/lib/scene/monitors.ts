import type { PublicProduct } from "@/lib/catalog/api";
import { monitorModelOf } from "@/lib/models/monitor-models";
import type { Scene, SceneItem } from "./schema";

export type MonitorItem = Extract<SceneItem, { slot: "monitor" }>;

/** Posição do monitor na cena: 0 é o principal, 1 o segundo, à direita dele. */
export type MonitorIndex = 0 | 1;

/**
 * Largura sobre altura (na escala do catálogo) a partir da qual um monitor
 * esticado do `monitor_27_flat`, ou sem modelo da família, conta como
 * ultrawide: 21:9 dá ~1,34 e 32:9 dá 2; um 16:9 de qualquer tamanho dá ~1.
 */
export const ULTRAWIDE_RATIO = 1.2;

/** Os monitores da cena, na ordem: o primeiro é o principal. */
export function monitorItems(scene: Scene): MonitorItem[] {
  return scene.itens.filter((item): item is MonitorItem => item.slot === "monitor");
}

/** Por que o monitor não fica em retrato: girar o ultrawide ou o curvo não dá certo. */
export type PortraitBlock = "ultrawide" | "curvo";

type MonitorPiece = Pick<PublicProduct, "modelo_3d_id" | "params_3d">;

/**
 * Retrato só para monitor plano que não é ultrawide. Pelo modelo da família
 * (o curvo girado deixaria a curva na vertical); no `monitor_27_flat` e sem
 * modelo da família, pela razão da escala, como antes da família.
 */
export function portraitBlock({ modelo_3d_id, params_3d }: MonitorPiece): PortraitBlock | null {
  const model = monitorModelOf(modelo_3d_id);
  if (model?.ultrawide) return "ultrawide";
  if (model?.curved) return "curvo";
  const x = params_3d.escala?.x ?? 1;
  const y = params_3d.escala?.y ?? 1;
  return x / y < ULTRAWIDE_RATIO ? null : "ultrawide";
}

export function allowsPortrait(product: MonitorPiece): boolean {
  return portraitBlock(product) === null;
}

/** Um monitor da cena como a montagem o desenha (`shownMonitors` de `assembly.ts`). */
export interface ShownMonitor {
  item: MonitorItem;
  /** Em retrato na cena: ultrawide e curvo ficam em paisagem mesmo pedindo retrato. */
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
