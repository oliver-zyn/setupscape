import { formatAllowsPortrait, MONITOR_FORMAT_MODELS, type MonitorFormat } from "@/lib/pieces/options";
import { MONITOR_MODELS } from "@/lib/models/monitor-models";
import type { ItemOf, Scene } from "./schema";
import type { SecondMonitorSide } from "./slots";

export type MonitorItem = ItemOf<"monitor">;

/** Posição do monitor na cena: 0 é o principal, 1 o segundo, ao lado dele (`secondMonitorSide`). */
export type MonitorIndex = 0 | 1;

/** Os monitores da cena, na ordem: o primeiro é o principal. */
export function monitorItems(scene: Scene): MonitorItem[] {
  return scene.itens.filter((item): item is MonitorItem => item.slot === "monitor");
}

/**
 * De que lado do principal o segundo monitor fica: o `lado` dele; sem o
 * campo (ou sem o segundo), à direita, como antes da escolha.
 */
export function secondMonitorSide(scene: Scene): SecondMonitorSide {
  return monitorItems(scene)[1]?.lado ?? "direita";
}

/** Por que o monitor não fica em retrato: girar o ultrawide ou o curvo não dá certo. */
export type PortraitBlock = "ultrawide" | "curvo";

/** Retrato só para o monitor plano: o ultrawide e o curvo girados deixariam a tela torta. */
export function portraitBlock(formato: MonitorFormat): PortraitBlock | null {
  const model = MONITOR_MODELS[MONITOR_FORMAT_MODELS[formato]];
  if (model.ultrawide) return "ultrawide";
  return model.curved ? "curvo" : null;
}

/**
 * O monitor fica em retrato na cena: pedido e de formato plano. O ultrawide
 * ou o curvo em retrato (cena que não passou pelo schema) fica em paisagem.
 */
export function inPortraitOnScene(item: Pick<MonitorItem, "formato" | "orientacao">): boolean {
  return item.orientacao === "retrato" && formatAllowsPortrait(item.formato);
}

/** Um monitor da cena como a montagem o desenha (`shownMonitors` de `assembly.ts`). */
export interface ShownMonitor {
  item: MonitorItem;
  /** Em retrato na cena (só o plano vai para retrato). */
  portrait: boolean;
  /** Falso para o segundo monitor que não cabe ao lado do principal nesta mesa. */
  shown: boolean;
}

/** Uma linha das listas: monitores iguais e desenhados viram "2×". */
export interface MonitorLine {
  /** O primeiro monitor da linha: o formato, o tamanho e a cor dela. */
  item: MonitorItem;
  portrait: boolean;
  quantity: number;
  shown: boolean;
}

/** Mesmo formato, tamanho e cor: na lista, a mesma peça. */
function sameMonitor(a: MonitorItem, b: MonitorItem): boolean {
  return a.formato === b.formato && a.tamanho === b.tamanho && a.cor === b.cor;
}

/**
 * Junta os monitores desenhados iguais (e da mesma orientação, com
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
        sameMonitor(line.item, item) &&
        (!byOrientation || line.portrait === portrait),
    );
    if (same) {
      same.quantity += 1;
    } else {
      lines.push({ item, portrait, quantity: 1, shown });
    }
  }
  return lines;
}
