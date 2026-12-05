import type { CategoryId } from "@/lib/catalog/categories";
import type { SpecValue } from "@/lib/catalog/product";

type Specs = Readonly<Record<string, SpecValue>>;
/** Um spec curto pronto para mostrar, ou `null` quando a peça não tem o dado. */
type ShortSpec = (specs: Specs) => string | null;

/** Specs por linha da lista de peças. */
export const MAX_SHORT_SPECS = 3;

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const GB_PER_TB = 1000;

function numberOf(specs: Specs, key: string): number | null {
  const value = specs[key];
  // Medidas da base são sempre positivas: zero ou negativo é dado quebrado.
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function textOf(specs: Specs, key: string): string | null {
  const value = specs[key];
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > 0 ? text : null;
}

function listOf(specs: Specs, key: string): readonly string[] {
  const value = specs[key];
  if (Array.isArray(value)) return value;
  return typeof value === "string" ? [value] : [];
}

const plain =
  (key: string): ShortSpec =>
  (specs) =>
    textOf(specs, key);

const prefixed =
  (key: string, prefix: string): ShortSpec =>
  (specs) => {
    const value = textOf(specs, key);
    return value === null ? null : `${prefix} ${value}`;
  };

const withUnit =
  (key: string, unit: string): ShortSpec =>
  (specs) => {
    const value = numberOf(specs, key);
    return value === null ? null : `${decimal.format(value)} ${unit}`;
  };

/** Valor da base traduzido pelo mapa; o que não estiver no mapa sai com o rótulo. */
const translated =
  (key: string, names: Readonly<Record<string, string>>, fallbackLabel: string): ShortSpec =>
  (specs) => {
    const value = textOf(specs, key);
    if (value === null) return null;
    const name = Object.hasOwn(names, value) ? names[value] : undefined;
    return name ?? `${fallbackLabel} ${value}`;
  };

const SIDE_PANELS: Readonly<Record<string, string>> = {
  "Tempered Glass": "lateral de vidro temperado",
  "Tinted Tempered Glass": "lateral de vidro fumê",
  Acrylic: "lateral de acrílico",
  "Tinted Acrylic": "lateral de acrílico fumê",
  Mesh: "lateral de tela",
  Solid: "lateral fechada",
  Aluminum: "lateral de alumínio",
  Steel: "lateral de aço",
};

const KEYBOARD_SWITCHES: Readonly<Record<string, string>> = {
  Linear: "switch linear",
  Tactile: "switch tátil",
  Clicky: "switch clicky",
  Magnetic: "switch magnético",
  Membrane: "membrana",
};

const PSU_MODULAR: Readonly<Record<string, string>> = {
  total: "modular",
  semi: "semimodular",
  não: "não modular",
};

const KEYBOARD_LAYOUTS: Readonly<Record<string, string>> = {
  Completo: "tamanho completo",
};

const cpuCores: ShortSpec = (specs) => {
  const cores = numberOf(specs, "nucleos");
  if (cores === null) return null;
  const text = `${decimal.format(cores)} ${cores === 1 ? "núcleo" : "núcleos"}`;
  const threads = numberOf(specs, "threads");
  return threads === null ? text : `${text}/${decimal.format(threads)} threads`;
};

const cpuClock: ShortSpec = (specs) => {
  const boost = numberOf(specs, "clock_boost_ghz");
  if (boost !== null) return `até ${decimal.format(boost)} GHz`;
  const base = numberOf(specs, "clock_base_ghz");
  return base === null ? null : `${decimal.format(base)} GHz`;
};

/** Número com o tipo ao lado quando houver: "12 GB GDDR6X". */
const amountWithType =
  (amountKey: string, unit: string, typeKey: string): ShortSpec =>
  (specs) => {
    const amount = withUnit(amountKey, unit)(specs);
    const type = textOf(specs, typeKey);
    if (amount === null) return null;
    return type === null ? amount : `${amount} ${type}`;
  };

/** "32 GB (2 × 16 GB)". */
const ramCapacity: ShortSpec = (specs) => {
  const total = withUnit("capacidade_gb", "GB")(specs);
  if (total === null) return null;
  const modules = textOf(specs, "modulos");
  return modules === null ? total : `${total} (${modules.replace(/\s+x\s+/i, " × ")})`;
};

/** "4 slots" ou "2,5 slots". */
const gpuSlots: ShortSpec = (specs) => {
  const slots = numberOf(specs, "slots");
  return slots === null ? null : `${decimal.format(slots)} ${slots === 1 ? "slot" : "slots"}`;
};

const ramLatency: ShortSpec = (specs) => {
  const cas = numberOf(specs, "latencia_cas");
  return cas === null ? null : `CL${decimal.format(cas)}`;
};

/**
 * A capacidade total (`capacidade_gb`) do SSD ou do kit de memória. A partir
 * de 1.000 GB vira TB (1.024 GB sai "1 TB", como na caixa).
 */
export function capacityText(specs: Specs): string | null {
  const gb = numberOf(specs, "capacidade_gb");
  if (gb === null) return null;
  return gb >= GB_PER_TB ? `${oneDecimal.format(gb / GB_PER_TB)} TB` : `${decimal.format(gb)} GB`;
}

const screenSize: ShortSpec = (specs) => {
  const inches = numberOf(specs, "tamanho_pol");
  return inches === null ? null : `${decimal.format(inches)}"`;
};

const resolution: ShortSpec = (specs) => {
  const value = textOf(specs, "resolucao");
  return value === null ? null : value.replace(/(\d)\s*x\s*(\d)/i, "$1 × $2");
};

/**
 * Resume a lista de conexões da base em com fio, sem fio ou os dois. Só
 * "USB-A" ou "USB-C" não diz se há cabo (pode ser o receptor): fica de fora.
 */
const connection: ShortSpec = (specs) => {
  const kinds = listOf(specs, "conexao");
  const wireless = kinds.some((kind) => /wireless|bluetooth|sem fio/i.test(kind));
  const wired = kinds.some((kind) => /^wired|3[.,]5\s?mm|com fio/i.test(kind));
  if (wireless && wired) return "com e sem fio";
  if (wireless) return "sem fio";
  return wired ? "com fio" : null;
};

const microphone: ShortSpec = (specs) => {
  const value = specs.microfone;
  if (typeof value !== "boolean") return null;
  return value ? "com microfone" : "sem microfone";
};

/** O que vale mostrar de cada categoria na lista, na ordem de importância. */
const SHORT_SPECS: Readonly<Record<CategoryId, readonly ShortSpec[]>> = {
  pc_case: [plain("formato"), translated("painel_lateral", SIDE_PANELS, "lateral")],
  cpu: [cpuCores, cpuClock, plain("socket")],
  // O chip e o tipo de memória já estão no nome curto (veja catalog/display).
  gpu: [amountWithType("memoria_gb", "GB", "tipo_memoria"), withUnit("comprimento_mm", "mm"), gpuSlots],
  ram: [ramCapacity, withUnit("velocidade_mts", "MT/s"), ramLatency],
  storage: [capacityText, plain("tipo"), plain("interface")],
  psu: [withUnit("potencia_w", "W"), plain("eficiencia"), translated("modular", PSU_MODULAR, "modular:")],
  monitor: [screenSize, resolution, withUnit("taxa_hz", "Hz")],
  keyboard: [
    translated("formato", KEYBOARD_LAYOUTS, "formato"),
    translated("switch", KEYBOARD_SWITCHES, "switch"),
    connection,
  ],
  mouse: [connection, withUnit("dpi_max", "DPI"), withUnit("peso_g", "g")],
  // Tamanho e cor já estão no nome ("Desk mat 90 × 40 cm preto").
  deskmat: [],
  chair: [],
  headset: [connection, microphone],
  lamp: [plain("tipo"), withUnit("altura_cm", "cm")],
  plant: [prefixed("porte", "porte"), withUnit("altura_cm", "cm")],
  poster: [plain("formato"), prefixed("moldura", "moldura")],
};

/**
 * Até 3 specs curtos da peça, em pt-BR. Só usa o que está em `specs`: dado
 * ausente ou de tipo inesperado fica de fora, sem valor inventado.
 */
export function shortSpecs(product: { categoria: CategoryId; specs: Specs }): string[] {
  return SHORT_SPECS[product.categoria]
    .map((spec) => spec(product.specs))
    .filter((spec): spec is string => spec !== null)
    .slice(0, MAX_SHORT_SPECS);
}
