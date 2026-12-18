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

export type { MonitorOrientation, SlotId } from "./slots";

/**
 * Versão do schema que o site grava e lê. A 4 descreve cada peça pelas
 * opções visuais (formato, tamanho, cor, estilo), sem id de produto. As
 * versões antigas não são lidas nem migradas: o setup gravado nelas é
 * ignorado, e o link dele cai no "não encontrado".
 */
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

/** As opções de um campo para a mensagem de erro: "a ou b", "a, b ou c". */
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

/** Liga e desliga do RGB de uma peça de dentro: sem o campo, aceso; `false` apaga. */
const RgbSwitchSchema = z.boolean("RGB da peça inválido: use true ou false").optional();

/**
 * A placa de vídeo dentro do gabinete, vista pelo vidro: 1, 2 ou 3
 * ventoinhas, ou a de turbina (`turbina`, com 1); a cor (sem ela, a padrão
 * da peça); a montagem (sem ela, no slot da placa-mãe; `vertical`, no
 * suporte, onde o gabinete tem) e o RGB (sem ele, aceso).
 */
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

/** Campos que só existem no water cooler. */
const WATER_COOLER_FIELDS = ["radiador", "lugar", "bomba"] as const;

/**
 * O interior do PC (tarefa 013), visto pelo vidro e no modo "Ver por
 * dentro". Cada campo é opcional e, sem ele, vale o padrão do gabinete: a
 * maior placa-mãe que cabe, preta; o cooler de torre (o baixo onde a torre
 * não cabe), aceso; 2 pentes de memória acesos; a fonte preta; ventoinhas
 * acesas em todos os lugares livres; sem cabos extensores. O que não cabe no
 * gabinete não é erro: a cena desenha o mais próximo que cabe
 * (`pieces/interior.ts`), e o editor ajusta ao trocar de gabinete.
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
  /** Cabos extensores trançados: a presença os põe; `cor`, a deles (sem ela, a padrão). */
  cabos: z.strictObject({ cor: ColorSchema.optional() }).optional(),
});

/**
 * O PC: o gabinete pelo tamanho e, na torre média, pelo estilo (sem ele, o
 * clássico); a lateral (sem ela, de vidro); as ventoinhas à mostra nos
 * gabinetes que têm (sem o campo, as 3); a cor (sem ela, a padrão); o RGB
 * (uma cor, ou `ambiente` para seguir a luz do quarto; sem ele, o azul
 * padrão do STYLE_KIT); a posição (sem ela, o automático: na mesa, à
 * direita, se couber; senão no chão), a placa de vídeo, opcional, e o
 * interior (sem ele, o padrão do gabinete).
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
 * Um monitor; o primeiro da lista é o principal e o segundo fica ao lado
 * dele, do `lado` escolhido (sem o campo, à direita; o principal nunca tem o
 * campo, `SceneItemsSchema`). O formato escolhe o modelo e as polegadas, a
 * escala sobre ele (só as do formato). Sem `suporte`, fica no pé; sem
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

/**
 * Apoio de pulso na frente do teclado (opcional): a presença põe o apoio na
 * cena; `cor` é a dele (sem ela, a padrão da peça).
 */
const WristRestSchema = z.strictObject({
  cor: ColorSchema.optional(),
});

/** O teclado pelo formato, a cor e o apoio de pulso (sem ele, sem apoio). */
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

/**
 * O tapete (mousepad ou desk mat) pelo tamanho, a cor e o desenho (sem ele,
 * liso, numa cor só).
 */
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

/** Id de um extra: letras minúsculas e números, gerado ao adicionar. */
const EXTRA_ID = /^[a-z0-9]{1,16}$/;

/**
 * Um extra pelo tipo e pela variante do tipo (sem ela, a primeira), a cor e
 * onde ele fica: `superficie` (mesa, prateleira, chão ou parede); sem o
 * campo, a padrão do tipo e da variante (`extraRule` de `edit.ts`). O mesmo
 * tipo pode se repetir. O `id` (opcional, único na cena) é a chave estável
 * dele: sem o campo, a chave é o tipo e a posição entre os do mesmo tipo.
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

/**
 * Itens da cena: no máximo `MAX_SCENE_ITEMS`, com o limite de cada slot. O
 * `lado` é só do segundo monitor: o primeiro da lista (o principal) não o tem.
 */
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

/**
 * Luz colorida do quarto (opcional): a cor que banha parede, chão e
 * mesa, mais forte à noite, e a intensidade. Ausente, a cena fica sem luz
 * colorida, como antes dela.
 */
const AmbienteSchema = z.strictObject({
  cor: ColorSchema,
  intensidade: z
    .number(ROOM_LIGHT_INTENSITY_MESSAGE)
    .min(ROOM_LIGHT_INTENSITY_RANGE.min, ROOM_LIGHT_INTENSITY_MESSAGE)
    .max(ROOM_LIGHT_INTENSITY_RANGE.max, ROOM_LIGHT_INTENSITY_MESSAGE),
});

/**
 * Fitas de LED (opcional): sob o tampo (`mesa`), atrás de cada
 * monitor desenhado (`monitor`) e a cor delas. Sem `cor`, seguem a luz do
 * quarto. O editor tira o campo quando a última fita apaga; ausente, a cena
 * fica sem fitas, como antes dele.
 */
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
 * Prateleira flutuante na parede de fundo, acima da mesa (opcional): a
 * presença do campo põe a prateleira. `cor` é a da tábua (sem
 * ela, o branco padrão), `painel` liga o painel hexagonal de LED sob ela e
 * `cor_painel` é a luz dele (sem ela, ou com `ambiente`, segue a luz do
 * quarto, como as fitas). A fita na borda dela fica em `fitas.prateleira`.
 * Ausente, a parede fica sem prateleira, como antes dela.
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

/**
 * Barra de luz no topo do monitor 1 (opcional): a presença do
 * campo põe a barra. `cor` é a luz dela: uma cor, ou `ambiente` para seguir
 * a luz do quarto; sem ela, a branca quente padrão. Sem monitor na cena, a
 * barra não aparece. Ausente, a cena fica sem barra, como antes dela.
 */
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

/** Uma peça do quarto vestido: a presença a põe na cena; `cor`, a dela (sem ela, a padrão da peça). */
const DecorPieceSchema = z.strictObject({
  cor: ColorSchema.optional(),
});

/**
 * O quarto vestido (opcional): o tapete felpudo no chão, sob a
 * cadeira e a frente da mesa; o banquinho sob a mesa; o painel ripado na
 * parede de fundo, atrás da mesa. Cada um entra pela presença do campo.
 * Ausente (ou vazio), o quarto fica como antes dele.
 */
const DecoracaoSchema = z.strictObject({
  tapete: DecorPieceSchema.optional(),
  banquinho: DecorPieceSchema.optional(),
  painel_ripado: DecorPieceSchema.optional(),
});

/** A luz em que o setup abre: de dia ou de noite. */
export const SCENE_LIGHTS = ["dia", "noite"] as const;

export type SceneLight = (typeof SCENE_LIGHTS)[number];

/**
 * A cena, a que o site grava e lê. Até 16 extras (vários por superfície,
 * `SCENE_SLOT_LIMITS`), mas o editor põe no máximo `SLOTS.extra.maxItems`.
 * A luz do quarto (`ambiente`), as fitas de LED (`fitas`), a prateleira
 * (`prateleira`), o quarto vestido (`decoracao`) e a barra de luz do monitor
 * (`barra_luz`) são opcionais: a cena nova não os escreve. A luz da cena
 * (`luz`, dia ou noite) também: sem ela, vale a preferência de quem olha.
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
/** O item de um slot. */
export type ItemOf<S extends SlotId> = Extract<SceneItem, { slot: S }>;
/** A placa de vídeo do PC, quando a cena tem uma. */
export type SceneGpu = NonNullable<ItemOf<"pc">["placa_de_video"]>;
/** O interior do PC gravado na cena (só o que a pessoa mudou). */
export type SceneInterior = NonNullable<ItemOf<"pc">["interior"]>;
/** A luz colorida do quarto, quando a cena tem uma. */
export type SceneAmbient = NonNullable<Scene["ambiente"]>;
/** As fitas de LED, quando a cena tem alguma. */
export type SceneLedStrips = NonNullable<Scene["fitas"]>;
/** A prateleira flutuante, quando a cena tem uma. */
export type SceneWallShelf = NonNullable<Scene["prateleira"]>;
/** O quarto vestido, quando a cena tem o campo. */
export type SceneRoomDecor = NonNullable<Scene["decoracao"]>;
/** A barra de luz do monitor, quando a cena tem uma. */
export type SceneLightBar = NonNullable<Scene["barra_luz"]>;
/** A cor da barra de luz, quando a cena tem uma: `#rrggbb` ou `ambiente`. */
export type LightBarColor = NonNullable<SceneLightBar["cor"]>;
/** O apoio de pulso do teclado, quando a cena tem um. */
export type SceneWristRest = NonNullable<ItemOf<"teclado">["apoio_pulso"]>;
/** A cor do RGB do PC, quando a cena tem uma: `#rrggbb` ou `ambiente`. */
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
 * Porta de entrada de toda cena vinda de fora (link público, arquivo, API):
 * valida, preenche os padrões e normaliza as cores. Só a versão atual é
 * aceita. O erro sai em pt-BR, numa linha de até 1.000 caracteres, pronto
 * para mostrar ou registrar.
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
