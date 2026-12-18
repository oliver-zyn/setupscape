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
  /**
   * Quantos itens do slot o editor (o painel e `edit.ts`) põe na cena. Nunca
   * passa do limite do schema (`SCENE_SLOT_LIMITS`).
   */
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
 * Quantos itens de cada slot a cena da versão atual aceita ao ler e gravar.
 * São os limites do editor (`SLOTS[slot].maxItems`), menos nos extras: o
 * schema aceita até 16, vários por superfície (`superficie` no item), e o
 * editor põe até 12.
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

/** Total de itens numa cena da versão atual: a soma dos limites do schema. */
export const MAX_SCENE_ITEMS = SLOT_IDS.reduce(
  (total, slot) => total + SCENE_SLOT_LIMITS[slot],
  0,
);

/**
 * Orientação de cada monitor: em retrato, o painel fica de pé (girado 90° em
 * volta do eixo da tela) sobre o mesmo pé.
 */
export const MONITOR_ORIENTATIONS = ["paisagem", "retrato"] as const;

export type MonitorOrientation = (typeof MONITOR_ORIENTATIONS)[number];

/** Onde o monitor se apoia: no pé (o padrão, sem o campo) ou num braço. */
export const MONITOR_STANDS = ["pe", "braco"] as const;

export type MonitorStand = (typeof MONITOR_STANDS)[number];

/**
 * De que lado do principal fica o segundo monitor (`lado` do segundo). Sem o
 * campo, à direita; o principal nunca tem o campo.
 */
export const SECOND_MONITOR_SIDES = ["esquerda", "direita"] as const;

export type SecondMonitorSide = (typeof SECOND_MONITOR_SIDES)[number];

/**
 * Papel de parede gerado em código na tela de cada monitor. Sem o campo, a
 * tela de sempre (a emissão do GLB de dia, a área de trabalho azul à noite).
 */
export const MONITOR_WALLPAPERS = ["floresta", "galaxia", "abstrato", "escuro", "jogo"] as const;

export type MonitorWallpaper = (typeof MONITOR_WALLPAPERS)[number];

/**
 * Desenho gerado em código na face de cima do tapete (desk mat ou mousepad),
 * na ordem do painel. Sem o campo, ou com "liso", o tapete de sempre, numa cor só.
 */
export const DESKMAT_PATTERNS = ["liso", "lua_estrelas", "geometrico"] as const;

export type DeskmatPattern = (typeof DESKMAT_PATTERNS)[number];

/**
 * Superfície gravada num extra (`superficie`), na ordem em que o marcador
 * "Adicionar extra" as visita. Sem o campo, vale a padrão do extra
 * (`extraRule` de `edit.ts`).
 */
export const SCENE_SURFACES = ["mesa", "prateleira", "chao", "parede"] as const;

export type SceneSurface = (typeof SCENE_SURFACES)[number];

/**
 * Onde o gabinete fica (`posicao` do PC). Sem o campo, o automático: na mesa,
 * à direita, se couber; senão no chão. A posição na mesa que não cabe na cena
 * não é aplicada (o gabinete fica no automático até voltar a caber).
 */
export const PC_POSITIONS = ["chao", "mesa_direita", "mesa_esquerda"] as const;

export type PcPosition = (typeof PC_POSITIONS)[number];

/** As posições do gabinete sobre o tampo. */
export type PcDeskPosition = Exclude<PcPosition, "chao">;

/**
 * Lado do gaveteiro da `desk_120_drawers` (`gaveteiro` da mesa). Sem o campo,
 * à esquerda, como o modelo; nas outras mesas o campo não muda nada.
 */
export const DRAWER_SIDES = ["esquerda", "direita"] as const;

export type DrawerSide = (typeof DRAWER_SIDES)[number];

interface SlotGroup {
  id: string;
  label: string;
  slots: readonly SlotId[];
}

/**
 * Os 5 grupos de peças que têm marcador na cena, na ordem da doca do editor
 * (`EDITOR_GROUPS`, que junta a mesa e o quarto). O marcador de cada grupo
 * aponta os `slots` dele; os extras ficam no grupo Decoração.
 */
export const SLOT_GROUPS = [
  { id: "pc", label: "PC", slots: ["pc"] },
  { id: "monitor", label: "Monitor", slots: ["monitor"] },
  { id: "perifericos", label: "Periféricos", slots: ["teclado", "mouse"] },
  { id: "cadeira", label: "Cadeira", slots: ["cadeira"] },
  { id: "extras", label: "Decoração", slots: ["extra"] },
] as const satisfies readonly SlotGroup[];

export type SlotGroupId = (typeof SLOT_GROUPS)[number]["id"];

/**
 * Itens opcionais que o painel do grupo mostra depois dos slots dele, mas que
 * o marcador do grupo não conta: o tapete fica no grupo "Periféricos".
 */
export const GROUP_OPTIONAL_SLOTS: Readonly<Partial<Record<SlotGroupId, readonly SlotId[]>>> = {
  perifericos: ["tapete"],
};
