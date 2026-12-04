import * as z from "zod";
import ptBR from "zod/v4/locales/pt-BR.js";
import {
  MAX_SCENE_ITEMS,
  MONITOR_QUANTITIES,
  PC_MAX_STORAGE_DRIVES,
  SLOT_IDS,
  SLOTS,
  type SlotId,
} from "./slots";

export type { SlotId } from "./slots";

const DEFAULT_ROOM_MODEL = "room_basic";
const DEFAULT_DESK_MODEL = "desk_120";
const DEFAULT_WALL_COLOR = "#2b2d42";
const DEFAULT_DESK_COLOR = "#f1f1f1";

const MAX_ISSUES_IN_MESSAGE = 5;
const MAX_ISSUE_LENGTH = 180;
const MAX_ERROR_LENGTH = 1000;
const MAX_KEYS_IN_MESSAGE = 3;
const MAX_KEY_LENGTH = 40;

const TOO_MANY_ITEMS_MESSAGE = `a cena aceita no máximo ${MAX_SCENE_ITEMS} itens`;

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

const ColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "cor inválida: use hexadecimal no formato #rrggbb")
  .toLowerCase();

const PcConfigSchema = z.strictObject({
  cpu: ProductIdSchema.optional(),
  gpu: ProductIdSchema.optional(),
  ram: ProductIdSchema.optional(),
  armazenamento: z.array(ProductIdSchema).max(PC_MAX_STORAGE_DRIVES).optional(),
  fonte: ProductIdSchema.optional(),
  cor: ColorSchema.optional(),
});

const PcItemSchema = z.strictObject({
  slot: z.literal("pc"),
  produto_id: ProductIdSchema,
  config: PcConfigSchema.default(() => ({})),
});

const MonitorItemSchema = z.strictObject({
  slot: z.literal("monitor"),
  produto_id: ProductIdSchema,
  quantidade: z
    .literal(
      MONITOR_QUANTITIES,
      `quantidade inválida: use ${MONITOR_QUANTITIES.join(" ou ")}`,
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

const SceneItemSchema = z.discriminatedUnion(
  "slot",
  [
    PcItemSchema,
    MonitorItemSchema,
    colorableItemSchema("teclado"),
    colorableItemSchema("mouse"),
    colorableItemSchema("tapete"),
    colorableItemSchema("cadeira"),
    colorableItemSchema("extra"),
  ],
  {
    error: (issue) =>
      issue.code === "invalid_union"
        ? `slot inválido: use um de ${SLOT_IDS.join(", ")}`
        : undefined,
  },
);

const SceneItemsSchema = z
  .array(SceneItemSchema)
  .max(MAX_SCENE_ITEMS, TOO_MANY_ITEMS_MESSAGE)
  .superRefine((items, ctx) => {
    const counts = new Map<SlotId, number>();
    items.forEach((item, index) => {
      const count = (counts.get(item.slot) ?? 0) + 1;
      counts.set(item.slot, count);
      const { maxItems } = SLOTS[item.slot];
      if (count === maxItems + 1) {
        ctx.addIssue({
          code: "custom",
          path: [index, "slot"],
          message: `o slot "${item.slot}" aceita no máximo ${maxItems} ${maxItems === 1 ? "item" : "itens"}`,
        });
      }
    });
  });

export const SceneSchema = z.strictObject({
  versao: z.literal(1),
  quarto: z.strictObject({
    modelo: ModelIdSchema.default(DEFAULT_ROOM_MODEL),
    cor_parede: ColorSchema,
  }),
  mesa: z.strictObject({
    modelo: ModelIdSchema.default(DEFAULT_DESK_MODEL),
    cor: ColorSchema,
  }),
  itens: SceneItemsSchema,
});

export type Scene = z.output<typeof SceneSchema>;
export type SceneItem = Scene["itens"][number];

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
 * valida, preenche os padrões e normaliza as cores. O erro sai em pt-BR, numa
 * linha de até 1.000 caracteres, pronto para mostrar ou registrar.
 */
export function parseScene(input: unknown): ParseSceneResult {
  if (hasTooManyItems(input)) {
    return { ok: false, error: `itens: ${TOO_MANY_ITEMS_MESSAGE}` };
  }
  const result = SceneSchema.safeParse(input, { error: sceneErrorMap });
  if (result.success) {
    return { ok: true, scene: result.data };
  }
  return { ok: false, error: formatIssues(result.error.issues) };
}

export function createEmptyScene(): Scene {
  return {
    versao: 1,
    quarto: { modelo: DEFAULT_ROOM_MODEL, cor_parede: DEFAULT_WALL_COLOR },
    mesa: { modelo: DEFAULT_DESK_MODEL, cor: DEFAULT_DESK_COLOR },
    itens: [],
  };
}

/** Evita validar item por item uma lista enorme vinda de fora. */
function hasTooManyItems(input: unknown): boolean {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const { itens } = input as { itens?: unknown };
  return Array.isArray(itens) && itens.length > MAX_SCENE_ITEMS;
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
