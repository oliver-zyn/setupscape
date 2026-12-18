import type { CaseModelId } from "@/lib/models/case-models";
import type { MonitorModelId } from "@/lib/models/monitor-models";
import type { ExtraCategoryId } from "./categories";

/*
 * As opções visuais de cada peça da cena: o que o painel oferece, o que a
 * cena grava (`schema.ts`) e o que move os modelos (`resolve.ts`). Sem marca,
 * nome de modelo nem id de produto: só forma, tamanho, cor e estilo. Sem Zod:
 * entra no navegador.
 */

/** Cor de uma peça sem cor escolhida na cena, do preto da paleta de docs/MODELOS_3D.md. */
const BLACK = "#1e1f24";
const WHITE = "#f1f1f1";

// --- Gabinete --------------------------------------------------------------------------

/** Tamanho do gabinete, do menor para o maior. */
export const CASE_SIZES = ["compacto", "mini", "medio", "grande"] as const;
export type CaseSize = (typeof CASE_SIZES)[number];

export const CASE_SIZE_LABELS: Readonly<Record<CaseSize, string>> = {
  compacto: "Compacto",
  mini: "Mini torre",
  medio: "Torre média",
  grande: "Torre grande",
};

/** Estilo da torre média (os outros tamanhos têm um modelo só). */
export const CASE_STYLES = ["classico", "malha", "madeira", "vidro", "panoramico"] as const;
export type CaseStyle = (typeof CASE_STYLES)[number];

export const CASE_STYLE_LABELS: Readonly<Record<CaseStyle, string>> = {
  classico: "Clássico",
  malha: "Frente de malha",
  madeira: "Frente de madeira",
  vidro: "Frente de vidro",
  panoramico: "Panorâmico",
};

/** A lateral virada para a câmera: de vidro (o padrão) ou fechada. */
export const CASE_SIDES = ["vidro", "fechada"] as const;
export type CaseSide = (typeof CASE_SIDES)[number];

export const CASE_SIDE_LABELS: Readonly<Record<CaseSide, string>> = {
  vidro: "De vidro",
  fechada: "Fechada",
};

/** Ventoinhas à mostra nos gabinetes que têm (`part_fan_1` a `part_fan_3`); sem escolha, as 3. */
export const CASE_FAN_COUNTS = [0, 1, 2, 3] as const;
export type CaseFanCount = (typeof CASE_FAN_COUNTS)[number];
export const DEFAULT_CASE_FANS: CaseFanCount = 3;

export const CASE_DEFAULT_COLOR = BLACK;

/** Os modelos de cada tamanho; a torre média tem um por estilo. */
const CASE_SIZE_MODELS: Readonly<Record<Exclude<CaseSize, "medio">, CaseModelId>> = {
  compacto: "case_compact",
  mini: "case_mini",
  grande: "case_full",
};

const CASE_STYLE_MODELS: Readonly<Record<CaseStyle, CaseModelId>> = {
  classico: "pc_case_mid",
  malha: "case_mid_mesh",
  madeira: "case_mid_mesh",
  vidro: "case_mid_glass",
  panoramico: "case_panoramic",
};

/** Modelos com ventoinhas que o site pode esconder (docs/MODELOS_3D.md, "Gabinetes por tipo"). */
const FAN_CASE_MODELS: ReadonlySet<CaseModelId> = new Set(["case_mid_glass", "case_panoramic", "case_full"]);

/** O que escolhe o modelo do gabinete: o tamanho e, na torre média, o estilo. */
export interface CaseShape {
  tamanho: CaseSize;
  estilo?: CaseStyle;
}

export function caseModelOfShape({ tamanho, estilo }: CaseShape): CaseModelId {
  return tamanho === "medio" ? CASE_STYLE_MODELS[estilo ?? "classico"] : CASE_SIZE_MODELS[tamanho];
}

/** O gabinete tem ventoinhas que o site pode esconder: a escolha de quantas aparece. */
export function caseHasFans(shape: CaseShape): boolean {
  return FAN_CASE_MODELS.has(caseModelOfShape(shape));
}

/** O panorâmico é de vidro na frente e na lateral: a lateral fechada não existe nele. */
export function caseHasSideChoice(shape: CaseShape): boolean {
  return !(shape.tamanho === "medio" && shape.estilo === "panoramico");
}

// --- Placa de vídeo ---------------------------------------------------------------------

/** Ventoinhas da placa de vídeo: 1 (compacta), 2 ou 3; a de turbina tem 1 (`turbina` na cena). */
export const GPU_FAN_COUNTS = [1, 2, 3] as const;
export type GpuFanCount = (typeof GPU_FAN_COUNTS)[number];
/** A placa de vídeo que entra com o PC novo e pelo "Adicionar". */
export const DEFAULT_GPU_FANS: GpuFanCount = 2;
export const GPU_DEFAULT_COLOR = BLACK;

export const GPU_MODELS: Readonly<Record<GpuFanCount, "gpu_1fan" | "gpu_2fan" | "gpu_3fan">> = {
  1: "gpu_1fan",
  2: "gpu_2fan",
  3: "gpu_3fan",
};

// --- Monitor ------------------------------------------------------------------------------

/** Formato do monitor: um modelo da família para cada um. */
export const MONITOR_FORMATS = ["plano", "curvo", "ultrawide_plano", "ultrawide_curvo", "superwide_curvo"] as const;
export type MonitorFormat = (typeof MONITOR_FORMATS)[number];

export const MONITOR_FORMAT_LABELS: Readonly<Record<MonitorFormat, string>> = {
  plano: "Plano",
  curvo: "Curvo",
  ultrawide_plano: "Ultrawide plano",
  ultrawide_curvo: "Ultrawide curvo",
  superwide_curvo: "Superwide curvo",
};

export const MONITOR_FORMAT_MODELS: Readonly<Record<MonitorFormat, MonitorModelId>> = {
  plano: "monitor_27_flat",
  curvo: "monitor_27_curved",
  ultrawide_plano: "monitor_ultrawide_flat",
  ultrawide_curvo: "monitor_ultrawide_curved",
  superwide_curvo: "monitor_superwide_curved",
};

/**
 * Polegadas de cada formato, do menor para o maior: o modelo da família
 * escala sobre a tela nominal dele (27", 34" ou 49").
 */
export const MONITOR_SIZES: Readonly<Record<MonitorFormat, readonly number[]>> = {
  plano: [24, 27, 32],
  curvo: [24, 27, 32],
  ultrawide_plano: [29, 34],
  ultrawide_curvo: [34, 38],
  superwide_curvo: [49],
};

/** O tamanho de cada formato quando a pessoa ainda não escolheu: o da tela nominal do modelo. */
export const DEFAULT_MONITOR_SIZES: Readonly<Record<MonitorFormat, number>> = {
  plano: 27,
  curvo: 27,
  ultrawide_plano: 34,
  ultrawide_curvo: 34,
  superwide_curvo: 49,
};

export const DEFAULT_MONITOR_FORMAT: MonitorFormat = "plano";
export const MONITOR_DEFAULT_COLOR = BLACK;

/** Só o monitor plano vai para retrato: girar o curvo ou o ultrawide não dá certo. */
export function formatAllowsPortrait(formato: MonitorFormat): boolean {
  return formato === "plano";
}

// --- Teclado, mouse, tapete e cadeira ------------------------------------------------

export const DEFAULT_KEYBOARD_FORMAT = "full";
export const KEYBOARD_DEFAULT_COLOR = BLACK;
export const MOUSE_DEFAULT_COLOR = BLACK;

/** Tamanho do tapete em centímetros (largura × profundidade): o primeiro é um mousepad. */
export const DESKMAT_SIZES = ["25x21", "80x30", "90x40", "120x60"] as const;
export type DeskmatSize = (typeof DESKMAT_SIZES)[number];

export interface DeskmatSizeInfo {
  /** "Mousepad" ou "Desk mat". */
  kind: string;
  widthCm: number;
  depthCm: number;
}

export const DESKMAT_SIZE_INFO: Readonly<Record<DeskmatSize, DeskmatSizeInfo>> = {
  "25x21": { kind: "Mousepad", widthCm: 25, depthCm: 21 },
  "80x30": { kind: "Desk mat", widthCm: 80, depthCm: 30 },
  "90x40": { kind: "Desk mat", widthCm: 90, depthCm: 40 },
  "120x60": { kind: "Desk mat", widthCm: 120, depthCm: 60 },
};

/** "25 × 21 cm": a medida do tapete, como o painel e a lista de peças mostram. */
export function deskmatSizeLabel(size: DeskmatSize): string {
  const { widthCm, depthCm } = DESKMAT_SIZE_INFO[size];
  return `${widthCm} × ${depthCm} cm`;
}

/** O tamanho do `deskmat` do contrato (90 × 40 cm). */
export const DEFAULT_DESKMAT_SIZE: DeskmatSize = "90x40";
export const DESKMAT_DEFAULT_COLOR = BLACK;

export const CHAIR_TYPES = ["gamer", "ergonomica"] as const;
export type ChairType = (typeof CHAIR_TYPES)[number];

export const CHAIR_TYPE_LABELS: Readonly<Record<ChairType, string>> = {
  gamer: "Gamer",
  ergonomica: "Ergonômica",
};

export const CHAIR_MODELS: Readonly<Record<ChairType, "chair_gaming" | "chair_ergonomic">> = {
  gamer: "chair_gaming",
  ergonomica: "chair_ergonomic",
};

export const DEFAULT_CHAIR_TYPE: ChairType = "gamer";
export const CHAIR_DEFAULT_COLOR = BLACK;

// --- Extras ---------------------------------------------------------------------------------

/** Uma variante de um tipo de extra: o modelo, a escala sobre ele e a cor sem escolha. */
export interface ExtraVariant {
  id: string;
  /** Rótulo da opção no painel ("Cogumelo", "A3"). */
  label: string;
  modelId: string;
  escala?: { x?: number; y?: number; z?: number };
  /** Cor sem escolha na cena (a do `paint_main` que o modelo usa). */
  cor: string;
}

export interface ExtraTypeInfo {
  label: string;
  categoria: ExtraCategoryId;
  /** Rótulo do grupo de opções da variante ("Estilo", "Tamanho"); sem variantes, nenhum. */
  variantLabel?: string;
  /** A primeira é a padrão (a cena sem `variante`). */
  variants: readonly [ExtraVariant, ...ExtraVariant[]];
}

/** Tipos de extra, na ordem de "Adicionar extra". */
export const EXTRA_TYPES = [
  "headset",
  "luminaria",
  "planta",
  "poster",
  "relogio",
  "caixas_de_som",
  "microfone",
  "webcam",
  "suporte_de_headset",
  "controle",
  "figura",
  "apanhador_de_sonhos",
  "projetor_de_estrelas",
] as const;
export type ExtraType = (typeof EXTRA_TYPES)[number];

const only = (modelId: string, cor: string): readonly [ExtraVariant] => [{ id: "padrao", label: "Padrão", modelId, cor }];

export const EXTRA_TYPE_INFO: Readonly<Record<ExtraType, ExtraTypeInfo>> = {
  headset: { label: "Headset", categoria: "headset", variants: only("headset_basic", BLACK) },
  luminaria: {
    label: "Luminária",
    categoria: "lamp",
    variantLabel: "Estilo",
    variants: [
      { id: "articulada", label: "Articulada", modelId: "lamp_desk", cor: BLACK },
      { id: "cogumelo", label: "Cogumelo", modelId: "lamp_small", cor: WHITE },
    ],
  },
  planta: {
    label: "Planta",
    categoria: "plant",
    variantLabel: "Tipo",
    variants: [
      { id: "pequena", label: "Pequena", modelId: "plant_small", cor: WHITE },
      { id: "media", label: "Média", modelId: "plant_small", escala: { x: 1.4, y: 1.4, z: 1.4 }, cor: "#8a8d93" },
      { id: "pendente", label: "Pendente", modelId: "plant_hanging", cor: WHITE },
      { id: "cacto", label: "Cacto", modelId: "plant_shelf", cor: "#e8735c" },
    ],
  },
  poster: {
    label: "Pôster",
    categoria: "poster",
    variantLabel: "Tamanho",
    variants: [
      { id: "a3", label: "A3", modelId: "poster_frame", cor: BLACK },
      { id: "a4", label: "A4", modelId: "poster_frame", escala: { x: 0.75, y: 0.75 }, cor: BLACK },
      { id: "25x36", label: "25 × 36 cm", modelId: "poster_frame", escala: { x: 0.85, y: 0.85 }, cor: BLACK },
      { id: "36x50", label: "36 × 50 cm", modelId: "poster_frame", escala: { x: 1.2, y: 1.2 }, cor: BLACK },
      { id: "a2", label: "A2", modelId: "poster_frame", escala: { x: 1.4, y: 1.4 }, cor: BLACK },
    ],
  },
  relogio: { label: "Relógio", categoria: "clock", variants: only("clock_retro", "#e8735c") },
  caixas_de_som: { label: "Caixas de som", categoria: "speaker", variants: only("speaker", "#c9a47c") },
  microfone: { label: "Microfone", categoria: "mic_arm", variants: only("mic_arm", BLACK) },
  webcam: { label: "Webcam", categoria: "webcam", variants: only("webcam", BLACK) },
  suporte_de_headset: { label: "Suporte de headset", categoria: "headset_stand", variants: only("headset_stand", BLACK) },
  controle: { label: "Controle", categoria: "gamepad", variants: only("gamepad", BLACK) },
  figura: { label: "Figura", categoria: "figure", variants: only("figure", WHITE) },
  apanhador_de_sonhos: {
    label: "Apanhador de sonhos",
    categoria: "dreamcatcher",
    variants: only("dreamcatcher", "#b08968"),
  },
  projetor_de_estrelas: {
    label: "Projetor de estrelas",
    categoria: "star_projector",
    variants: only("star_projector", BLACK),
  },
};

export function isExtraType(value: unknown): value is ExtraType {
  return typeof value === "string" && (EXTRA_TYPES as readonly string[]).includes(value);
}

/** O tipo tem mais de uma variante: o painel mostra a escolha e a cena grava `variante`. */
export function hasVariants(tipo: ExtraType): boolean {
  return EXTRA_TYPE_INFO[tipo].variants.length > 1;
}

/** A variante do extra: a gravada, se o tipo a tem; senão a padrão (a primeira). */
export function extraVariantOf(tipo: ExtraType, variante: string | undefined): ExtraVariant {
  const { variants } = EXTRA_TYPE_INFO[tipo];
  return variants.find((variant) => variant.id === variante) ?? variants[0];
}

/** Os ids das variantes do tipo, para validar a cena. */
export function variantIdsOf(tipo: ExtraType): readonly string[] {
  return EXTRA_TYPE_INFO[tipo].variants.map((variant) => variant.id);
}
