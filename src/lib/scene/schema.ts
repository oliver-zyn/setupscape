import * as z from "zod";
import ptBR from "zod/v4/locales/pt-BR.js";
import { KEYBOARD_FORMATS } from "../models/keyboard-layouts";
import { migrateSceneV1, migrateSceneV2, V1_MONITOR_QUANTITIES } from "./migrate";
import {
  DESKMAT_PATTERNS,
  DRAWER_SIDES,
  MAX_SCENE_ITEMS,
  MONITOR_ORIENTATIONS,
  MONITOR_STANDS,
  MONITOR_WALLPAPERS,
  PC_MAX_STORAGE_DRIVES,
  PC_POSITIONS,
  SCENE_SLOT_LIMITS,
  SCENE_SURFACES,
  SLOT_IDS,
  type SlotId,
} from "./slots";

export type { MonitorOrientation, SlotId } from "./slots";

/** Versão do schema que o site grava; a 1 e a 2 ainda são lidas e migradas ao ler. */
export const SCENE_VERSION = 3;

const DEFAULT_ROOM_MODEL = "room_basic";
const DEFAULT_DESK_MODEL = "desk_120";
/**
 * Parede da cena nova ("Ardósia", um passo mais clara que o azul-noite
 * `#2b2d42` das primeiras rodadas). Só a cena nova usa: a cena salva guarda a
 * própria cor (`quarto.cor_parede` é obrigatória ao ler, sem padrão), então
 * links e setups antigos abrem com a parede de sempre.
 */
export const NEW_SCENE_WALL_COLOR = "#41485d";
const DEFAULT_DESK_COLOR = "#f1f1f1";

const MAX_ISSUES_IN_MESSAGE = 5;
const MAX_ISSUE_LENGTH = 180;
const MAX_ERROR_LENGTH = 1000;
const MAX_KEYS_IN_MESSAGE = 3;
const MAX_KEY_LENGTH = 40;

type SlotLimits = Readonly<Record<SlotId, number>>;

/** Limites de cada slot na versão 2, congelados: dois monitores e três extras. */
const V2_SLOT_LIMITS: SlotLimits = {
  pc: 1,
  monitor: 2,
  teclado: 1,
  mouse: 1,
  tapete: 1,
  cadeira: 1,
  extra: 3,
};

/** Na versão 1, um item de monitor só (com `quantidade`). */
const V1_SLOT_LIMITS: SlotLimits = { ...V2_SLOT_LIMITS, monitor: 1 };

/** Total de itens nas versões 1 e 2 (a lista da v1 já aceitava o total da v2). */
const V2_MAX_ITEMS = SLOT_IDS.reduce((total, slot) => total + V2_SLOT_LIMITS[slot], 0);

function tooManyItemsMessage(maxItems: number): string {
  return `a cena aceita no máximo ${maxItems} itens`;
}

/** As opções de um campo para a mensagem de erro: "a ou b", "a, b ou c". */
function orList(options: readonly string[]): string {
  const last = options.slice(-1).join("");
  const rest = options.slice(0, -1).join(", ");
  return rest ? `${rest} ou ${last}` : last;
}

export const ProductIdSchema = z
  .string()
  .regex(
    /^[a-z0-9][a-z0-9_-]{0,63}$/,
    "id de produto inválido: use até 64 letras minúsculas, números, _ ou -",
  );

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

/** Versão 2: o PC ainda não tinha a cor do RGB (`rgb`). */
const PcConfigV2Schema = z.strictObject({
  cpu: ProductIdSchema.optional(),
  gpu: ProductIdSchema.optional(),
  ram: ProductIdSchema.optional(),
  armazenamento: z.array(ProductIdSchema).max(PC_MAX_STORAGE_DRIVES).optional(),
  fonte: ProductIdSchema.optional(),
  cor: ColorSchema.optional(),
});

/** O RGB das ventoinhas que segue a luz do quarto (`ambiente.cor`). */
export const PC_RGB_FOLLOWS_ROOM = "ambiente";

const PC_RGB_MESSAGE = `cor do RGB inválida: use "${PC_RGB_FOLLOWS_ROOM}" ou hexadecimal no formato #rrggbb`;

/**
 * Cor do RGB das ventoinhas e das faixas do gabinete (versão 3, opcional):
 * uma cor, ou `ambiente` para seguir a luz do quarto. Ausente, o azul padrão
 * do STYLE_KIT, como antes do campo.
 */
const PcConfigSchema = PcConfigV2Schema.extend({
  rgb: z
    .union(
      [z.literal(PC_RGB_FOLLOWS_ROOM), z.string().regex(HEX_COLOR, PC_RGB_MESSAGE).toLowerCase()],
      PC_RGB_MESSAGE,
    )
    .optional(),
});

/** Versão 2: o gabinete ainda não tinha `posicao` (ia sempre no automático). */
const PcItemV2Schema = z.strictObject({
  slot: z.literal("pc"),
  produto_id: ProductIdSchema,
  config: PcConfigV2Schema.default(() => ({})),
});

/**
 * O PC. Sem `posicao`, o gabinete fica no automático (na mesa, à direita, se
 * couber; senão no chão), como nas cenas gravadas antes do campo.
 */
const PcItemSchema = PcItemV2Schema.extend({
  config: PcConfigSchema.default(() => ({})),
  posicao: z
    .enum(PC_POSITIONS, `posição do gabinete inválida: use ${orList(PC_POSITIONS)}`)
    .optional(),
});

/** Versão 2: o monitor ainda não tinha `suporte` (ficava sempre no pé). */
const MonitorItemV2Schema = z.strictObject({
  slot: z.literal("monitor"),
  produto_id: ProductIdSchema,
  orientacao: z
    .enum(
      MONITOR_ORIENTATIONS,
      `orientação inválida: use ${MONITOR_ORIENTATIONS.join(" ou ")}`,
    )
    .default("paisagem"),
});

/**
 * Um monitor; o primeiro da lista é o principal e o segundo fica à direita
 * dele. Sem `suporte`, fica no pé, como nas cenas gravadas antes do campo.
 */
const MonitorItemSchema = MonitorItemV2Schema.extend({
  suporte: z
    .enum(MONITOR_STANDS, `suporte inválido: use ${orList(MONITOR_STANDS)}`)
    .optional(),
  papel_de_parede: z
    .enum(MONITOR_WALLPAPERS, `papel de parede inválido: use ${orList(MONITOR_WALLPAPERS)}`)
    .optional(),
});

/** Versão 1: um item de monitor, com `quantidade` unidades iguais lado a lado. */
const MonitorItemV1Schema = z.strictObject({
  slot: z.literal("monitor"),
  produto_id: ProductIdSchema,
  quantidade: z
    .literal(
      V1_MONITOR_QUANTITIES,
      `quantidade inválida: use ${V1_MONITOR_QUANTITIES.join(" ou ")}`,
    )
    .default(1),
});

function colorableItemSchema<S extends Exclude<SlotId, "pc" | "monitor">>(
  slot: S,
) {
  return z.strictObject({
    slot: z.literal(slot),
    produto_id: ProductIdSchema,
    cor: ColorSchema.optional(),
  });
}

/**
 * Versão 2: o teclado com o formato escolhido no painel, ainda sem o apoio
 * de pulso. Sem `formato`, vale o que o catálogo inferiu da peça ("Auto"),
 * como nas cenas gravadas antes do campo.
 */
const KeyboardItemV2Schema = z.strictObject({
  slot: z.literal("teclado"),
  produto_id: ProductIdSchema,
  cor: ColorSchema.optional(),
  formato: z
    .enum(KEYBOARD_FORMATS, `formato inválido: use ${KEYBOARD_FORMATS.join(", ")}`)
    .optional(),
});

/**
 * Apoio de pulso na frente do teclado (versão 3, opcional): a presença põe o
 * apoio na cena; `cor` é a dele (sem ela, a do catálogo).
 */
const WristRestSchema = z.strictObject({
  cor: ColorSchema.optional(),
});

/** O teclado. Sem `apoio_pulso`, sem apoio, como nas cenas gravadas antes do campo. */
const KeyboardItemSchema = KeyboardItemV2Schema.extend({
  apoio_pulso: WristRestSchema.optional(),
});

/** Versão 1: o teclado ainda não tinha formato. */
const KeyboardItemV1Schema = colorableItemSchema("teclado");

/** Versões 1 e 2: o tapete ainda não tinha desenho. */
const DeskmatItemV2Schema = colorableItemSchema("tapete");

/**
 * O tapete (desk mat ou mousepad). Sem `desenho`, liso, numa cor só, como nas
 * cenas gravadas antes do campo.
 */
const DeskmatItemSchema = DeskmatItemV2Schema.extend({
  desenho: z
    .enum(DESKMAT_PATTERNS, `desenho do tapete inválido: use ${orList(DESKMAT_PATTERNS)}`)
    .optional(),
});

/** Versão 2: o extra ia sempre na superfície da categoria. */
const ExtraItemV2Schema = colorableItemSchema("extra");

/**
 * Um extra. `superficie` diz onde ele fica (mesa, prateleira, chão ou
 * parede); sem o campo, vale a padrão da categoria (`EXTRA_PLACEMENTS` de
 * `edit.ts`), como nas cenas gravadas antes.
 */
const ExtraItemSchema = ExtraItemV2Schema.extend({
  superficie: z
    .enum(SCENE_SURFACES, `superfície inválida: use ${orList(SCENE_SURFACES)}`)
    .optional(),
});

type PcSchema = typeof PcItemSchema | typeof PcItemV2Schema;
type MonitorSchema =
  | typeof MonitorItemSchema
  | typeof MonitorItemV2Schema
  | typeof MonitorItemV1Schema;
type KeyboardSchema =
  | typeof KeyboardItemSchema
  | typeof KeyboardItemV2Schema
  | typeof KeyboardItemV1Schema;
type DeskmatSchema = typeof DeskmatItemSchema | typeof DeskmatItemV2Schema;
type ExtraSchema = typeof ExtraItemSchema | typeof ExtraItemV2Schema;

/** Os itens que mudam de formato entre as versões da cena. */
interface VersionedItemSchemas<
  P extends PcSchema,
  M extends MonitorSchema,
  K extends KeyboardSchema,
  D extends DeskmatSchema,
  E extends ExtraSchema,
> {
  pc: P;
  monitor: M;
  keyboard: K;
  deskmat: D;
  extra: E;
}

function sceneItemSchema<
  P extends PcSchema,
  M extends MonitorSchema,
  K extends KeyboardSchema,
  D extends DeskmatSchema,
  E extends ExtraSchema,
>({ pc, monitor, keyboard, deskmat, extra }: VersionedItemSchemas<P, M, K, D, E>) {
  return z.discriminatedUnion(
    "slot",
    [
      pc,
      monitor,
      keyboard,
      colorableItemSchema("mouse"),
      deskmat,
      colorableItemSchema("cadeira"),
      extra,
    ],
    {
      error: (issue) =>
        issue.code === "invalid_union"
          ? `slot inválido: use um de ${SLOT_IDS.join(", ")}`
          : undefined,
    },
  );
}

/** Itens da cena da versão: no máximo `maxItems`, com o limite de cada slot. */
function sceneItemsSchema<
  P extends PcSchema,
  M extends MonitorSchema,
  K extends KeyboardSchema,
  D extends DeskmatSchema,
  E extends ExtraSchema,
>(schemas: VersionedItemSchemas<P, M, K, D, E>, limits: SlotLimits, maxItems: number) {
  return z
    .array(sceneItemSchema(schemas))
    .max(maxItems, tooManyItemsMessage(maxItems))
    .superRefine((items, ctx) => {
      const counts = new Map<SlotId, number>();
      items.forEach((item, index) => {
        const count = (counts.get(item.slot) ?? 0) + 1;
        counts.set(item.slot, count);
        const slotMax = limits[item.slot];
        if (count === slotMax + 1) {
          ctx.addIssue({
            code: "custom",
            path: [index, "slot"],
            message: `o slot "${item.slot}" aceita no máximo ${slotMax} ${slotMax === 1 ? "item" : "itens"}`,
          });
        }
      });
    });
}

const QuartoSchema = z.strictObject({
  modelo: ModelIdSchema.default(DEFAULT_ROOM_MODEL),
  cor_parede: ColorSchema,
});

/** Versão 2: a mesa ainda não tinha `gaveteiro` (ficava sempre à esquerda). */
const MesaV2Schema = z.strictObject({
  modelo: ModelIdSchema.default(DEFAULT_DESK_MODEL),
  cor: ColorSchema,
});

/**
 * A mesa. `gaveteiro` só muda a `desk_120_drawers`; sem o campo, o gaveteiro
 * fica à esquerda, como nas cenas gravadas antes dele.
 */
const MesaSchema = MesaV2Schema.extend({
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
 * Luz colorida do quarto (versão 3, opcional): a cor que banha parede, chão e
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
 * Fitas de LED (versão 3, opcional): sob o tampo (`mesa`), atrás de cada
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
 * Prateleira flutuante na parede de fundo, acima da mesa (versão 3,
 * opcional): a presença do campo põe a prateleira. `cor` é a da tábua (sem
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
 * Barra de luz no topo do monitor 1 (versão 3, opcional): a presença do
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

/** Uma peça do quarto vestido: a presença a põe na cena; `cor`, a dela (sem ela, a do catálogo). */
const DecorPieceSchema = z.strictObject({
  cor: ColorSchema.optional(),
});

/**
 * O quarto vestido (versão 3, opcional): o tapete felpudo no chão, sob a
 * cadeira e a frente da mesa; o banquinho sob a mesa; o painel ripado na
 * parede de fundo, atrás da mesa. Cada um entra pela presença do campo.
 * Ausente (ou vazio), o quarto fica como antes dele.
 */
const DecoracaoSchema = z.strictObject({
  tapete: DecorPieceSchema.optional(),
  banquinho: DecorPieceSchema.optional(),
  painel_ripado: DecorPieceSchema.optional(),
});

/**
 * A cena da versão atual, a que o site grava. Até 16 extras (vários por
 * superfície, `SCENE_SLOT_LIMITS`), mas o editor põe no máximo
 * `SLOTS.extra.maxItems`. A luz do quarto (`ambiente`), as fitas de LED
 * (`fitas`), a prateleira (`prateleira`), o quarto vestido (`decoracao`), a
 * barra de luz do monitor (`barra_luz`), o desenho do tapete (`desenho`) e o
 * apoio de pulso do teclado (`apoio_pulso`) são opcionais: nem a cena nova
 * nem a migração os escrevem.
 */
export const SceneSchema = z.strictObject({
  versao: z.literal(SCENE_VERSION),
  quarto: QuartoSchema,
  mesa: MesaSchema,
  ambiente: AmbienteSchema.optional(),
  fitas: FitasSchema.optional(),
  prateleira: PrateleiraSchema.optional(),
  decoracao: DecoracaoSchema.optional(),
  barra_luz: BarraLuzSchema.optional(),
  itens: sceneItemsSchema(
    {
      pc: PcItemSchema,
      monitor: MonitorItemSchema,
      keyboard: KeyboardItemSchema,
      deskmat: DeskmatItemSchema,
      extra: ExtraItemSchema,
    },
    SCENE_SLOT_LIMITS,
    MAX_SCENE_ITEMS,
  ),
});

/** A cena como era gravada antes do schema 3: lida só para migrar (`migrate.ts`). */
const SceneV2Schema = z.strictObject({
  versao: z.literal(2),
  quarto: QuartoSchema,
  mesa: MesaV2Schema,
  itens: sceneItemsSchema(
    {
      pc: PcItemV2Schema,
      monitor: MonitorItemV2Schema,
      keyboard: KeyboardItemV2Schema,
      deskmat: DeskmatItemV2Schema,
      extra: ExtraItemV2Schema,
    },
    V2_SLOT_LIMITS,
    V2_MAX_ITEMS,
  ),
});

/** A cena como era gravada antes do schema 2: lida só para migrar (`migrate.ts`). */
const SceneV1Schema = z.strictObject({
  versao: z.literal(1),
  quarto: QuartoSchema,
  mesa: MesaV2Schema,
  itens: sceneItemsSchema(
    {
      pc: PcItemV2Schema,
      monitor: MonitorItemV1Schema,
      keyboard: KeyboardItemV1Schema,
      deskmat: DeskmatItemV2Schema,
      extra: ExtraItemV2Schema,
    },
    V1_SLOT_LIMITS,
    V2_MAX_ITEMS,
  ),
});

export type SceneV1 = z.output<typeof SceneV1Schema>;
export type SceneV2 = z.output<typeof SceneV2Schema>;
export type SceneV2Item = SceneV2["itens"][number];

export type Scene = z.output<typeof SceneSchema>;
export type SceneItem = Scene["itens"][number];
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
export type SceneWristRest = NonNullable<Extract<SceneItem, { slot: "teclado" }>["apoio_pulso"]>;
/** A cor do RGB do PC, quando a cena tem uma: `#rrggbb` ou `ambiente`. */
export type PcRgb = NonNullable<Extract<SceneItem, { slot: "pc" }>["config"]["rgb"]>;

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
 * valida, preenche os padrões e normaliza as cores. Aceita as versões 1 e 2
 * (os setups salvos antes dos schemas 2 e 3), cada uma com o próprio formato,
 * e devolve sempre a versão atual: v1 → v2 → v3. O erro sai em pt-BR, numa
 * linha de até 1.000 caracteres, pronto para mostrar ou registrar.
 */
export function parseScene(input: unknown): ParseSceneResult {
  const version = versionOf(input);
  const maxItems = version === 1 || version === 2 ? V2_MAX_ITEMS : MAX_SCENE_ITEMS;
  if (itemCount(input) > maxItems) {
    return { ok: false, error: `itens: ${tooManyItemsMessage(maxItems)}` };
  }
  if (version === 1) {
    return parseWith(SceneV1Schema, input, (scene) => migrateSceneV2(migrateSceneV1(scene)));
  }
  if (version === 2) {
    return parseWith(SceneV2Schema, input, migrateSceneV2);
  }
  return parseWith(SceneSchema, input, (scene) => scene);
}

function parseWith<S extends z.ZodType>(
  schema: S,
  input: unknown,
  toCurrent: (scene: z.output<S>) => Scene,
): ParseSceneResult {
  const result = schema.safeParse(input, { error: sceneErrorMap });
  return result.success
    ? { ok: true, scene: toCurrent(result.data) }
    : { ok: false, error: formatIssues(result.error.issues) };
}

function versionOf(input: unknown): unknown {
  return typeof input === "object" && input !== null
    ? (input as { versao?: unknown }).versao
    : undefined;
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
