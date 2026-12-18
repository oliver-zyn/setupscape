import { describeItem, describeMonitor } from "@/lib/pieces/describe";
import {
  getSlotGroupMarker,
  type MarkerPlacement,
  type Vec3,
} from "@/lib/scene/anchors";
import {
  localBoxOf,
  shownMonitors,
  type AssembledItem,
  type AssembledScene,
} from "@/lib/scene/assembly";
import { monitorLines } from "@/lib/scene/monitors";
import type { Scene } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId, type SlotId } from "@/lib/scene/slots";
import type { ScreenPoint } from "./camera";

/** Acento da paleta de docs/MODELOS_3D.md: disco ativo e rótulos HTML usam esta cor. */
export const MARKER_ACCENT = "#3d5afe";

interface MarkerStyle {
  /** Rótulo (e nome acessível) do grupo que ainda aceita peça. */
  add: string;
  /** Altura padrão do rótulo acima do encaixe, para os da mesa não se encostarem. */
  labelHeight: number;
}

const MARKER_STYLES: Record<SlotGroupId, MarkerStyle> = {
  pc: { add: "Adicionar PC", labelHeight: 0.3 },
  // Acima do topo do monitor de 27" (~1,22 m); um monitor maior sobe o rótulo.
  monitor: { add: "Adicionar monitor", labelHeight: 0.5 },
  perifericos: { add: "Adicionar periféricos", labelHeight: 0.1 },
  cadeira: { add: "Adicionar cadeira", labelHeight: 0.35 },
  extras: { add: "Adicionar decoração", labelHeight: 0.2 },
};

/** Todos os textos que um rótulo pode mostrar, para medir uma vez só. */
export const MARKER_TEXTS: readonly string[] = SLOT_GROUPS.flatMap((group) => [
  MARKER_STYLES[group.id].add,
  group.label,
]);

/** Caixa alinhada aos eixos que envolve uma peça desenhada, em metros. */
export interface Box3D {
  min: Vec3;
  max: Vec3;
}

export interface SlotMarkerModel {
  groupId: SlotGroupId;
  /** Nome do grupo no editor ("Monitor", "Periféricos"). */
  groupLabel: string;
  /** Texto visível: "Adicionar ..." ou, com o grupo preenchido, o nome dele. */
  label: string;
  /** Grupo com peça desenhada; nos extras, com as três superfícies ocupadas. */
  filled: boolean;
  placement: MarkerPlacement;
  /** Ponto preferido do rótulo: acima do encaixe e do topo da peça. */
  labelPosition: Vec3;
  /** Peças que o marcador aponta: o rótulo nunca cobre a silhueta delas. */
  ownBoxes: readonly Box3D[];
  /** Todas as peças desenhadas do grupo: os outros rótulos desviam delas. */
  itemBoxes: readonly Box3D[];
}

/** Retângulo em pixels do canvas, a partir do canto superior esquerdo. */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Um marcador projetado no quadro atual, em pixels do canvas. */
export interface MarkerProjection {
  /** O encaixe (o disco do grupo vazio). */
  base: ScreenPoint;
  /** Ponto preferido do rótulo (`labelPosition`). */
  label: ScreenPoint;
  /** Silhueta das peças que o marcador aponta (caixa na tela); `null` sem peça. */
  own: ScreenRect | null;
  /** Caixa na tela de cada peça desenhada do grupo. */
  items: readonly ScreenRect[];
}

/** Onde cada marcador cai no canvas, em pixels. */
export type MarkerProjections = Partial<Record<SlotGroupId, MarkerProjection>>;

/** Folga entre o topo da peça desenhada e o ponto preferido do rótulo. */
const LABEL_CLEARANCE = 0.04;

/** Extra a até esta distância do encaixe do marcador é a peça que ele aponta. */
const EXTRA_OWN_RADIUS = 0.35;

/** O que a cena montada (`assembleScene`) diz aos marcadores. */
export type MarkerLayout = Pick<AssembledScene, "items" | "slotAnchors" | "extrasFull">;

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
    const filled = isGroupFilled(group, drawnSlots, layout.extrasFull);
    const groupItems = itemsOf(group, layout.items);
    const ownBoxes = filled ? ownItemsOf(group, groupItems, placement).flatMap(itemBoxes) : [];
    const [x, y, z] = placement.position;
    // Acima do topo desenhado (o monitor maior sobe o rótulo), nunca abaixo da altura padrão.
    const top = Math.max(y + style.labelHeight, ...ownBoxes.map((box) => box.max[1] + LABEL_CLEARANCE));
    return {
      groupId: group.id,
      groupLabel: group.label,
      label: filled ? group.label : style.add,
      filled,
      placement,
      labelPosition: [x, top, z],
      ownBoxes,
      itemBoxes: groupItems.flatMap(itemBoxes),
    };
  });
}

function itemsOf(group: SlotGroup, items: readonly AssembledItem[]): AssembledItem[] {
  const slots: readonly SlotId[] = group.slots;
  return items.filter((item) => slots.includes(item.slot));
}

/**
 * As peças que o marcador do grupo preenchido aponta: todas, menos nos
 * extras, que ficam em superfícies diferentes; ali, a do encaixe do marcador.
 */
function ownItemsOf(
  group: SlotGroup,
  items: readonly AssembledItem[],
  placement: MarkerPlacement,
): readonly AssembledItem[] {
  if (group.id !== "extras") {
    return items;
  }
  const near = items.filter(
    (item) => distance(item.position, placement.position) <= EXTRA_OWN_RADIUS,
  );
  return near.length > 0 ? near : items;
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Cadeira com modelo, em frações das medidas dela: a caixa fica 10% da
 * profundidade para trás da origem (o eixo do pistão), o assento e os braços
 * vão até 55% da altura e, acima disso, só o encosto, no terço de trás. Duas
 * caixas no lugar de uma: a de cima não cobre o vão vazio sobre o assento.
 */
const CHAIR_SHAPE = { backOffset: 0.1, seatTop: 0.55, backrestDepth: 0.3 } as const;

/**
 * Caixas que envolvem a peça na cena: as medidas já escaladas, a partir da
 * origem (centro da base) e giradas em Y. A cadeira com modelo vira duas
 * (`CHAIR_SHAPE`); as outras peças, uma.
 */
export function itemBoxes(item: AssembledItem): Box3D[] {
  const { body } = item;
  const {
    center: [cx, cy, cz],
    size: [width, height, depth],
  } = localBoxOf(body);
  const halfWidth = width / 2;
  if (body.kind === "model" && body.model.category === "chair") {
    const back = -depth / 2 - CHAIR_SHAPE.backOffset * depth;
    const seatTop = CHAIR_SHAPE.seatTop * height;
    return [
      placedBox(item, [-halfWidth, 0, back], [halfWidth, seatTop, back + depth]),
      placedBox(item, [-halfWidth, seatTop, back], [halfWidth, height, back + CHAIR_SHAPE.backrestDepth * depth]),
    ];
  }
  return [
    placedBox(
      item,
      [cx - halfWidth, cy - height / 2, cz - depth / 2],
      [cx + halfWidth, cy + height / 2, cz + depth / 2],
    ),
  ];
}

/** Caixa no sistema da peça (`min`, `max`) levada à cena: girada em Y e na posição dela. */
function placedBox(item: AssembledItem, min: Vec3, max: Vec3): Box3D {
  const angle = item.rotationY;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const center = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2] as const;
  const half = [(max[0] - min[0]) / 2, (max[2] - min[2]) / 2] as const;
  const halfX = Math.abs(cos) * half[0] + Math.abs(sin) * half[1];
  const halfZ = Math.abs(sin) * half[0] + Math.abs(cos) * half[1];
  const [x, y, z] = item.position;
  const cx = x + center[0] * cos + center[1] * sin;
  const cz = z - center[0] * sin + center[1] * cos;
  return {
    min: [cx - halfX, y + min[1], cz - halfZ],
    max: [cx + halfX, y + max[1], cz + halfZ],
  };
}

/**
 * Extras: só sem encaixe livre (até lá, o rótulo convida a adicionar).
 * Os outros: com alguma peça do grupo desenhada.
 */
function isGroupFilled(group: SlotGroup, drawnSlots: ReadonlySet<SlotId>, extrasFull: boolean): boolean {
  if (group.id === "extras") {
    return extrasFull;
  }
  return group.slots.some((slot) => drawnSlots.has(slot));
}

/**
 * Nomes das peças do grupo na cena, na ordem da cena, em português ("Teclado
 * 65% preto"); "2× ..." em dois monitores iguais (em qualquer orientação), um
 * nome por monitor nos diferentes, e o que não coube na mesa fica de fora,
 * como na cena.
 */
export function groupPieceNames(groupId: SlotGroupId, scene: Scene): string[] {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === groupId);
  const slots: readonly SlotId[] = group?.slots ?? [];
  const firstMonitor = scene.itens.find((item) => item.slot === "monitor");
  return scene.itens.flatMap((item) => {
    if (!slots.includes(item.slot)) {
      return [];
    }
    if (item.slot === "monitor") {
      return item === firstMonitor ? monitorNames(scene) : [];
    }
    return [describeItem(item).name];
  });
}

function monitorNames(scene: Scene): string[] {
  const lines = monitorLines(shownMonitors(scene), { byOrientation: false });
  return lines.flatMap(({ item, quantity, shown }) => {
    if (!shown) {
      return [];
    }
    const { name } = describeMonitor(item);
    return [quantity > 1 ? `${quantity}× ${name}` : name];
  });
}

/**
 * Nome acessível completo do marcador, mesmo com a etiqueta recolhida:
 * "Cadeira: Cadeira gamer vermelha" no grupo preenchido, "Adicionar
 * monitor" no vazio e "Adicionar decoração (Decoração: ...)" com parte dos extras
 * na cena.
 * Sempre começa pelo texto visível.
 */
export function markerAccessibleName(
  marker: Pick<SlotMarkerModel, "label" | "groupLabel" | "filled">,
  pieceNames: readonly string[],
): string {
  if (pieceNames.length === 0) {
    return marker.label;
  }
  const contents = `${marker.groupLabel}: ${pieceNames.join(", ")}`;
  return marker.filled ? contents : `${marker.label} (${contents})`;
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

/** Entrar põe o grupo (ou a peça) em destaque; sair só limpa se o destaque ainda era dele. */
export function nextHighlight<Id extends string>(
  current: Id | null,
  id: Id,
  entering: boolean,
): Id | null {
  if (entering) {
    return id;
  }
  return current === id ? null : current;
}

/** O que decide quais marcadores aparecem no editor. */
export interface MarkerShowing {
  /** A cena não tem nenhuma peça: todos aparecem, para dar o rumo. */
  empty: boolean;
  /** O grupo da peça sob o ponteiro (ou que acabou de sair dela). */
  piece: SlotGroupId | null;
  /** Marcador sob o ponteiro ou com foco: fica enquanto a pessoa está nele. */
  hovered: SlotGroupId | null;
  focused: SlotGroupId | null;
}

/**
 * Os marcadores à mostra: todos com a cena vazia; com peças, só o do grupo
 * da peça sob o ponteiro, e o que está sob o ponteiro ou com foco (o rótulo
 * não some no caminho da peça até ele). O resto do caminho é a doca.
 */
export function shownMarkers<Marker extends Pick<SlotMarkerModel, "groupId">>(
  markers: readonly Marker[],
  showing: MarkerShowing,
): readonly Marker[] {
  if (showing.empty) return markers;
  return markers.filter(
    ({ groupId }) =>
      groupId === showing.piece || groupId === showing.hovered || groupId === showing.focused,
  );
}
