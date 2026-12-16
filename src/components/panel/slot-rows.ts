import { describeItem, describeMonitor } from "@/lib/pieces/describe";
import type { Scene, SceneItem } from "@/lib/scene/schema";
import { GROUP_OPTIONAL_SLOTS, SLOT_GROUPS, SLOTS, type SlotGroupId, type SlotId } from "@/lib/scene/slots";

/** Ponto de estado da linha: anel (vazio), cheio (escolhido) ou triângulo âmbar (aviso). */
export type RowState = "vazio" | "escolhido" | "aviso";

/** Contagem ou medida à direita do rótulo, em mono; `label` é o que o leitor de tela diz. */
export interface RowMeta {
  text: string;
  label: string;
}

/** Uma linha da lista "Peças": um grupo de slots e o que ele tem na cena. */
export interface SlotRowModel {
  id: SlotGroupId;
  label: string;
  state: RowState;
  /** Segunda linha: os nomes das peças do grupo, na ordem da cena. */
  summary: string | null;
  meta: RowMeta | null;
  /** Por que o ponto virou aviso. */
  warning: string | null;
}

export interface RowContext {
  /** O segundo monitor não cabe ao lado do principal e não aparece (`useSecondMonitorHidden`). */
  secondMonitorHidden: boolean;
}

export const SECOND_MONITOR_OUT = "O segundo monitor não cabe nesta mesa e não aparece na cena.";

/**
 * As linhas da lista "Peças", na ordem de `SLOT_GROUPS`. O nome de cada peça
 * vem das opções dela ("Teclado 65% preto"); no PC, só o gabinete (a placa
 * de vídeo fica no detalhe). Os monitores contam como a cena os desenha
 * ("2×" com dois à mostra) e os extras, quantos dos 12 lugares estão
 * ocupados. O segundo monitor que não coube na mesa vira aviso.
 */
export function slotRows(scene: Scene, context: RowContext): SlotRowModel[] {
  return SLOT_GROUPS.map((group) => {
    const items = groupItems(scene, group.id);
    const shown = group.id === "monitor" && context.secondMonitorHidden ? items.slice(0, 1) : items;
    const names = unique(shown.map((item) => describeItem(item).name));
    const warning =
      group.id === "monitor" && context.secondMonitorHidden && items.length > 1 ? SECOND_MONITOR_OUT : null;
    return {
      id: group.id,
      label: group.label,
      state: warning ? "aviso" : items.length > 0 ? "escolhido" : "vazio",
      summary: names.length > 0 ? names.join(", ") : null,
      meta: rowMeta(group.id, shown),
      warning,
    };
  });
}

/** O que o leitor de tela lê depois do nome da linha. */
export function describeRow(row: SlotRowModel): string {
  if (row.state === "vazio") {
    return "Nenhuma peça escolhida.";
  }
  const contents = [row.summary, row.meta?.label].filter(Boolean).join(", ");
  const text = contents === "" ? "" : `${contents}.`;
  return row.warning ? `${text} Aviso: ${row.warning}`.trim() : text;
}

/** Peças da cena nos slots do grupo, na ordem da cena (com os opcionais: o tapete em "Teclado e mouse"). */
function groupItems(scene: Scene, groupId: SlotGroupId): SceneItem[] {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === groupId);
  const slots: readonly SlotId[] = [...(group?.slots ?? []), ...(GROUP_OPTIONAL_SLOTS[groupId] ?? [])];
  return slots.flatMap((slot) => scene.itens.filter((item) => item.slot === slot));
}

/**
 * Monitores: "2×" com os dois à mostra, ou as polegadas do único. Extras:
 * quantos dos lugares estão ocupados ("2/12"). Os outros grupos não têm.
 */
function rowMeta(groupId: SlotGroupId, items: readonly SceneItem[]): RowMeta | null {
  if (groupId === "monitor") {
    const monitors = items.filter((item) => item.slot === "monitor");
    if (monitors.length > 1) {
      return { text: `${monitors.length}×`, label: `${monitors.length} monitores` };
    }
    const [first] = monitors;
    if (!first) return null;
    const { measure } = describeMonitor(first);
    return measure === null ? null : { text: measure, label: `${first.tamanho} polegadas` };
  }
  if (groupId === "extras" && items.length > 0) {
    const max = SLOTS.extra.maxItems;
    return { text: `${items.length}/${max}`, label: `${items.length} de ${max} extras` };
  }
  return null;
}

function unique(names: readonly string[]): string[] {
  return [...new Set(names)];
}
