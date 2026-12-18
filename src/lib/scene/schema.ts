import * as z from "zod";
import ptBR from "zod/v4/locales/pt-BR.js";
import { KEYBOARD_FORMATS } from "../models/keyboard-layouts";
import {
  CASE_FAN_COUNTS,
  CASE_SIDES,
  CASE_SIZES,
  CASE_STYLES,
  caseHasFans,
  caseHasSideChoice,
  CHAIR_TYPES,
  DESKMAT_SIZES,
  EXTRA_TYPES,
  formatAllowsPortrait,
  GPU_FAN_COUNTS,
  hasVariants,
  MONITOR_FORMATS,
  MONITOR_SIZES,
  variantIdsOf,
} from "../pieces/options";
import {
  BOARD_SIZES,
  COOLER_TYPES,
  FAN_COUNTS,
  GPU_MOUNTS,
  PUMP_FACES,
  RADIATOR_PLACES,
  RADIATOR_SIZES,
  RAM_COUNTS,
} from "../pieces/interior";
import {
  DESKMAT_PATTERNS,
  DRAWER_SIDES,
  MAX_SCENE_ITEMS,
  MONITOR_ORIENTATIONS,
  MONITOR_STANDS,
  MONITOR_WALLPAPERS,
  PC_POSITIONS,
  SCENE_SLOT_LIMITS,
  SCENE_SURFACES,
  SECOND_MONITOR_SIDES,
  SLOT_IDS,
  type SlotId,
} from "./slots";

export type { SlotId } from "./slots";

/** Versão que o site grava e lê. As antigas não são migradas: o link delas cai no "não encontrado". */
export const SCENE_VERSION = 4;

const DEFAULT_ROOM_MODEL = "room_basic";
const DEFAULT_DESK_MODEL = "desk_120";
/** Parede da cena nova ("Ardósia"), a primeira da paleta. A cena salva guarda a própria cor. */
export const NEW_SCENE_WALL_COLOR = "#41485d";
const DEFAULT_DESK_COLOR = "#f1f1f1";

const MAX_ISSUES_IN_MESSAGE = 5;
const MAX_ISSUE_LENGTH = 180;
const MAX_ERROR_LENGTH = 1000;
const MAX_KEYS_IN_MESSAGE = 3;
const MAX_KEY_LENGTH = 40;
/** Mais que qualquer id de variante (`options.ts`): o resto nem chega a ser comparado. */
const MAX_VARIANT_LENGTH = 20;

function tooManyItemsMessage(maxItems: number): string {
  return `a cena aceita no máximo ${maxItems} itens`;
}

function orList(options: readonly string[]): string {
  const last = options.slice(-1).join("");
  const rest = options.slice(0, -1).join(", ");
  return rest ? `${rest} ou ${last}` : last;
}

export const ModelIdSchema = z
  .string()
  .regex(
    /^[a-z0-9_]{1,64}$/,
    "id de modelo inválido: use até 64 letras minúsculas, números ou _",
  );

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const ColorSchema = z
  .string()
  .regex(HEX_COLOR, "cor inválida: use hexadecimal no formato #rrggbb")
  .toLowerCase();

/** O RGB das ventoinhas que segue a luz do quarto (`ambiente.cor`). */
export const PC_RGB_FOLLOWS_ROOM = "ambiente";

const PC_RGB_MESSAGE = `cor do RGB inválida: use "${PC_RGB_FOLLOWS_ROOM}" ou hexadecimal no formato #rrggbb`;

/** RGB de uma peça de dentro; sem o campo, aceso. */
const RgbSwitchSchema = z.boolean("RGB da peça inválido: use true ou false").optional();

/** Sem os campos opcionais: a cor padrão, no slot da placa-mãe e com o RGB aceso. */
const GpuSchema = z
  .strictObject({
    ventoinhas: z.literal(GPU_FAN_COUNTS, `ventoinhas da placa de vídeo inválidas: use ${orList(GPU_FAN_COUNTS.map(String))}`),
    turbina: z.literal(true, "turbina da placa de vídeo inválida: use true ou tire o campo").optional(),
    cor: ColorSchema.optional(),
    montagem: z.enum(GPU_MOUNTS, `montagem da placa de vídeo inválida: use ${orList(GPU_MOUNTS)}`).optional(),
    rgb: RgbSwitchSchema,
  })
  .superRefine((gpu, ctx) => {
    if (gpu.turbina && gpu.ventoinhas !== 1) {
      ctx.addIssue({ code: "custom", path: ["ventoinhas"], message: "a placa de vídeo de turbina tem 1 ventoinha" });
    }
  });

const WATER_COOLER_FIELDS = ["radiador", "lugar", "bomba"] as const;

/**
 * Interior do PC: sem um campo, vale o padrão do gabinete (`pieces/interior.ts`). O que não cabe não é erro: a
 * cena desenha o mais próximo que cabe, e o editor ajusta ao trocar de gabinete.
 */
const InteriorSchema = z.strictObject({
  placa_mae: z
    .strictObject({
      tamanho: z.enum(BOARD_SIZES, `tamanho da placa-mãe inválido: use ${orList(BOARD_SIZES)}`).optional(),
      cor: ColorSchema.optional(),
    })
    .optional(),
  cooler: z
    .strictObject({
      tipo: z.enum(COOLER_TYPES, `tipo de cooler inválido: use ${orList(COOLER_TYPES)}`).optional(),
      radiador: z
        .literal(RADIATOR_SIZES, `radiador inválido: use ${orList(RADIATOR_SIZES.map(String))} mm`)
        .optional(),
      lugar: z.enum(RADIATOR_PLACES, `lugar do radiador inválido: use ${orList(RADIATOR_PLACES)}`).optional(),
      bomba: z.enum(PUMP_FACES, `bomba inválida: use ${orList(PUMP_FACES)}`).optional(),
      cor: ColorSchema.optional(),
      rgb: RgbSwitchSchema,
    })
    .superRefine((cooler, ctx) => {
      if (cooler.tipo === "water_cooler") return;
      for (const field of WATER_COOLER_FIELDS) {
        if (cooler[field] !== undefined) {
          ctx.addIssue({ code: "custom", path: [field], message: "só o water cooler tem radiador e bomba" });
        }
      }
    })
    .optional(),
  memoria: z
    .strictObject({
      pentes: z.literal(RAM_COUNTS, `pentes de memória inválidos: use ${orList(RAM_COUNTS.map(String))}`).optional(),
      rgb: RgbSwitchSchema,
      cor: ColorSchema.optional(),
    })
    .optional(),
  fonte: z.strictObject({ cor: ColorSchema.optional() }).optional(),
  ventoinhas: z
    .strictObject({
      frente: z.literal(FAN_COUNTS, `ventoinhas da frente inválidas: use de 0 a 3`).optional(),
      topo: z.literal(FAN_COUNTS, `ventoinhas do topo inválidas: use de 0 a 3`).optional(),
      traseira: z.literal([0, 1], `ventoinha traseira inválida: use 0 ou 1`).optional(),
      piso: z.literal(FAN_COUNTS, `ventoinhas do piso inválidas: use de 0 a 3`).optional(),
      rgb: RgbSwitchSchema,
      cor: ColorSchema.optional(),
    })
    .optional(),
  /** A presença põe os cabos extensores trançados. */
  cabos: z.strictObject({ cor: ColorSchema.optional() }).optional(),
});

/**
 * Sem os campos: torre média clássica, lateral de vidro, as 3 ventoinhas, RGB azul (`ambiente` segue a luz
 * do quarto), posição automática (`PC_POSITIONS`) e o interior padrão do gabinete.
 */
const PcItemSchema = z
  .strictObject({
    slot: z.literal("pc"),
    tamanho: z.enum(CASE_SIZES, `tamanho do gabinete inválido: use ${orList(CASE_SIZES)}`),
    estilo: z.enum(CASE_STYLES, `estilo do gabinete inválido: use ${orList(CASE_STYLES)}`).optional(),
    lateral: z.enum(CASE_SIDES, `lateral do gabinete inválida: use ${orList(CASE_SIDES)}`).optional(),
    ventoinhas: z
      .literal(CASE_FAN_COUNTS, `ventoinhas do gabinete inválidas: use ${orList(CASE_FAN_COUNTS.map(String))}`)
      .optional(),
    cor: ColorSchema.optional(),
    rgb: z
      .union(
        [z.literal(PC_RGB_FOLLOWS_ROOM), z.string().regex(HEX_COLOR, PC_RGB_MESSAGE).toLowerCase()],
        PC_RGB_MESSAGE,
      )
      .optional(),
    posicao: z
      .enum(PC_POSITIONS, `posição do gabinete inválida: use ${orList(PC_POSITIONS)}`)
      .optional(),
    placa_de_video: GpuSchema.optional(),
    interior: InteriorSchema.optional(),
  })
  .superRefine((item, ctx) => {
    if (item.estilo !== undefined && item.tamanho !== "medio") {
      ctx.addIssue({ code: "custom", path: ["estilo"], message: "o estilo só existe na torre média" });
    }
    if (item.lateral === "fechada" && !caseHasSideChoice(item)) {
      ctx.addIssue({ code: "custom", path: ["lateral"], message: "o panorâmico só tem a lateral de vidro" });
    }
    if (item.ventoinhas !== undefined && !caseHasFans(item)) {
      ctx.addIssue({ code: "custom", path: ["ventoinhas"], message: "este gabinete não tem ventoinhas à mostra" });
    }
  });

/**
 * O primeiro monitor da lista é o principal; o segundo fica do `lado` dele. Sem `suporte`, no pé; sem
 * `papel_de_parede`, a tela padrão. Só o plano vai para retrato.
 */
const MonitorItemSchema = z
  .strictObject({
    slot: z.literal("monitor"),
    formato: z.enum(MONITOR_FORMATS, `formato do monitor inválido: use ${orList(MONITOR_FORMATS)}`),
    tamanho: z.number("tamanho do monitor inválido: use as polegadas do formato"),
    cor: ColorSchema.optional(),
    orientacao: z
      .enum(
        MONITOR_ORIENTATIONS,
        `orientação inválida: use ${MONITOR_ORIENTATIONS.join(" ou ")}`,
      )
      .default("paisagem"),
    suporte: z
      .enum(MONITOR_STANDS, `suporte inválido: use ${orList(MONITOR_STANDS)}`)
      .optional(),
    papel_de_parede: z
      .enum(MONITOR_WALLPAPERS, `papel de parede inválido: use ${orList(MONITOR_WALLPAPERS)}`)
      .optional(),
    lado: z
      .enum(SECOND_MONITOR_SIDES, `lado do segundo monitor inválido: use ${orList(SECOND_MONITOR_SIDES)}`)
      .optional(),
  })
  .superRefine((item, ctx) => {
    const sizes = MONITOR_SIZES[item.formato];
    if (!sizes.includes(item.tamanho)) {
      ctx.addIssue({
        code: "custom",
        path: ["tamanho"],
        message: `tamanho do monitor ${item.formato} inválido: use ${orList(sizes.map(String))} polegadas`,
      });
    }
    if (item.orientacao === "retrato" && !formatAllowsPortrait(item.formato)) {
      ctx.addIssue({ code: "custom", path: ["orientacao"], message: "só o monitor plano fica em retrato" });
    }
  });

const WristRestSchema = z.strictObject({
  cor: ColorSchema.optional(),
});

const KeyboardItemSchema = z.strictObject({
  slot: z.literal("teclado"),
  formato: z.enum(KEYBOARD_FORMATS, `formato inválido: use ${KEYBOARD_FORMATS.join(", ")}`),
  cor: ColorSchema.optional(),
  apoio_pulso: WristRestSchema.optional(),
});

const MouseItemSchema = z.strictObject({
  slot: z.literal("mouse"),
  cor: ColorSchema.optional(),
});

const DeskmatItemSchema = z.strictObject({
  slot: z.literal("tapete"),
  tamanho: z.enum(DESKMAT_SIZES, `tamanho do tapete inválido: use ${orList(DESKMAT_SIZES)}`),
  cor: ColorSchema.optional(),
  desenho: z
    .enum(DESKMAT_PATTERNS, `desenho do tapete inválido: use ${orList(DESKMAT_PATTERNS)}`)
    .optional(),
});

const ChairItemSchema = z.strictObject({
  slot: z.literal("cadeira"),
  tipo: z.enum(CHAIR_TYPES, `tipo de cadeira inválido: use ${orList(CHAIR_TYPES)}`),
  cor: ColorSchema.optional(),
});

const EXTRA_ID = /^[a-z0-9]{1,16}$/;

/**
 * O mesmo tipo pode se repetir. Sem `superficie`, a padrão do tipo (`extraRule` de `edit.ts`). O `id`, único
 * na cena, é a chave estável do extra; sem ele, a chave é o tipo e a posição entre os do mesmo tipo.
 */
const ExtraItemSchema = z
  .strictObject({
    slot: z.literal("extra"),
    id: z.string().regex(EXTRA_ID, "id do extra inválido: use até 16 letras minúsculas ou números").optional(),
    tipo: z.enum(EXTRA_TYPES, `tipo de extra inválido: use ${orList(EXTRA_TYPES)}`),
    variante: z.string().max(MAX_VARIANT_LENGTH).optional(),
    cor: ColorSchema.optional(),
    superficie: z
      .enum(SCENE_SURFACES, `superfície inválida: use ${orList(SCENE_SURFACES)}`)
      .optional(),
  })
  .superRefine((item, ctx) => {
    if (item.variante === undefined) return;
    const ids = variantIdsOf(item.tipo);
    if (!hasVariants(item.tipo)) {
      ctx.addIssue({ code: "custom", path: ["variante"], message: `o extra "${item.tipo}" não tem variante` });
    } else if (!ids.includes(item.variante)) {
      ctx.addIssue({ code: "custom", path: ["variante"], message: `variante inválida: use ${orList(ids)}` });
    }
  });

const SceneItemSchema = z.discriminatedUnion(
  "slot",
  [
    PcItemSchema,
    MonitorItemSchema,
    KeyboardItemSchema,
    MouseItemSchema,
    DeskmatItemSchema,
    ChairItemSchema,
    ExtraItemSchema,
  ],
  {
    error: (issue) =>
      issue.code === "invalid_union"
        ? `slot inválido: use um de ${SLOT_IDS.join(", ")}`
        : undefined,
  },
);

/** No máximo `MAX_SCENE_ITEMS`, com o limite de cada slot; só o segundo monitor tem `lado`. */
const SceneItemsSchema = z
  .array(SceneItemSchema)
  .max(MAX_SCENE_ITEMS, tooManyItemsMessage(MAX_SCENE_ITEMS))
  .superRefine((items, ctx) => {
    const counts = new Map<SlotId, number>();
    const extraIds = new Set<string>();
    items.forEach((item, index) => {
      if (item.slot === "monitor" && item.lado !== undefined && !counts.has("monitor")) {
        ctx.addIssue({ code: "custom", path: [index, "lado"], message: "o lado só existe no segundo monitor" });
      }
      if (item.slot === "extra" && item.id !== undefined) {
        if (extraIds.has(item.id)) {
          ctx.addIssue({ code: "custom", path: [index, "id"], message: `id do extra repetido: "${item.id}"` });
        }
        extraIds.add(item.id);
      }
      const count = (counts.get(item.slot) ?? 0) + 1;
      counts.set(item.slot, count);
      const slotMax = SCENE_SLOT_LIMITS[item.slot];
      if (count === slotMax + 1) {
        ctx.addIssue({
          code: "custom",
          path: [index, "slot"],
          message: `o slot "${item.slot}" aceita no máximo ${slotMax} ${slotMax === 1 ? "item" : "itens"}`,
        });
      }
    });
  });

const QuartoSchema = z.strictObject({
  modelo: ModelIdSchema.default(DEFAULT_ROOM_MODEL),
  cor_parede: ColorSchema,
});

/** A mesa. `gaveteiro` só muda a `desk_120_drawers`; sem o campo, o gaveteiro fica à esquerda. */
const MesaSchema = z.strictObject({
  modelo: ModelIdSchema.default(DEFAULT_DESK_MODEL),
  cor: ColorSchema,
  gaveteiro: z
    .enum(DRAWER_SIDES, `lado do gaveteiro inválido: use ${orList(DRAWER_SIDES)}`)
    .optional(),
});

/** Intensidade da luz colorida do quarto: de 0 (nada) a 1 (a cor domina à noite). */
export const ROOM_LIGHT_INTENSITY_RANGE = { min: 0, max: 1 } as const;
/** Intensidade de quem escolhe a primeira cor da luz do quarto. */
export const DEFAULT_ROOM_LIGHT_INTENSITY = 0.7;

const ROOM_LIGHT_INTENSITY_MESSAGE = `intensidade da luz do quarto inválida: use um número de ${ROOM_LIGHT_INTENSITY_RANGE.min} a ${ROOM_LIGHT_INTENSITY_RANGE.max}`;

/** Luz colorida do quarto: banha parede, chão e mesa, mais forte à noite. */
const AmbienteSchema = z.strictObject({
  cor: ColorSchema,
  intensidade: z
    .number(ROOM_LIGHT_INTENSITY_MESSAGE)
    .min(ROOM_LIGHT_INTENSITY_RANGE.min, ROOM_LIGHT_INTENSITY_MESSAGE)
    .max(ROOM_LIGHT_INTENSITY_RANGE.max, ROOM_LIGHT_INTENSITY_MESSAGE),
});

/** Sem `cor`, as fitas seguem a luz do quarto. O editor tira o campo quando a última fita apaga. */
const FitasSchema = z.strictObject({
  mesa: z.boolean().optional(),
  monitor: z.boolean().optional(),
  prateleira: z.boolean().optional(),
  cor: ColorSchema.optional(),
});

/** O painel hexagonal que segue a luz do quarto (`ambiente.cor`), como sem `cor_painel`. */
export const HEX_PANEL_FOLLOWS_ROOM = "ambiente";

const HEX_PANEL_COLOR_MESSAGE = `cor do painel inválida: use "${HEX_PANEL_FOLLOWS_ROOM}" ou hexadecimal no formato #rrggbb`;

/**
 * Prateleira na parede de fundo, acima da mesa. `painel` liga o painel hexagonal sob ela; sem `cor_painel` (ou
 * com `ambiente`), ele segue a luz do quarto. A fita da borda fica em `fitas.prateleira`.
 */
const PrateleiraSchema = z.strictObject({
  cor: ColorSchema.optional(),
  painel: z.boolean().optional(),
  cor_painel: z
    .union(
      [
        z.literal(HEX_PANEL_FOLLOWS_ROOM),
        z.string().regex(HEX_COLOR, HEX_PANEL_COLOR_MESSAGE).toLowerCase(),
      ],
      HEX_PANEL_COLOR_MESSAGE,
    )
    .optional(),
});

/** A barra de luz que segue a luz do quarto (`ambiente.cor`). */
export const LIGHT_BAR_FOLLOWS_ROOM = "ambiente";

const LIGHT_BAR_COLOR_MESSAGE = `cor da barra de luz inválida: use "${LIGHT_BAR_FOLLOWS_ROOM}" ou hexadecimal no formato #rrggbb`;

/** Barra de luz no topo do monitor principal; sem `cor`, branca quente. Sem monitor, não aparece. */
const BarraLuzSchema = z.strictObject({
  cor: z
    .union(
      [
        z.literal(LIGHT_BAR_FOLLOWS_ROOM),
        z.string().regex(HEX_COLOR, LIGHT_BAR_COLOR_MESSAGE).toLowerCase(),
      ],
      LIGHT_BAR_COLOR_MESSAGE,
    )
    .optional(),
});

/** As peças do quarto vestido (`decoracao`), na ordem do painel. */
export const ROOM_DECOR_PIECES = ["tapete", "banquinho", "painel_ripado"] as const;
export type RoomDecorPiece = (typeof ROOM_DECOR_PIECES)[number];

const DecorPieceSchema = z.strictObject({
  cor: ColorSchema.optional(),
});

const DecoracaoSchema = z.strictObject({
  tapete: DecorPieceSchema.optional(),
  banquinho: DecorPieceSchema.optional(),
  painel_ripado: DecorPieceSchema.optional(),
});

/** A luz em que o setup abre (`luz`); sem o campo, vale a preferência de quem olha. */
export const SCENE_LIGHTS = ["dia", "noite"] as const;

export type SceneLight = (typeof SCENE_LIGHTS)[number];

/**
 * A cena que o site grava e lê. A cena nova não escreve os campos opcionais; um objeto opcional põe a peça
 * pela presença, e sem `cor` vale a padrão da peça.
 */
export const SceneSchema = z.strictObject({
  versao: z.literal(SCENE_VERSION, `versão da cena inválida: este site só abre a versão ${SCENE_VERSION}`),
  quarto: QuartoSchema,
  mesa: MesaSchema,
  ambiente: AmbienteSchema.optional(),
  fitas: FitasSchema.optional(),
  prateleira: PrateleiraSchema.optional(),
  decoracao: DecoracaoSchema.optional(),
  barra_luz: BarraLuzSchema.optional(),
  luz: z.enum(SCENE_LIGHTS, `luz da cena inválida: use ${orList(SCENE_LIGHTS)}`).optional(),
  itens: SceneItemsSchema,
});

export type Scene = z.output<typeof SceneSchema>;
export type SceneItem = Scene["itens"][number];
export type ItemOf<S extends SlotId> = Extract<SceneItem, { slot: S }>;
export type SceneGpu = NonNullable<ItemOf<"pc">["placa_de_video"]>;
/** O interior do PC gravado na cena (só o que a pessoa mudou). */
export type SceneInterior = NonNullable<ItemOf<"pc">["interior"]>;
export type SceneWallShelf = NonNullable<Scene["prateleira"]>;
type SceneLightBar = NonNullable<Scene["barra_luz"]>;
export type LightBarColor = NonNullable<SceneLightBar["cor"]>;
export type PcRgb = NonNullable<ItemOf<"pc">["rgb"]>;

export type ParseSceneResult =
  | { ok: true; scene: Scene }
  | { ok: false; error: string };

const ptBRErrorMap = ptBR().localeError;

const sceneErrorMap: z.core.$ZodErrorMap = (issue) =>
  issue.code === "unrecognized_keys"
    ? describeUnknownKeys(issue.keys)
    : ptBRErrorMap(issue);

/**
 * Entrada de toda cena vinda de fora: valida, preenche os padrões e normaliza as cores. O erro sai em pt-BR,
 * numa linha de até 1.000 caracteres.
 */
export function parseScene(input: unknown): ParseSceneResult {
  if (itemCount(input) > MAX_SCENE_ITEMS) {
    return { ok: false, error: `itens: ${tooManyItemsMessage(MAX_SCENE_ITEMS)}` };
  }
  const result = SceneSchema.safeParse(input, { error: sceneErrorMap });
  return result.success
    ? { ok: true, scene: result.data }
    : { ok: false, error: formatIssues(result.error.issues) };
}

export function createEmptyScene(): Scene {
  return {
    versao: SCENE_VERSION,
    quarto: { modelo: DEFAULT_ROOM_MODEL, cor_parede: NEW_SCENE_WALL_COLOR },
    mesa: { modelo: DEFAULT_DESK_MODEL, cor: DEFAULT_DESK_COLOR },
    itens: [],
  };
}

/** Tamanho da lista de itens, para não validar item por item uma lista enorme. */
function itemCount(input: unknown): number {
  if (typeof input !== "object" || input === null) {
    return 0;
  }
  const { itens } = input as { itens?: unknown };
  return Array.isArray(itens) ? itens.length : 0;
}

function describeUnknownKeys(keys: readonly string[]): string {
  const shown = keys
    .slice(0, MAX_KEYS_IN_MESSAGE)
    .map((key) => JSON.stringify(truncate(key, MAX_KEY_LENGTH)));
  const hidden = keys.length - shown.length;
  const label = keys.length === 1 ? "chave desconhecida" : "chaves desconhecidas";
  const rest = hidden > 0 ? ` e mais ${hidden}` : "";
  return `${label}: ${shown.join(", ")}${rest}`;
}

function formatIssues(issues: readonly z.core.$ZodIssue[]): string {
  const shown = issues.slice(0, MAX_ISSUES_IN_MESSAGE).map((issue) => {
    const path = formatPath(issue.path);
    const text = path ? `${path}: ${issue.message}` : issue.message;
    return truncate(text, MAX_ISSUE_LENGTH);
  });
  const hidden = issues.length - shown.length;
  if (hidden > 0) {
    shown.push(`e mais ${hidden} ${hidden === 1 ? "erro" : "erros"}`);
  }
  return truncate(shown.join("; "), MAX_ERROR_LENGTH);
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((text, key) => {
    if (typeof key === "number") {
      return `${text}[${key}]`;
    }
    return text ? `${text}.${String(key)}` : String(key);
  }, "");
}

/** Corta em `max` caracteres com reticências, sem partir um emoji ao meio. */
function truncate(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "");
  return `${cut}…`;
}
