export const SLOT_IDS = [
  "pc",
  "monitor",
  "teclado",
  "mouse",
  "tapete",
  "cadeira",
  "extra",
] as const;

export type SlotId = (typeof SLOT_IDS)[number];

interface SlotInfo {
  label: string;
  maxItems: number;
}

export const SLOTS: Readonly<Record<SlotId, Readonly<SlotInfo>>> = {
  pc: { label: "PC", maxItems: 1 },
  monitor: { label: "Monitor", maxItems: 2 },
  teclado: { label: "Teclado", maxItems: 1 },
  mouse: { label: "Mouse", maxItems: 1 },
  tapete: { label: "Mousepad ou desk mat", maxItems: 1 },
  cadeira: { label: "Cadeira", maxItems: 1 },
  extra: { label: "Extra", maxItems: 3 },
};

/** Total de itens numa cena: a soma dos limites de todos os slots. */
export const MAX_SCENE_ITEMS = SLOT_IDS.reduce(
  (total, slot) => total + SLOTS[slot].maxItems,
  0,
);

/**
 * Orientação de cada monitor: em retrato, o painel fica de pé (girado 90° em
 * volta do eixo da tela) sobre o mesmo pé.
 */
export const MONITOR_ORIENTATIONS = ["paisagem", "retrato"] as const;

export type MonitorOrientation = (typeof MONITOR_ORIENTATIONS)[number];

/** Ids de armazenamento no `config` do PC. */
export const PC_MAX_STORAGE_DRIVES = 4;

interface SlotGroup {
  id: string;
  label: string;
  slots: readonly SlotId[];
}

/**
 * Os 5 grupos do painel de escolha, na ordem em que aparecem. O marcador de
 * cada grupo aponta os `slots` dele.
 */
export const SLOT_GROUPS = [
  { id: "pc", label: "PC", slots: ["pc"] },
  { id: "monitor", label: "Monitor", slots: ["monitor"] },
  { id: "perifericos", label: "Teclado e mouse", slots: ["teclado", "mouse"] },
  { id: "cadeira", label: "Cadeira", slots: ["cadeira"] },
  { id: "extras", label: "Extras", slots: ["extra"] },
] as const satisfies readonly SlotGroup[];

export type SlotGroupId = (typeof SLOT_GROUPS)[number]["id"];

/**
 * Itens opcionais que o painel do grupo mostra depois dos slots dele, mas que
 * o marcador do grupo não conta: o tapete fica no painel "Teclado e mouse".
 */
export const GROUP_OPTIONAL_SLOTS: Readonly<Partial<Record<SlotGroupId, readonly SlotId[]>>> = {
  perifericos: ["tapete"],
};
