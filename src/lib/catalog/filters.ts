import type { ImportedCategoryId } from "./categories";

/*
 * Critérios do filtro de cada categoria. Mudou aqui, atualize FILTER_DESCRIPTION.
 * Tabelas consultadas com texto da base são Map: num objeto, "constructor" ou
 * "toString" herdariam de Object.prototype.
 */

export const MAX_NAME_LENGTH = 90;
export const LISTING_NOISE = /\b(bundle|combo|renewed|refurbished|pack of \d+|\d+[- ]pack)\b/i;

export const CPU_MIN_YEAR = 2019;

/** Ano aproximado por microarquitetura, só para CPUs sem ano na base. */
export const CPU_YEAR_BY_MICROARCHITECTURE: ReadonlyMap<string, number> = new Map([
  ["Zen 2", 2019],
  ["Zen 3", 2020],
  ["Zen 4", 2022],
  ["Zen 5", 2024],
  ["Comet Lake", 2020],
  ["Rocket Lake", 2021],
  ["Alder Lake", 2021],
  ["Raptor Lake", 2022],
  ["Raptor Lake Refresh", 2023],
  ["Arrow Lake", 2024],
  ["Arrow Lake Refresh", 2025],
]);

export const GPU_RECENT_CHIPSET =
  /^(GeForce RTX (20|30|40|50)\d{2}|Radeon RX (5|6|7|9)\d{3}|Arc [AB]\d{3})\b/;

const RAM_MIN_SPEED_MTS = { DDR4: 3200, DDR5: 5600 } as const;
export const RAM_MIN_SPEED: ReadonlyMap<string, number> = new Map(Object.entries(RAM_MIN_SPEED_MTS));
export const RAM_MODULES = 2;
export const RAM_CAPACITY_GB = { min: 16, max: 96 } as const;

export const STORAGE_CAPACITY_TB = { min: 1, max: 8 } as const;

export const PSU_WATTAGE = { min: 650, max: 1600 } as const;
export const PSU_FORM_FACTORS: ReadonlySet<string> = new Set(["ATX", "SFX", "SFX-L"]);
export const PSU_EFFICIENCIES: ReadonlySet<string> = new Set([
  "80+ Gold",
  "80+ Platinum",
  "80+ Titanium",
]);

export const MONITOR_SIZE_IN = { min: 23, max: 49 } as const;
export const MONITOR_MIN_REFRESH_HZ = 144;

/**
 * Teclados e mouses só com nome na base são, na maioria, de escritório. O
 * catálogo fica com os de linha gamer (pelo nome) e os que têm dados técnicos.
 */
export const GAMING_KEYBOARD = /\b(gaming|gamer|e-?sports|mechanical)\b/i;
export const GAMING_MOUSE = /\b(gaming|gamer|e-?sports)\b/i;

export const IN_EAR = /\b(in-ear|earbuds?|earphones?|iems?|true wireless)\b/i;
export const HEADSET = /\b(headset|gaming)\b/i;

export const FILTER_DESCRIPTION: Readonly<Record<ImportedCategoryId, string>> = {
  cpu: `lançados em ${CPU_MIN_YEAR} ou depois (sem ano na base, estimado pela microarquitetura)`,
  gpu: "GeForce RTX 20/30/40/50, Radeon RX 5000/6000/7000/9000 e Arc A/B (sem linhas profissionais)",
  ram:
    `kits de ${RAM_MODULES} módulos DIMM de desktop (sem ECC nem registro), ` +
    `de ${RAM_CAPACITY_GB.min} a ${RAM_CAPACITY_GB.max} GB, ` +
    `DDR4 a partir de ${RAM_MIN_SPEED_MTS.DDR4} MT/s e DDR5 a partir de ${RAM_MIN_SPEED_MTS.DDR5} MT/s`,
  storage: `SSD NVMe M.2 de ${STORAGE_CAPACITY_TB.min} a ${STORAGE_CAPACITY_TB.max} TB`,
  psu: `ATX, SFX ou SFX-L de ${PSU_WATTAGE.min} a ${PSU_WATTAGE.max} W, 80+ Gold, Platinum ou Titanium`,
  pc_case: "gabinetes torre (mini, mid e full tower), sem slim, desktop, HTPC ou bancada",
  monitor:
    `de ${MONITOR_SIZE_IN.min} a ${MONITOR_SIZE_IN.max} polegadas ` +
    `com ${MONITOR_MIN_REFRESH_HZ} Hz ou mais`,
  keyboard:
    "com gaming, gamer, esports ou mechanical no nome, ou com formato, switch ou conexão na base; " +
    "sem teclados numéricos avulsos",
  mouse: "com gaming, gamer ou esports no nome, ou com conexão, DPI, peso ou sensor na base",
  chair: "todas",
  headset: "headsets (nome com headset ou gaming), sem fones intra-auriculares",
};
