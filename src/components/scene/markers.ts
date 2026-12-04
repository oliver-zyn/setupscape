import {
  EXTRA_SURFACE_ORDER,
  getSlotGroupMarker,
  type AnchorSurface,
  type MarkerPlacement,
  type Vec3,
} from "@/lib/scene/anchors";
import type { AssembledScene } from "@/lib/scene/assembly";
import { SLOT_GROUPS, type SlotGroupId, type SlotId } from "@/lib/scene/slots";
import type { ScreenPoint } from "./camera";

/** Acento da paleta do STYLE_KIT: disco ativo e rótulos HTML usam esta cor. */
export const MARKER_ACCENT = "#3d5afe";

interface MarkerStyle {
  /** Rótulo (e nome acessível) do grupo que ainda aceita peça. */
  add: string;
  /** Nome acessível do grupo preenchido, que mostra só o nome do grupo. */
  change: string;
  /** Rótulo acima de onde o item fica, para os da mesa não se encostarem. */
  labelHeight: number;
}

const MARKER_STYLES: Record<SlotGroupId, MarkerStyle> = {
  // Com o gabinete desenhado, o rótulo sobe acima do topo dele (mesa ou chão).
  pc: { add: "Adicionar PC", change: "Trocar PC", labelHeight: 0.3 },
  // Acima do topo do monitor de 27" (~1,22 m); um monitor maior sobe o rótulo.
  monitor: { add: "Adicionar monitor", change: "Trocar monitor", labelHeight: 0.5 },
  perifericos: {
    add: "Adicionar teclado e mouse",
    change: "Trocar teclado e mouse",
    labelHeight: 0.1,
  },
  cadeira: { add: "Adicionar cadeira", change: "Trocar cadeira", labelHeight: 0.35 },
  extras: { add: "Adicionar extra", change: "Trocar extras", labelHeight: 0.2 },
};

export interface SlotMarkerModel {
  groupId: SlotGroupId;
  /** Texto visível: "Adicionar ..." ou, com o grupo preenchido, o nome dele. */
  label: string;
  /** Nome acessível do rótulo: "Adicionar ..." ou "Trocar ...". */
  actionLabel: string;
  /** Grupo com peça desenhada; nos extras, com as três superfícies ocupadas. */
  filled: boolean;
  placement: MarkerPlacement;
  /** Altura da haste, do disco até o rótulo, em metros. */
  labelHeight: number;
  /** Ponta da haste, onde o rótulo se apoia. */
  labelPosition: Vec3;
}

/** Onde cada rótulo aparece no canvas, em pixels. */
export type LabelPoints = Partial<Record<SlotGroupId, ScreenPoint>>;

/** Folga entre o topo do monitor ou do gabinete desenhado e o rótulo dele. */
const LABEL_CLEARANCE = 0.04;

/** O que a cena montada (`assembleScene`) diz aos marcadores. */
export type MarkerLayout = Pick<
  AssembledScene,
  "items" | "slotAnchors" | "usedExtraSurfaces" | "monitorTop" | "pcTop"
>;

type SlotGroup = (typeof SLOT_GROUPS)[number];

/**
 * Um marcador por grupo de slots, na ordem do painel, apontando onde a peça
 * está ou entraria na cena montada.
 */
export function buildSlotMarkers(layout: MarkerLayout): SlotMarkerModel[] {
  const drawnSlots = new Set<SlotId>(layout.items.map((item) => item.slot));
  return SLOT_GROUPS.map((group) => {
    const style = MARKER_STYLES[group.id];
    const placement = getSlotGroupMarker(group, layout.slotAnchors);
    const filled = isGroupFilled(group, drawnSlots, layout.usedExtraSurfaces);
    const [x, y, z] = placement.position;
    const top = drawnTopOf(group.id, layout);
    const labelHeight =
      top === null ? style.labelHeight : Math.max(style.labelHeight, top + LABEL_CLEARANCE - y);
    return {
      groupId: group.id,
      label: filled ? group.label : style.add,
      actionLabel: filled ? style.change : style.add,
      filled,
      placement,
      labelHeight,
      labelPosition: [x, y + labelHeight, z],
    };
  });
}

/**
 * Topo desenhado que o rótulo do grupo precisa passar para não cobrir a peça:
 * o do monitor e o do gabinete (na mesa ou no chão).
 */
function drawnTopOf(groupId: SlotGroupId, layout: MarkerLayout): number | null {
  if (groupId === "monitor") {
    return layout.monitorTop;
  }
  return groupId === "pc" ? layout.pcTop : null;
}

/**
 * Extras: só sem superfície livre (até lá, o rótulo convida a adicionar).
 * Os outros: com alguma peça do grupo desenhada.
 */
function isGroupFilled(
  group: SlotGroup,
  drawnSlots: ReadonlySet<SlotId>,
  usedExtraSurfaces: ReadonlySet<AnchorSurface>,
): boolean {
  if (group.id === "extras") {
    return EXTRA_SURFACE_ORDER.every((surface) => usedExtraSurfaces.has(surface));
  }
  return group.slots.some((slot) => drawnSlots.has(slot));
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
