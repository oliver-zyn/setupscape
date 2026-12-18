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
  /** Máximo que o editor põe na cena; nunca passa de `SCENE_SLOT_LIMITS`. */
  maxItems: number;
}

export const SLOTS: Readonly<Record<SlotId, Readonly<SlotInfo>>> = {
  pc: { label: "PC", maxItems: 1 },
  monitor: { label: "Monitor", maxItems: 2 },
  teclado: { label: "Teclado", maxItems: 1 },
  mouse: { label: "Mouse", maxItems: 1 },
  tapete: { label: "Mousepad ou desk mat", maxItems: 1 },
  cadeira: { label: "Cadeira", maxItems: 1 },
  extra: { label: "Extra", maxItems: 12 },
};

/**
 * Itens de cada slot que o schema aceita: os do editor, menos nos extras (16 no
 * schema, vários por superfície; 12 no editor).
 */
export const SCENE_SLOT_LIMITS: Readonly<Record<SlotId, number>> = {
  pc: 1,
  monitor: 2,
  teclado: 1,
  mouse: 1,
  tapete: 1,
  cadeira: 1,
  extra: 16,
};

export const MAX_SCENE_ITEMS = SLOT_IDS.reduce(
  (total, slot) => total + SCENE_SLOT_LIMITS[slot],
  0,
);

/** Em retrato, o painel fica de pé (girado 90° em volta do eixo da tela) sobre o mesmo pé. */
export const MONITOR_ORIENTATIONS = ["paisagem", "retrato"] as const;

export type MonitorOrientation = (typeof MONITOR_ORIENTATIONS)[number];

/** Onde o monitor se apoia; sem o campo, no pé. */
export const MONITOR_STANDS = ["pe", "braco"] as const;

export type MonitorStand = (typeof MONITOR_STANDS)[number];

/** Lado do segundo monitor (`lado`); sem o campo, à direita. O principal nunca tem o campo. */
export const SECOND_MONITOR_SIDES = ["esquerda", "direita"] as const;

export type SecondMonitorSide = (typeof SECOND_MONITOR_SIDES)[number];

/** Papel de parede gerado em código; sem o campo, a tela do GLB de dia e a área de trabalho azul à noite. */
export const MONITOR_WALLPAPERS = ["floresta", "galaxia", "abstrato", "escuro", "jogo"] as const;

export type MonitorWallpaper = (typeof MONITOR_WALLPAPERS)[number];

/** Desenho gerado em código no tapete, na ordem do painel; sem o campo ou com "liso", uma cor só. */
export const DESKMAT_PATTERNS = ["liso", "lua_estrelas", "geometrico"] as const;

export type DeskmatPattern = (typeof DESKMAT_PATTERNS)[number];

/**
 * Superfície de um extra (`superficie`), na ordem em que o marcador "Adicionar extra" as visita. Sem o
 * campo, a padrão do extra (`extraRule` de `edit.ts`).
 */
export const SCENE_SURFACES = ["mesa", "prateleira", "chao", "parede"] as const;

export type SceneSurface = (typeof SCENE_SURFACES)[number];

/**
 * Onde o gabinete fica (`posicao`). Sem o campo, na mesa à direita se couber, senão no chão; a posição na
 * mesa que não cabe não é aplicada até voltar a caber.
 */
export const PC_POSITIONS = ["chao", "mesa_direita", "mesa_esquerda"] as const;

export type PcPosition = (typeof PC_POSITIONS)[number];

export type PcDeskPosition = Exclude<PcPosition, "chao">;

/** Lado do gaveteiro da `desk_120_drawers`; sem o campo, à esquerda, como o modelo. Nas outras mesas não muda nada. */
export const DRAWER_SIDES = ["esquerda", "direita"] as const;

export type DrawerSide = (typeof DRAWER_SIDES)[number];

interface SlotGroup {
  id: string;
  label: string;
  slots: readonly SlotId[];
}

/** Grupos com marcador na cena, na ordem da doca (`EDITOR_GROUPS` junta a mesa e o quarto). */
export const SLOT_GROUPS = [
  { id: "pc", label: "PC", slots: ["pc"] },
  { id: "monitor", label: "Monitor", slots: ["monitor"] },
  { id: "perifericos", label: "Periféricos", slots: ["teclado", "mouse"] },
  { id: "cadeira", label: "Cadeira", slots: ["cadeira"] },
  { id: "extras", label: "Decoração", slots: ["extra"] },
] as const satisfies readonly SlotGroup[];

export type SlotGroupId = (typeof SLOT_GROUPS)[number]["id"];
