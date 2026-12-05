import type { ColorableSlotId, PcPartKey } from "@/lib/scene/edit";
import type { MonitorIndex } from "@/lib/scene/monitors";
import type { SlotGroupId, SlotId } from "@/lib/scene/slots";

/** Quem escolhe peça no painel: um slot, um monitor, uma peça do PC ou os extras. */
export type PickerKey =
  | `slot:${ColorableSlotId}`
  | `monitor:${MonitorIndex}`
  | `pc:${PcPartKey | "armazenamento"}`
  | "extras";

/**
 * A primeira escolha de cada grupo: o que abre direto a linha de um grupo
 * vazio e o marcador do grupo na cena.
 */
export const FIRST_PICKER_OF_GROUP: Readonly<Record<SlotGroupId, PickerKey>> = {
  pc: "slot:pc",
  monitor: "monitor:0",
  perifericos: "slot:teclado",
  cadeira: "slot:cadeira",
  extras: "extras",
};

/** Onde o foco vai quando o seletor abre: o campo de busca ou o título dele. */
export type PickerFocus = "busca" | "titulo";

/**
 * O foco do seletor aberto por um clique na cena. No celular (gaveta), vai ao
 * título: o leitor de tela anuncia o seletor e o teclado virtual não sobe
 * cobrindo a cena que a pessoa acabou de tocar. No computador, à busca, como
 * quando o seletor abre pela linha ou pelo cartão do painel.
 */
export function sceneOpenFocus(drawerMode: boolean): PickerFocus {
  return drawerMode ? "titulo" : "busca";
}

/** O seletor que um clique na cena abre, e o grupo que abre com ele no painel. */
export interface PickerTarget {
  group: SlotGroupId;
  key: PickerKey;
}

/** O grupo do painel de cada slot: o tapete mora em "Teclado e mouse". */
const GROUP_OF_SLOT: Readonly<Record<SlotId, SlotGroupId>> = {
  pc: "pc",
  monitor: "monitor",
  teclado: "perifericos",
  mouse: "perifericos",
  tapete: "perifericos",
  cadeira: "cadeira",
  extra: "extras",
};

/** O marcador de um grupo (o disco ou o rótulo): o grupo e a primeira escolha dele. */
export function pickerOfGroup(group: SlotGroupId): PickerTarget {
  return { group, key: FIRST_PICKER_OF_GROUP[group] };
}

/** Uma peça desenhada na cena: o slot de onde veio e a chave da montagem. */
export interface ClickedItem {
  slot: SlotId;
  /** `monitor-1` é o segundo monitor da cena (veja `assembleMonitors`). */
  key: string;
}

/**
 * Uma peça clicada na cena: o grupo dela e o seletor dela. O gabinete (com o
 * que se vê dentro dele) abre o do gabinete, cada monitor o seu, teclado,
 * mouse e tapete os seus, e um extra, o dos extras.
 */
export function pickerOfItem(item: ClickedItem): PickerTarget {
  const group = GROUP_OF_SLOT[item.slot];
  switch (item.slot) {
    case "monitor":
      return { group, key: `monitor:${monitorIndexOf(item.key)}` };
    case "extra":
      return { group, key: "extras" };
    default:
      return { group, key: `slot:${item.slot}` };
  }
}

function monitorIndexOf(key: string): MonitorIndex {
  return key === "monitor-1" ? 1 : 0;
}
