import {
  getSlotGroupMarker,
  type MarkerPlacement,
  type Vec3,
} from "@/lib/scene/anchors";
import type { Scene } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import type { ScreenPoint } from "./camera";

/** Acento da paleta do STYLE_KIT: disco ativo e rótulos HTML usam esta cor. */
export const MARKER_ACCENT = "#3d5afe";

interface MarkerStyle {
  label: string;
  /** Rótulo acima de onde o item fica, para os da mesa não se encostarem. */
  labelHeight: number;
}

const MARKER_STYLES: Record<SlotGroupId, MarkerStyle> = {
  pc: { label: "Adicionar PC", labelHeight: 0.3 },
  monitor: { label: "Adicionar monitor", labelHeight: 0.42 },
  perifericos: { label: "Adicionar teclado e mouse", labelHeight: 0.1 },
  cadeira: { label: "Adicionar cadeira", labelHeight: 0.35 },
  extras: { label: "Adicionar extra", labelHeight: 0.2 },
};

export interface SlotMarkerModel {
  groupId: SlotGroupId;
  label: string;
  placement: MarkerPlacement;
  /** Altura da haste, do disco até o rótulo, em metros. */
  labelHeight: number;
  /** Ponta da haste, onde o rótulo se apoia. */
  labelPosition: Vec3;
}

/** Onde cada rótulo aparece no canvas, em pixels. */
export type LabelPoints = Partial<Record<SlotGroupId, ScreenPoint>>;

/** Um marcador por grupo de slots, na ordem do painel. */
export function buildSlotMarkers(scene: Scene): SlotMarkerModel[] {
  return SLOT_GROUPS.map((group) => {
    const { label, labelHeight } = MARKER_STYLES[group.id];
    const placement = getSlotGroupMarker(group, scene);
    const [x, y, z] = placement.position;
    return {
      groupId: group.id,
      label,
      placement,
      labelHeight,
      labelPosition: [x, y + labelHeight, z],
    };
  });
}

/** Quem está em destaque por canal; um canal não apaga o outro. */
export interface MarkerHighlight {
  selected: SlotGroupId | null;
  /** Sob o ponteiro, no disco 3D ou no rótulo. */
  hovered: SlotGroupId | null;
  /** Rótulo com foco visível de teclado (`:focus-visible`). */
  focused: SlotGroupId | null;
}

export function isMarkerActive(
  groupId: SlotGroupId,
  highlight: MarkerHighlight,
): boolean {
  return (
    groupId === highlight.selected ||
    groupId === highlight.hovered ||
    groupId === highlight.focused
  );
}

/** Entrar põe o grupo em destaque; sair só limpa se o destaque ainda era dele. */
export function nextHighlight(
  current: SlotGroupId | null,
  groupId: SlotGroupId,
  entering: boolean,
): SlotGroupId | null {
  if (entering) {
    return groupId;
  }
  return current === groupId ? null : current;
}
