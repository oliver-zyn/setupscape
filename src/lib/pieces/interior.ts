import { CASE_INTERIOR, type BoardSize, type RadiatorModelId } from "@/lib/models/interior-models";
import type { CaseModelId } from "@/lib/models/case-models";
import { CASE_SOCKETS } from "@/lib/models/interior-sockets";
import type { ItemOf } from "@/lib/scene/schema";
import { caseModelOfShape, DEFAULT_CASE_FANS, GPU_DEFAULT_COLOR, GPU_MODELS, type GpuFanCount } from "./options";

/*
 * O interior do PC pelas opções (tarefa 013): o que cada peça de dentro
 * oferece, o que cabe em cada gabinete (`CASE_INTERIOR` e os encaixes dos
 * GLBs), o padrão de cada escolha e o motivo do que não cabe. A cena grava só
 * o que a pessoa mudou (`interior` e `placa_de_video` do PC); o resto é o
 * padrão do gabinete. O que a cena pede e o gabinete não tem (vindo de fora,
 * ou de outro gabinete) cai no mais próximo que cabe, sem erro. Sem Zod:
 * entra no navegador.
 */

const BLACK = "#1e1f24";
const WHITE = "#f1f1f1";

export { BOARD_SIZES, type BoardSize } from "@/lib/models/interior-models";

export const BOARD_SIZE_LABELS: Readonly<Record<BoardSize, string>> = {
  atx: "ATX",
  matx: "Micro-ATX",
  itx: "Mini-ITX",
};

/** As duas cores da placa-mãe: o `paint_main` preto ou branco. */
export const BOARD_COLORS = ["preta", "branca"] as const;
export type BoardColor = (typeof BOARD_COLORS)[number];
export const BOARD_COLOR_HEX: Readonly<Record<BoardColor, string>> = { preta: BLACK, branca: WHITE };
export const BOARD_COLOR_LABELS: Readonly<Record<BoardColor, string>> = { preta: "Preta", branca: "Branca" };

/** A cor da placa na cena: a branca só com a cor dela; qualquer outra vale como a preta. */
export function boardColorOf(cor: string | undefined): BoardColor {
  return cor?.toLowerCase() === WHITE ? "branca" : "preta";
}

export const COOLER_TYPES = ["torre", "torre_dupla", "baixo", "water_cooler"] as const;
export type CoolerType = (typeof COOLER_TYPES)[number];
export const COOLER_TYPE_LABELS: Readonly<Record<CoolerType, string>> = {
  torre: "Torre",
  torre_dupla: "Torre dupla",
  baixo: "Baixo",
  water_cooler: "Water cooler",
};

/** Os modelos do cooler a ar e da bomba do water cooler, no `socket_cpu` da placa. */
export const COOLER_MODELS: Readonly<Record<CoolerType, "cooler_tower" | "cooler_tower_dual" | "cooler_low" | "aio_pump">> = {
  torre: "cooler_tower",
  torre_dupla: "cooler_tower_dual",
  baixo: "cooler_low",
  water_cooler: "aio_pump",
};

/** Radiador do water cooler em milímetros: 120, 240 ou 360 (1 a 3 ventoinhas). */
export const RADIATOR_SIZES = [120, 240, 360] as const;
export type RadiatorSize = (typeof RADIATOR_SIZES)[number];
export const RADIATOR_MODELS: Readonly<Record<RadiatorSize, RadiatorModelId>> = {
  120: "aio_rad_120",
  240: "aio_rad_240",
  360: "aio_rad_360",
};

export const RADIATOR_PLACES = ["teto", "frente"] as const;
export type RadiatorPlace = (typeof RADIATOR_PLACES)[number];
export const RADIATOR_PLACE_LABELS: Readonly<Record<RadiatorPlace, string>> = { teto: "Teto", frente: "Frente" };

/** A face da bomba: o anel aceso ou a tela (`part_pump_ring` e `part_pump_screen`). */
export const PUMP_FACES = ["anel", "tela"] as const;
export type PumpFace = (typeof PUMP_FACES)[number];
export const PUMP_FACE_LABELS: Readonly<Record<PumpFace, string>> = { anel: "Anel", tela: "Tela" };

export const RAM_COUNTS = [2, 4] as const;
export type RamCount = (typeof RAM_COUNTS)[number];

/** Onde ficam as ventoinhas do gabinete, na ordem do painel. */
export const FAN_PLACES = ["frente", "topo", "traseira", "piso"] as const;
export type FanPlace = (typeof FAN_PLACES)[number];
export const FAN_PLACE_LABELS: Readonly<Record<FanPlace, string>> = {
  frente: "Frente",
  topo: "Topo",
  traseira: "Traseira",
  piso: "Piso",
};
/** Até 3 por lugar (a traseira tem 1). */
export const FAN_COUNTS = [0, 1, 2, 3] as const;
export type FanCount = (typeof FAN_COUNTS)[number];

const FAN_SOCKET_PREFIX: Readonly<Record<FanPlace, string>> = {
  frente: "socket_fan_front_",
  topo: "socket_fan_top_",
  traseira: "socket_fan_rear",
  piso: "socket_fan_bottom_",
};

/** A GPU no slot da placa ou na vertical, no suporte (`gpu_riser`). */
export const GPU_MOUNTS = ["slot", "vertical"] as const;
export type GpuMount = (typeof GPU_MOUNTS)[number];
export const GPU_MOUNT_LABELS: Readonly<Record<GpuMount, string>> = { slot: "No slot", vertical: "Na vertical" };

/** O tipo da placa de vídeo no painel: pelas ventoinhas, ou a de turbina (estilo antigo). */
export const GPU_KINDS = ["1", "2", "3", "turbina"] as const;
export type GpuKind = (typeof GPU_KINDS)[number];
export const GPU_KIND_LABELS: Readonly<Record<GpuKind, string>> = {
  "1": "1 ventoinha",
  "2": "2 ventoinhas",
  "3": "3 ventoinhas",
  turbina: "Turbina",
};

/** Cores padrão das peças de dentro (o `paint_main` de cada uma sem escolha). */
export const INTERIOR_DEFAULT_COLORS = {
  board: BLACK,
  cooler: BLACK,
  ram: BLACK,
  psu: BLACK,
  fans: BLACK,
  cables: WHITE,
} as const;

/**
 * As ventoinhas que o gabinete já mostra de longe (`part_fan_N`, contadas
 * por `ventoinhas` do PC): no lugar delas, o interior usa o mesmo número.
 */
const PART_FAN_PLACE: Readonly<Partial<Record<CaseModelId, FanPlace>>> = {
  case_mid_glass: "frente",
  case_full: "frente",
  case_panoramic: "piso",
};

type PcItem = ItemOf<"pc">;
type StoredGpu = NonNullable<PcItem["placa_de_video"]>;

/** O que o gabinete do PC aceita por dentro (os lugares e os encaixes do GLB). */
export interface CaseInteriorRules {
  caseId: CaseModelId;
  boards: readonly BoardSize[];
  psu: "psu_atx" | "psu_sfx" | null;
  tower: boolean;
  verticalGpu: boolean;
  /** Maior radiador de cada lugar, em mm; sem o lugar, ausente. */
  radiators: Readonly<Partial<Record<RadiatorPlace, RadiatorSize>>>;
  /** Encaixes de ventoinha de cada lugar, na ordem em que enchem (só os lugares que o gabinete tem). */
  fanSockets: Readonly<Partial<Record<FanPlace, readonly string[]>>>;
  /** Lado das ventoinhas de cada lugar (0,14 só na frente do full). */
  fanSize: Readonly<Partial<Record<FanPlace, 0.12 | 0.14>>>;
  /** O lugar das ventoinhas que o gabinete já mostra de longe (`ventoinhas` do PC). */
  partFanPlace: FanPlace | null;
}

const RADIATOR_SIZE_OF_FANS = { 1: 120, 2: 240, 3: 360 } as const;

/** As regras do interior pelo gabinete do PC (tamanho e estilo). */
export function interiorRules(pc: Pick<PcItem, "tamanho" | "estilo">): CaseInteriorRules {
  const caseId = caseModelOfShape(pc);
  const rules = CASE_INTERIOR[caseId];
  const sockets = Object.keys(CASE_SOCKETS[caseId]).sort();
  const fanSockets: Partial<Record<FanPlace, string[]>> = {};
  for (const place of FAN_PLACES) {
    const prefix = FAN_SOCKET_PREFIX[place];
    const found = sockets.filter((name) => (place === "traseira" ? name === prefix : name.startsWith(prefix)));
    if (found.length > 0) fanSockets[place] = found;
  }
  const radiators: Partial<Record<RadiatorPlace, RadiatorSize>> = {};
  if (rules.radiatorTop > 0) radiators.teto = RADIATOR_SIZE_OF_FANS[rules.radiatorTop as 1 | 2 | 3];
  if (rules.radiatorFront > 0) radiators.frente = RADIATOR_SIZE_OF_FANS[rules.radiatorFront as 1 | 2 | 3];
  const fanSize: Partial<Record<FanPlace, 0.12 | 0.14>> = {};
  for (const place of Object.keys(fanSockets) as FanPlace[]) {
    fanSize[place] = place === "frente" ? rules.frontFan : 0.12;
  }
  return {
    caseId,
    boards: rules.boards,
    psu: rules.psu,
    tower: rules.tower,
    verticalGpu: rules.verticalGpu,
    radiators,
    fanSockets,
    fanSize,
    partFanPlace: PART_FAN_PLACE[caseId] ?? null,
  };
}

/** O water cooler resolvido: o radiador (tamanho e lugar) e a face da bomba. */
export interface ResolvedWaterCooler {
  size: RadiatorSize;
  place: RadiatorPlace;
}

/** O interior que a cena desenha: o que a pessoa escolheu, ou o padrão, dentro do que cabe. */
export interface ResolvedInterior {
  rules: CaseInteriorRules;
  board: { size: BoardSize; color: string };
  cooler: { type: CoolerType; color: string; rgb: boolean; pump: PumpFace; radiator: ResolvedWaterCooler | null };
  ram: { count: RamCount; slots: readonly number[]; rgb: boolean; color: string };
  gpu: ResolvedGpu | null;
  psu: { model: "psu_atx" | "psu_sfx"; color: string } | null;
  fans: { sockets: Readonly<Record<FanPlace, readonly string[]>>; rgb: boolean; color: string };
  cables: { color: string } | null;
}

export interface ResolvedGpu {
  modelId: "gpu_1fan" | "gpu_2fan" | "gpu_3fan" | "gpu_blower";
  color: string;
  rgb: boolean;
  vertical: boolean;
}

/** O tipo da placa de vídeo da cena: a turbina, ou o número de ventoinhas. */
export function gpuKindOf(gpu: Pick<StoredGpu, "ventoinhas" | "turbina">): GpuKind {
  return gpu.turbina ? "turbina" : (String(gpu.ventoinhas) as GpuKind);
}

/** O modelo da placa de vídeo: o de turbina, ou o das ventoinhas. */
export function gpuModelOf(gpu: Pick<StoredGpu, "ventoinhas" | "turbina">): ResolvedGpu["modelId"] {
  return gpu.turbina ? "gpu_blower" : GPU_MODELS[gpu.ventoinhas as GpuFanCount];
}

/** A placa: a escolhida se cabe; senão a maior que cabe. */
function resolveBoardSize(pc: PcItem, rules: CaseInteriorRules): BoardSize {
  const asked = pc.interior?.placa_mae?.tamanho;
  return asked !== undefined && rules.boards.includes(asked) ? asked : (rules.boards[0] ?? "itx");
}

/** O cooler padrão do gabinete: a torre, onde cabe; senão o baixo. */
export function defaultCoolerType(rules: CaseInteriorRules): CoolerType {
  return rules.tower ? "torre" : "baixo";
}

/** Por que o tipo de cooler não cabe no gabinete; `null` se cabe. */
export function coolerTypeBlocker(type: CoolerType, rules: CaseInteriorRules): string | null {
  if ((type === "torre" || type === "torre_dupla") && !rules.tower) {
    return "Só o cooler baixo cabe neste gabinete.";
  }
  if (type === "water_cooler" && Object.keys(rules.radiators).length === 0) {
    return "Este gabinete não tem lugar para o radiador do water cooler.";
  }
  return null;
}

/** O lugar padrão do radiador: o teto, onde há; senão a frente. */
function defaultRadiatorPlace(rules: CaseInteriorRules): RadiatorPlace | null {
  return rules.radiators.teto !== undefined ? "teto" : rules.radiators.frente !== undefined ? "frente" : null;
}

const PLACE_PHRASES: Readonly<Record<RadiatorPlace, string>> = { teto: "no teto", frente: "na frente" };

/** Por que o radiador não cabe no lugar (ou o lugar não existe); `null` se cabe. */
export function radiatorBlocker(place: RadiatorPlace, size: RadiatorSize | null, rules: CaseInteriorRules): string | null {
  const max = rules.radiators[place];
  if (max === undefined) return `Este gabinete não tem lugar para radiador ${PLACE_PHRASES[place]}.`;
  if (size !== null && size > max) return `${capitalize(PLACE_PHRASES[place])}, cabe até o radiador de ${max} mm.`;
  return null;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function resolveCooler(pc: PcItem, rules: CaseInteriorRules): ResolvedInterior["cooler"] {
  const stored = pc.interior?.cooler;
  const asked = stored?.tipo;
  const type = asked !== undefined && coolerTypeBlocker(asked, rules) === null ? asked : defaultCoolerType(rules);
  let radiator: ResolvedWaterCooler | null = null;
  if (type === "water_cooler") {
    const askedPlace = stored?.lugar;
    const place =
      askedPlace !== undefined && rules.radiators[askedPlace] !== undefined ? askedPlace : defaultRadiatorPlace(rules);
    if (place !== null) {
      const max = rules.radiators[place] as RadiatorSize;
      const askedSize = stored?.radiador;
      radiator = { place, size: askedSize !== undefined && askedSize <= max ? askedSize : max };
    }
  }
  return {
    type,
    color: stored?.cor ?? INTERIOR_DEFAULT_COLORS.cooler,
    rgb: stored?.rgb !== false,
    pump: stored?.bomba ?? "anel",
    radiator,
  };
}

/** Slots de memória que a placa usa: 2 pentes nos slots 2 e 4 (os do par), 4 em todos; a ITX tem 2. */
export function ramSlotsOf(size: BoardSize, count: RamCount): readonly number[] {
  if (size === "itx") return [1, 2];
  return count === 4 ? [1, 2, 3, 4] : [2, 4];
}

/** Os pentes que a placa aceita: 4 só nas de 4 slots. */
export function ramCountBlocker(count: RamCount, board: BoardSize): string | null {
  return count === 4 && board === "itx" ? "A placa Mini-ITX tem só 2 slots de memória." : null;
}

/** Os encaixes de ventoinha que o radiador ocupa (todos os do lugar dele, mais os bloqueados na frente do mini). */
function blockedFanSockets(rules: CaseInteriorRules, radiator: ResolvedWaterCooler | null): ReadonlySet<string> {
  if (radiator === null) return new Set();
  if (radiator.place === "teto") return new Set(rules.fanSockets.topo ?? []);
  return new Set([...(rules.fanSockets.frente ?? []), ...CASE_INTERIOR[rules.caseId].radiatorFrontBlocks]);
}

/** Encaixes livres de cada lugar (sem os que o radiador ocupa), na ordem em que enchem. */
export function freeFanSockets(
  rules: CaseInteriorRules,
  radiator: ResolvedWaterCooler | null,
): Readonly<Record<FanPlace, readonly string[]>> {
  const blocked = blockedFanSockets(rules, radiator);
  const free = {} as Record<FanPlace, readonly string[]>;
  for (const place of FAN_PLACES) {
    free[place] = (rules.fanSockets[place] ?? []).filter((socket) => !blocked.has(socket));
  }
  return free;
}

/** Quantas ventoinhas a cena pede num lugar: as `part_fan_N` pelo PC, as outras pelo interior; sem escolha, todas. */
function askedFans(pc: PcItem, rules: CaseInteriorRules, place: FanPlace): number | undefined {
  if (place === rules.partFanPlace) return pc.ventoinhas ?? DEFAULT_CASE_FANS;
  return pc.interior?.ventoinhas?.[place];
}

/** Por que não cabem `count` ventoinhas no lugar; `null` se cabem. */
export function fanCountBlocker(
  place: FanPlace,
  count: number,
  rules: CaseInteriorRules,
  radiator: ResolvedWaterCooler | null,
): string | null {
  const all = rules.fanSockets[place]?.length ?? 0;
  const free = freeFanSockets(rules, radiator)[place].length;
  if (count <= free) return null;
  if (count <= all) return `O radiador do water cooler ocupa ${place === "frente" ? "a frente" : "o topo"}.`;
  return all === 0 ? "Este gabinete não tem ventoinhas aqui." : `Cabem até ${all} aqui.`;
}

function resolveGpu(gpu: StoredGpu | undefined, rules: CaseInteriorRules): ResolvedGpu | null {
  if (!gpu) return null;
  return {
    modelId: gpuModelOf(gpu),
    color: gpu.cor ?? GPU_DEFAULT_COLOR,
    rgb: gpu.rgb !== false,
    vertical: gpu.montagem === "vertical" && rules.verticalGpu,
  };
}

/** A GPU na vertical: só nos gabinetes com o suporte. */
export function gpuMountBlocker(mount: GpuMount, rules: CaseInteriorRules): string | null {
  return mount === "vertical" && !rules.verticalGpu ? "Este gabinete não tem suporte para a placa de vídeo na vertical." : null;
}

/** O interior do PC, com os padrões do gabinete e só o que cabe nele. */
export function resolveInterior(pc: PcItem): ResolvedInterior {
  const rules = interiorRules(pc);
  const stored = pc.interior;
  const boardSize = resolveBoardSize(pc, rules);
  const cooler = resolveCooler(pc, rules);
  const askedCount = stored?.memoria?.pentes;
  const ramCount: RamCount = askedCount !== undefined && ramCountBlocker(askedCount, boardSize) === null ? askedCount : 2;
  const free = freeFanSockets(rules, cooler.radiator);
  const fanSockets = {} as Record<FanPlace, readonly string[]>;
  for (const place of FAN_PLACES) {
    const asked = askedFans(pc, rules, place);
    fanSockets[place] = free[place].slice(0, asked === undefined ? undefined : Math.max(0, asked));
  }
  return {
    rules,
    board: { size: boardSize, color: BOARD_COLOR_HEX[boardColorOf(stored?.placa_mae?.cor)] },
    cooler,
    ram: {
      count: ramCount,
      slots: ramSlotsOf(boardSize, ramCount),
      rgb: stored?.memoria?.rgb !== false,
      color: stored?.memoria?.cor ?? INTERIOR_DEFAULT_COLORS.ram,
    },
    gpu: resolveGpu(pc.placa_de_video, rules),
    psu: rules.psu === null ? null : { model: rules.psu, color: stored?.fonte?.cor ?? INTERIOR_DEFAULT_COLORS.psu },
    fans: {
      sockets: fanSockets,
      rgb: stored?.ventoinhas?.rgb !== false,
      color: stored?.ventoinhas?.cor ?? INTERIOR_DEFAULT_COLORS.fans,
    },
    cables: stored?.cabos ? { color: stored.cabos.cor ?? INTERIOR_DEFAULT_COLORS.cables } : null,
  };
}

type StoredInterior = NonNullable<PcItem["interior"]>;

/** Tira os campos vazios: o objeto sem nenhum campo sai do pai. */
function compact<T extends object>(value: T): T | undefined {
  return Object.values(value).some((field) => field !== undefined) ? value : undefined;
}

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as T;
}

/**
 * O PC com o interior gravado só no que cabe no gabinete dele (depois de
 * trocar o tamanho ou o estilo): a placa que não cabe volta à maior, o
 * cooler que não cabe volta ao padrão (o water cooler sem lugar, junto com
 * o radiador), o radiador maior que o lugar volta ao maior dele, 4 pentes
 * na ITX voltam a 2, a GPU na vertical sem suporte volta ao slot e as
 * ventoinhas a mais num lugar (ou num lugar que o gabinete não tem) voltam
 * ao padrão (todas as que cabem). As
 * escolhas que cabem ficam; a cor da fonte fica mesmo onde ela não aparece.
 */
export function fitInterior(pc: PcItem): PcItem {
  const rules = interiorRules(pc);
  const next: PcItem = { ...pc };
  const stored: StoredInterior = pc.interior ?? {};
  const resolved = resolveInterior(pc);

  const board = stored.placa_mae && withoutUndefined({
    ...stored.placa_mae,
    tamanho:
      stored.placa_mae.tamanho !== undefined && rules.boards.includes(stored.placa_mae.tamanho)
        ? stored.placa_mae.tamanho
        : undefined,
  });

  let cooler = stored.cooler;
  if (cooler) {
    const keepType = cooler.tipo !== undefined && cooler.tipo === resolved.cooler.type;
    const water = keepType && cooler.tipo === "water_cooler";
    cooler = withoutUndefined({
      ...cooler,
      tipo: keepType ? cooler.tipo : undefined,
      lugar: water && cooler.lugar === resolved.cooler.radiator?.place ? cooler.lugar : undefined,
      radiador: water && cooler.radiador === resolved.cooler.radiator?.size ? cooler.radiador : undefined,
      bomba: water ? cooler.bomba : undefined,
    });
  }

  const memory = stored.memoria && withoutUndefined({
    ...stored.memoria,
    pentes: stored.memoria.pentes === resolved.ram.count ? stored.memoria.pentes : undefined,
  });

  let fans = stored.ventoinhas;
  if (fans) {
    const free = freeFanSockets(rules, resolved.cooler.radiator);
    const counts = Object.fromEntries(
      FAN_PLACES.map((place) => {
        const count = fans?.[place];
        const fits =
          count !== undefined &&
          place !== rules.partFanPlace &&
          rules.fanSockets[place] !== undefined &&
          count <= free[place].length;
        return [place, fits ? count : undefined];
      }),
    );
    fans = withoutUndefined({ ...fans, ...counts });
  }

  const interior = compact(
    withoutUndefined({
      ...stored,
      placa_mae: board && compact(board),
      cooler: cooler && compact(cooler),
      memoria: memory && compact(memory),
      ventoinhas: fans && compact(fans),
    }),
  );
  if (interior) next.interior = interior;
  else delete next.interior;

  if (pc.placa_de_video?.montagem === "vertical" && !rules.verticalGpu) {
    const gpu = { ...pc.placa_de_video };
    delete gpu.montagem;
    next.placa_de_video = gpu;
  }
  return next;
}

/** A "Luz colorida" do gabinete: alguma peça de dentro com o RGB aceso. */
export function pcLightsOn(interior: ResolvedInterior): boolean {
  return interior.cooler.rgb || interior.ram.rgb || interior.fans.rgb || (interior.gpu?.rgb ?? false);
}
