import type { SlotGroupId, SlotId } from "@/lib/scene/slots";

/**
 * Quem abre um seletor na coluna ao lado do painel: só "Adicionar extra" (as
 * outras peças têm as opções no próprio cartão).
 */
export type PickerKey = "extras";

/**
 * O seletor que abre direto com o grupo: pela linha de um grupo vazio e pelo
 * marcador do grupo na cena. Só os extras têm; os outros grupos abrem com os
 * cartões e o "Adicionar" de cada peça.
 */
export const FIRST_PICKER_OF_GROUP: Readonly<Partial<Record<SlotGroupId, PickerKey>>> = {
  extras: "extras",
};

/** O que um clique na cena abre: o grupo no painel e, se houver, o seletor dele. */
export interface PickerTarget {
  group: SlotGroupId;
  key?: PickerKey;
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

/** O marcador de um grupo (o disco ou o rótulo): o grupo e o seletor dele, se houver. */
export function pickerOfGroup(group: SlotGroupId): PickerTarget {
  const key = FIRST_PICKER_OF_GROUP[group];
  return key ? { group, key } : { group };
}

/** Uma peça desenhada na cena: o slot de onde veio. */
export interface ClickedItem {
  slot: SlotId;
}

/**
 * Uma peça clicada na cena: o grupo dela, com as opções da peça no cartão.
 * Nenhum seletor abre (nem o dos extras: a peça clicada já está na cena).
 */
export function pickerOfItem(item: ClickedItem): PickerTarget {
  return { group: GROUP_OF_SLOT[item.slot] };
}
