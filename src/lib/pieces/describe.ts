import { KEYBOARD_FORMAT_LABELS } from "@/lib/models/keyboard-layouts";
import type { MonitorArmKind } from "@/lib/models/monitor-arm-models";
import { DESKMAT_PATTERN_LABELS } from "@/lib/scene/deskmat-pattern";
import { DRAWERS_DESK, resolveDeskModel, type DeskModelId } from "@/lib/scene/desks";
import type { ItemOf, RoomDecorPiece, Scene, SceneGpu, SceneItem } from "@/lib/scene/schema";
import {
  CASE_DEFAULT_COLOR,
  caseHasSideChoice,
  CHAIR_DEFAULT_COLOR,
  CHAIR_TYPE_LABELS,
  DESKMAT_DEFAULT_COLOR,
  DESKMAT_SIZE_INFO,
  deskmatSizeLabel,
  EXTRA_TYPE_INFO,
  extraVariantOf,
  GPU_DEFAULT_COLOR,
  KEYBOARD_DEFAULT_COLOR,
  MONITOR_DEFAULT_COLOR,
  MOUSE_DEFAULT_COLOR,
  type ExtraType,
  type ExtraVariant,
} from "./options";
import { fixedPieceColor } from "./resolve";

/*
 * As peças da cena descritas em português, pelas opções: o nome que a lista
 * de peças e o card mostram ("Teclado 65% preto", "Monitor ultrawide curvo
 * de 34\" preto"), a medida principal e os detalhes da dica. Sem marca nem
 * modelo de produto.
 */

/** Gênero e número da palavra que a cor acompanha. */
export type ColorForm = "m" | "f" | "mp" | "fp";

type ColorWords = Readonly<Record<ColorForm, string>>;

const same = (word: string): ColorWords => ({ m: word, f: word, mp: word, fp: word });
const inflected = (stem: string): ColorWords => ({ m: `${stem}o`, f: `${stem}a`, mp: `${stem}os`, fp: `${stem}as` });
const plural = (singular: string, many: string): ColorWords => ({ m: singular, f: singular, mp: many, fp: many });

const BLACK = inflected("pret");
const WHITE = inflected("branc");
const GRAY = same("cinza");
const RED = inflected("vermelh");
const BLUE = plural("azul", "azuis");
const GREEN = plural("verde", "verdes");
const PINK = same("rosa");
const WOOD = same("de madeira");
const PURPLE = inflected("rox");
const BROWN = plural("marrom", "marrons");
const ORANGE = same("laranja");
const YELLOW = inflected("amarel");
const BEIGE = same("bege");

/** As cores das paletas do site pelo nome; as outras vão pela família do tom (`colorFamily`). */
const NAMED_COLORS: Readonly<Record<string, ColorWords>> = {
  "#1e1f24": BLACK,
  "#f1f1f1": WHITE,
  "#8a8d93": GRAY,
  "#9a9ba3": GRAY,
  "#c4c7cc": same("prata"),
  "#c0392b": RED,
  "#2f5fd0": BLUE,
  "#3d5afe": BLUE,
  "#3a8f5a": GREEN,
  "#ec8fb0": PINK,
  "#f2a7c3": PINK,
  "#c9a47c": WOOD,
  "#b08968": WOOD,
  "#e8735c": same("coral"),
  "#b9a3f0": same("lilás"),
  "#7e57c2": PURPLE,
  "#7b5a43": BROWN,
  "#2b2d36": same("grafite"),
  "#efe6d8": same("creme"),
};

function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/** A família de uma cor fora das paletas, pelo tom, pela saturação e pela luz. */
function colorFamily(hex: string): ColorWords {
  const { h, s, l } = hsl(hex);
  if (l >= 0.9) return WHITE;
  if (l <= 0.16) return BLACK;
  if (s < 0.15) return GRAY;
  if (h >= 15 && h < 50) {
    if (l >= 0.7) return BEIGE;
    return l < 0.55 || s < 0.45 ? BROWN : ORANGE;
  }
  if (h >= 50 && h < 70) return YELLOW;
  if (h >= 70 && h < 170) return GREEN;
  if (h >= 170 && h < 250) return BLUE;
  if (h >= 250 && h < 300) return PURPLE;
  if (h >= 300 && h < 345) return PINK;
  return RED;
}

/** O nome da cor `#rrggbb` concordando com a palavra que ela acompanha ("preta", "azuis", "de madeira"). */
export function colorName(hex: string, form: ColorForm): string {
  const key = hex.toLowerCase();
  return (NAMED_COLORS[key] ?? colorFamily(key))[form];
}

/** Uma peça descrita para a lista e o card. */
export interface PieceText {
  /** Rótulo da categoria ("Gabinete", "Placa de vídeo"). */
  label: string;
  /** O nome em português, com a cor: "Cadeira gamer vermelha". */
  name: string;
  /** A medida principal, na fonte mono da lista ("34\"", "65%", "90 × 40 cm"); `null` sem medida. */
  measure: string | null;
  /** Os detalhes da dica, além do nome ("lateral de vidro", "RGB apagado"). */
  details: readonly string[];
}

/** O nome com a cor no meio: o que vem antes, a cor e o complemento. */
export function named(head: string, cor: string, form: ColorForm, tail = ""): string {
  return [head, colorName(cor, form), tail].filter((part) => part !== "").join(" ");
}

/** Cada mesa pelo tipo e pelas medidas do tampo, como no grupo Mesa do editor. */
const DESK_WORDING: Readonly<Record<DeskModelId, { head: string; measure: string }>> = {
  desk_120: { head: "Mesa reta de 120 × 60 cm", measure: "120 × 60 cm" },
  desk_140: { head: "Mesa reta de 140 × 70 cm", measure: "140 × 70 cm" },
  desk_160: { head: "Mesa reta de 160 × 70 cm", measure: "160 × 70 cm" },
  desk_120_drawers: { head: "Mesa com gaveteiro, 120 × 60 cm", measure: "120 × 60 cm" },
  desk_160_drawers: { head: "Mesa com dois gaveteiros, 160 × 70 cm", measure: "160 × 70 cm" },
  desk_l: { head: "Mesa em L de 160 cm", measure: "160 cm" },
};

/**
 * A mesa pelo tipo, pelas medidas e pela cor ("Mesa reta de 120 × 60 cm,
 * estrutura branca"). A cor pinta só a estrutura (pés ou gaveteiros): o
 * tampo é sempre de madeira, e diz isso nos detalhes, com o lado do
 * gaveteiro (na mesa com um só) e o do braço do L.
 */
export function describeDesk(mesa: Scene["mesa"]): PieceText {
  const model = resolveDeskModel(mesa.modelo);
  const { head, measure } = DESK_WORDING[model];
  const side =
    model === DRAWERS_DESK ? [`gaveteiro à ${mesa.gaveteiro ?? "esquerda"}`] : model === "desk_l" ? ["braço à esquerda"] : [];
  return {
    label: "Mesa",
    name: `${head}, estrutura ${colorName(mesa.cor, "f")}`,
    measure,
    details: [...side, "tampo de madeira"],
  };
}

const CASE_HEADS = {
  compacto: "Gabinete compacto",
  mini: "Gabinete mini torre",
  grande: "Gabinete torre grande",
} as const;

const CASE_STYLE_HEADS = {
  classico: ["Gabinete torre média", ""],
  malha: ["Gabinete torre média", "com frente de malha"],
  madeira: ["Gabinete torre média", "com frente de madeira"],
  vidro: ["Gabinete torre média", "com frente de vidro"],
  panoramico: ["Gabinete panorâmico", ""],
} as const;

function fans(count: number): string {
  return count === 1 ? "1 ventoinha" : `${count} ventoinhas`;
}

/** O gabinete pelo tamanho, estilo e cor, com a lateral nos detalhes (as ventoinhas têm linha própria). */
export function describeCase(item: ItemOf<"pc">): PieceText {
  const [head, tail] =
    item.tamanho === "medio" ? CASE_STYLE_HEADS[item.estilo ?? "classico"] : [CASE_HEADS[item.tamanho], ""];
  const side = caseHasSideChoice(item) && item.lateral === "fechada" ? "lateral fechada" : "lateral de vidro";
  return {
    label: "Gabinete",
    name: named(head, item.cor ?? CASE_DEFAULT_COLOR, "m", tail),
    measure: null,
    details: [side],
  };
}

/**
 * A placa de vídeo pelo tipo e pela cor ("Placa de vídeo preta com 2
 * ventoinhas", "Placa de vídeo branca de turbina"), com ", na vertical"
 * quando ela vai no suporte; o RGB apagado vai nos detalhes.
 */
export function describeGpu(gpu: SceneGpu): PieceText {
  const kind = gpu.turbina ? "de turbina" : `com ${fans(gpu.ventoinhas)}`;
  const name = named("Placa de vídeo", gpu.cor ?? GPU_DEFAULT_COLOR, "f", kind);
  return {
    label: "Placa de vídeo",
    name: gpu.montagem === "vertical" ? `${name}, na vertical` : name,
    measure: null,
    details: gpu.rgb === false ? ["RGB apagado"] : [],
  };
}

const MONITOR_HEADS = {
  plano: "Monitor plano",
  curvo: "Monitor curvo",
  ultrawide_plano: "Monitor ultrawide plano",
  ultrawide_curvo: "Monitor ultrawide curvo",
  superwide_curvo: "Monitor superwide curvo",
} as const;

const inches = (tamanho: number) => `${tamanho}"`;

export function describeMonitor(item: Pick<ItemOf<"monitor">, "formato" | "tamanho" | "cor">): PieceText {
  return {
    label: "Monitor",
    name: named(`${MONITOR_HEADS[item.formato]} de ${inches(item.tamanho)}`, item.cor ?? MONITOR_DEFAULT_COLOR, "m"),
    measure: inches(item.tamanho),
    details: [],
  };
}

export function describeKeyboard(item: Pick<ItemOf<"teclado">, "formato" | "cor">): PieceText {
  const format = KEYBOARD_FORMAT_LABELS[item.formato];
  const head = item.formato === "full" ? "Teclado completo" : `Teclado ${format}`;
  return {
    label: "Teclado",
    name: named(head, item.cor ?? KEYBOARD_DEFAULT_COLOR, "m"),
    measure: item.formato === "full" ? null : format,
    details: [],
  };
}

export function describeWristRest(cor: string | undefined): PieceText {
  return {
    label: "Apoio de pulso",
    name: named("Apoio de pulso", cor ?? fixedPieceColor("wrist_rest"), "m"),
    measure: null,
    details: [],
  };
}

export function describeMouse(item: Pick<ItemOf<"mouse">, "cor">): PieceText {
  return { label: "Mouse", name: named("Mouse", item.cor ?? MOUSE_DEFAULT_COLOR, "m"), measure: null, details: [] };
}

export function describeDeskmat(item: Pick<ItemOf<"tapete">, "tamanho" | "cor" | "desenho">): PieceText {
  const { kind } = DESKMAT_SIZE_INFO[item.tamanho];
  const size = deskmatSizeLabel(item.tamanho);
  const pattern = item.desenho && item.desenho !== "liso" ? [`desenho ${DESKMAT_PATTERN_LABELS[item.desenho].toLowerCase()}`] : [];
  return {
    label: kind,
    name: named(`${kind} de ${size}`, item.cor ?? DESKMAT_DEFAULT_COLOR, "m"),
    measure: size,
    details: pattern,
  };
}

export function describeChair(item: Pick<ItemOf<"cadeira">, "tipo" | "cor">): PieceText {
  return {
    label: "Cadeira",
    name: named(`Cadeira ${CHAIR_TYPE_LABELS[item.tipo].toLowerCase()}`, item.cor ?? CHAIR_DEFAULT_COLOR, "f"),
    measure: null,
    details: [],
  };
}

/** Como o nome de cada extra se forma: o começo (pela variante), a forma da cor e o que liga os dois. */
interface ExtraWording {
  head: (variant: ExtraVariant) => string;
  form: ColorForm;
  /** O que vem antes da cor ("em vaso", "com moldura"); sem ele, a cor vem logo depois. */
  link?: string;
}

const PLANT_HEADS: Readonly<Record<string, string>> = {
  pequena: "Planta pequena",
  media: "Planta média",
  pendente: "Planta pendente",
  cacto: "Cacto",
};

const EXTRA_WORDING: Readonly<Record<ExtraType, ExtraWording>> = {
  headset: { head: () => "Headset", form: "m" },
  luminaria: { head: (variant) => `Luminária ${variant.label.toLowerCase()}`, form: "f" },
  planta: { head: (variant) => PLANT_HEADS[variant.id] ?? "Planta", form: "m", link: "em vaso" },
  poster: { head: (variant) => `Pôster ${variant.label}`, form: "f", link: "com moldura" },
  relogio: { head: () => "Relógio retrô", form: "m" },
  caixas_de_som: { head: () => "Caixas de som", form: "fp" },
  microfone: { head: () => "Microfone com braço", form: "m" },
  webcam: { head: () => "Webcam", form: "f" },
  suporte_de_headset: { head: () => "Suporte de headset", form: "m" },
  controle: { head: () => "Controle", form: "m" },
  figura: { head: () => "Figura de robô", form: "f" },
  apanhador_de_sonhos: { head: () => "Apanhador de sonhos", form: "m" },
  projetor_de_estrelas: { head: () => "Projetor de estrelas", form: "m" },
};

export function describeExtra(item: Pick<ItemOf<"extra">, "tipo" | "variante" | "cor">): PieceText {
  const variant = extraVariantOf(item.tipo, item.variante);
  const { head, form, link } = EXTRA_WORDING[item.tipo];
  return {
    label: EXTRA_TYPE_INFO[item.tipo].label,
    name: named(link ? `${head(variant)} ${link}` : head(variant), item.cor ?? variant.cor, form),
    measure: null,
    details: [],
  };
}

/** Uma peça da cena pelo slot dela (no PC, o gabinete). */
export function describeItem(item: SceneItem): PieceText {
  switch (item.slot) {
    case "pc":
      return describeCase(item);
    case "monitor":
      return describeMonitor(item);
    case "teclado":
      return describeKeyboard(item);
    case "mouse":
      return describeMouse(item);
    case "tapete":
      return describeDeskmat(item);
    case "cadeira":
      return describeChair(item);
    case "extra":
      return describeExtra(item);
  }
}

/** O braço que a cena monta para os monitores (o simples ou o duplo). */
export function describeMonitorArm(kind: MonitorArmKind): PieceText {
  return {
    label: "Suporte do monitor",
    name: kind === "double" ? "Braço articulado duplo" : "Braço articulado simples",
    measure: null,
    details: [],
  };
}

export function describeLightBar(): PieceText {
  return { label: "Barra de luz", name: "Barra de luz para monitor", measure: null, details: [] };
}

export function describeLedStrip(): PieceText {
  return { label: "Fita de LED", name: "Fita de LED", measure: null, details: [] };
}

export function describeWallShelf(cor: string | undefined): PieceText {
  return {
    label: "Prateleira",
    name: named("Prateleira flutuante", cor ?? fixedPieceColor("wall_shelf"), "f"),
    measure: null,
    details: [],
  };
}

export function describeHexPanel(): PieceText {
  return { label: "Painel hexagonal de LED", name: "Painel hexagonal de LED", measure: null, details: [] };
}

const DECOR_WORDING: Readonly<Record<RoomDecorPiece, { head: string; model: "rug_fluffy" | "stool" | "slat_panel" }>> = {
  tapete: { head: "Tapete felpudo", model: "rug_fluffy" },
  banquinho: { head: "Banquinho", model: "stool" },
  painel_ripado: { head: "Painel ripado", model: "slat_panel" },
};

export function describeRoomDecor(piece: RoomDecorPiece, cor: string | undefined): PieceText {
  const { head, model } = DECOR_WORDING[piece];
  return { label: head, name: named(head, cor ?? fixedPieceColor(model), "m"), measure: null, details: [] };
}
