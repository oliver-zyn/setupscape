import type { PublicProduct } from "@/lib/catalog/api";
import { cardName } from "@/lib/catalog/display";
import { sceneProductIds } from "@/lib/panel/scene-products";
import { monitorItems } from "@/lib/scene/monitors";
import type { Scene } from "@/lib/scene/schema";
import {
  GROUP_OPTIONAL_SLOTS,
  SLOT_GROUPS,
  SLOTS,
  type SlotGroupId,
  type SlotId,
} from "@/lib/scene/slots";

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
  /** Segunda linha: os nomes curtos das peças do grupo, na ordem da cena. */
  summary: string | null;
  meta: RowMeta | null;
  /** Por que o ponto virou aviso. */
  warning: string | null;
}

export interface RowContext {
  lookup: (produtoId: string) => PublicProduct | undefined;
  /** As peças da cena já chegaram do catálogo: a que falta no cache saiu dele. */
  productsReady: boolean;
  /** O segundo monitor não cabe ao lado do principal e não aparece (`useSecondMonitorHidden`). */
  secondMonitorHidden: boolean;
}

export const OUT_OF_CATALOG = "Peça fora do catálogo.";
export const SECOND_MONITOR_OUT = "O segundo monitor não cabe nesta mesa e não aparece na cena.";
export const LOADING_SUMMARY = "Carregando…";

const inches = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/**
 * As linhas da lista "Peças", na ordem de `SLOT_GROUPS`. O nome de cada peça
 * é o curto do card (`cardName`); os monitores contam como a cena os desenha
 * ("2×" com dois à mostra) e os extras, quantos dos três lugares estão
 * ocupados. Uma peça que o catálogo não tem mais, ou o segundo monitor que
 * não coube na mesa, viram aviso.
 */
export function slotRows(scene: Scene, context: RowContext): SlotRowModel[] {
  return SLOT_GROUPS.map((group) => {
    const ids = groupProductIds(scene, group.id);
    const shownIds =
      group.id === "monitor" ? shownMonitorIds(scene, context) : namedIds(scene, group.id, ids);
    const names = unique(shownIds).flatMap((id) => {
      const product = context.lookup(id);
      return product ? [cardName(product)] : [];
    });
    const warning = rowWarning(group.id, scene, ids, context);
    const summary =
      names.length > 0 ? names.join(", ") : ids.length > 0 && !context.productsReady ? LOADING_SUMMARY : null;
    return {
      id: group.id,
      label: group.label,
      state: warning ? "aviso" : ids.length > 0 ? "escolhido" : "vazio",
      summary,
      meta: rowMeta(group.id, shownIds, context),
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

/** Slots que a linha do grupo cobre: os dele e os opcionais (o tapete em "Teclado e mouse"). */
function groupSlots(groupId: SlotGroupId): readonly SlotId[] {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === groupId);
  return [...(group?.slots ?? []), ...(GROUP_OPTIONAL_SLOTS[groupId] ?? [])];
}

/**
 * Ids das peças do grupo na cena, na ordem dos slots. No PC, o gabinete é o
 * nome da linha e as peças de dentro só contam para o aviso.
 */
function groupProductIds(scene: Scene, groupId: SlotGroupId): string[] {
  const slots = groupSlots(groupId);
  return slots.flatMap((slot) => {
    const items = scene.itens.filter((item) => item.slot === slot);
    return slot === "pc"
      ? sceneProductIds({ ...scene, itens: items })
      : items.map((item) => item.produto_id);
  });
}

/** O gabinete, na linha do PC; nos outros grupos, todas as peças. */
function namedIds(scene: Scene, groupId: SlotGroupId, ids: readonly string[]): readonly string[] {
  if (groupId !== "pc") return ids;
  const pc = scene.itens.find((item) => item.slot === "pc");
  return pc ? [pc.produto_id] : [];
}

/** Os monitores à mostra: o segundo que não cabe na mesa fica de fora, como na cena. */
function shownMonitorIds(scene: Scene, context: RowContext): string[] {
  const monitors = monitorItems(scene);
  const shown = context.secondMonitorHidden ? monitors.slice(0, 1) : monitors;
  return shown.map((item) => item.produto_id);
}

function rowWarning(
  groupId: SlotGroupId,
  scene: Scene,
  ids: readonly string[],
  context: RowContext,
): string | null {
  if (groupId === "monitor" && context.secondMonitorHidden && monitorItems(scene).length > 1) {
    return SECOND_MONITOR_OUT;
  }
  const missing = context.productsReady && ids.some((id) => context.lookup(id) === undefined);
  return missing ? OUT_OF_CATALOG : null;
}

/**
 * Monitores: "2×" com os dois à mostra, ou as polegadas do único. Extras:
 * quantos dos lugares estão ocupados ("2/3"). Os outros grupos não têm.
 */
function rowMeta(groupId: SlotGroupId, ids: readonly string[], context: RowContext): RowMeta | null {
  if (groupId === "monitor") {
    if (ids.length > 1) {
      return { text: `${ids.length}×`, label: `${ids.length} monitores` };
    }
    const [first] = ids;
    const size = first === undefined ? undefined : context.lookup(first)?.specs.tamanho_pol;
    if (typeof size !== "number" || !(size > 0)) {
      return null;
    }
    const value = inches.format(size);
    return { text: `${value}"`, label: `${value} polegadas` };
  }
  if (groupId === "extras" && ids.length > 0) {
    const max = SLOTS.extra.maxItems;
    return { text: `${ids.length}/${max}`, label: `${ids.length} de ${max} extras` };
  }
  return null;
}

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}
