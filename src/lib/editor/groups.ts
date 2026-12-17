import type { SlotGroupId, SlotId } from "@/lib/scene/slots";
import type { AccentZone } from "@/store/accent-zone";

/**
 * Os grupos do editor, na ordem de montagem (a mesa primeiro, porque decide o
 * que cabe): a doca, o cartão de cada um e o "Próximo" seguem esta ordem.
 * Cada um acende a zona da sua luz (`data-accent`).
 */
export const EDITOR_GROUPS = [
  { id: "mesa", label: "Mesa", zone: "ambiente" },
  { id: "pc", label: "PC", zone: "pc" },
  { id: "monitor", label: "Monitor", zone: "monitor" },
  { id: "perifericos", label: "Periféricos", zone: "perifericos" },
  { id: "cadeira", label: "Cadeira", zone: "cadeira" },
  { id: "quarto", label: "Quarto", zone: "ambiente" },
  { id: "decoracao", label: "Decoração", zone: "extras" },
] as const satisfies readonly { id: string; label: string; zone: AccentZone }[];

export type EditorGroup = (typeof EDITOR_GROUPS)[number];
export type EditorGroupId = EditorGroup["id"];

export const EDITOR_GROUP_IDS: readonly EditorGroupId[] = EDITOR_GROUPS.map((group) => group.id);

export function isEditorGroupId(value: unknown): value is EditorGroupId {
  return EDITOR_GROUP_IDS.includes(value as EditorGroupId);
}

export function editorGroup(id: EditorGroupId): EditorGroup {
  const group = EDITOR_GROUPS.find((candidate) => candidate.id === id);
  if (!group) throw new Error(`grupo desconhecido: ${id}`);
  return group;
}

/** O grupo que vem depois, para o "Próximo: <grupo>"; no último, nenhum. */
export function nextGroup(id: EditorGroupId): EditorGroup | null {
  const index = EDITOR_GROUP_IDS.indexOf(id);
  return EDITOR_GROUPS[index + 1] ?? null;
}

/** A zona que o editor acende: a do grupo aberto, ou o neutro sem nenhum. */
export function zoneOfEditorGroup(id: EditorGroupId | null): AccentZone {
  return id === null ? "neutro" : editorGroup(id).zone;
}

/** O grupo do editor de cada marcador da cena (os extras ficam na Decoração). */
export function groupOfMarker(group: SlotGroupId): EditorGroupId {
  return group === "extras" ? "decoracao" : group;
}

/** O marcador da cena de cada grupo do editor; a mesa e o quarto não têm. */
export function markerOfGroup(id: EditorGroupId | null): SlotGroupId | null {
  if (id === "decoracao") return "extras";
  if (id === "mesa" || id === "quarto" || id === null) return null;
  return id;
}

/** O grupo do editor que mostra uma peça da cena (clicar nela abre o cartão dele). */
export function groupOfSlot(slot: SlotId): EditorGroupId {
  switch (slot) {
    case "pc":
    case "monitor":
    case "cadeira":
      return slot;
    case "teclado":
    case "mouse":
    case "tapete":
      return "perifericos";
    case "extra":
      return "decoracao";
  }
}
