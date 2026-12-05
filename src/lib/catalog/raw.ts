import * as z from "zod";
import { UUID_PATTERN } from "./product";

/**
 * Schemas dos registros da buildcores-open-db, só com os campos que o
 * catálogo usa. Campos essenciais são obrigatórios: sem eles o registro é
 * inválido. Os demais aceitam null ou ausência e, se vierem com tipo errado,
 * são ignorados em vez de derrubar o registro inteiro.
 */
function optional<T extends z.ZodType>(schema: T) {
  return schema.nullish().catch(undefined);
}

const OptionalStringList = optional(z.array(z.string()));

const RawBaseSchema = z.object({
  opendb_id: z
    .string()
    .regex(UUID_PATTERN)
    .transform((id) => id.toLowerCase()),
  metadata: z.object({
    name: z.string(),
    manufacturer: z.string(),
    releaseYear: optional(z.number()),
  }),
});

export const RawCpuSchema = RawBaseSchema.extend({
  socket: z.string().min(1),
  microarchitecture: optional(z.string()),
  cores: z.object({
    total: z.number().int().positive(),
    threads: z.number().int().positive(),
  }),
  clocks: optional(
    z.object({
      performance: optional(
        z.object({ base: optional(z.number()), boost: optional(z.number()) }),
      ),
    }),
  ),
  specifications: optional(
    z.object({
      tdp: optional(z.number()),
      integratedGraphics: optional(z.object({ model: optional(z.string()) })),
      memory: optional(z.object({ types: OptionalStringList })),
    }),
  ),
});

export const RawGpuSchema = RawBaseSchema.extend({
  chipset_manufacturer: z.string().min(1),
  chipset: z.string().min(1),
  memory: z.number().positive(),
  memory_type: optional(z.string()),
  length: optional(z.number()),
  total_slot_width: optional(z.number()),
  cooling: optional(z.string()),
  color: OptionalStringList,
  tdp: optional(z.number()),
});

export const RawRamSchema = RawBaseSchema.extend({
  ram_type: z.string().min(1),
  form_factor: z.string().min(1),
  capacity: z.number().positive(),
  speed: z.number().positive(),
  modules: z.object({
    quantity: z.number().int().positive(),
    capacity_gb: z.number().positive(),
  }),
  cas_latency: optional(z.number()),
  ecc: optional(z.string()),
  registered: optional(z.string()),
  rgb: optional(z.boolean()),
  lighting: OptionalStringList,
});

export const RawStorageSchema = RawBaseSchema.extend({
  storage_type: z.string().min(1),
  form_factor: z.string().min(1),
  interface: z.string().min(1),
  capacity: z.number().positive(),
  nvme: optional(z.boolean()),
});

export const RawPsuSchema = RawBaseSchema.extend({
  wattage: z.number().positive(),
  form_factor: optional(z.string()),
  efficiency_rating: optional(z.string()),
  modular: optional(z.string()),
});

export const RawPcCaseSchema = RawBaseSchema.extend({
  form_factor: z.string().min(1),
  supported_motherboard_form_factors: OptionalStringList,
  side_panel: optional(z.string()),
  has_transparent_side_panel: optional(z.boolean()),
  color: OptionalStringList,
  max_video_card_length: optional(z.number()),
});

export const RawMonitorSchema = RawBaseSchema.extend({
  screen_size: z.number().positive(),
  refresh_rate: z.number().positive(),
  resolution: z.object({
    horizontalRes: z.number().int().positive(),
    verticalRes: z.number().int().positive(),
  }),
  aspect_ratio: optional(z.string()),
  panel_type: optional(z.string()),
  response_time: optional(z.number()),
  color: OptionalStringList,
});

export const RawKeyboardSchema = RawBaseSchema.extend({
  size: optional(z.string()),
  size_other: optional(z.string()),
  switch_type: optional(z.string()),
  connectivity: OptionalStringList,
});

export const RawMouseSchema = RawBaseSchema.extend({
  connectivity: OptionalStringList,
  max_dpi: optional(z.number()),
  weight: optional(z.number()),
  sensor: optional(z.string()),
});

export const RawChairSchema = RawBaseSchema;

export const RawHeadsetSchema = RawBaseSchema.extend({
  connection_types: OptionalStringList,
  has_microphone: optional(z.boolean()),
});

export type RawBase = z.infer<typeof RawBaseSchema>;
export type RawCpu = z.infer<typeof RawCpuSchema>;
export type RawGpu = z.infer<typeof RawGpuSchema>;
export type RawRam = z.infer<typeof RawRamSchema>;
export type RawStorage = z.infer<typeof RawStorageSchema>;
export type RawPsu = z.infer<typeof RawPsuSchema>;
export type RawPcCase = z.infer<typeof RawPcCaseSchema>;
export type RawMonitor = z.infer<typeof RawMonitorSchema>;
export type RawKeyboard = z.infer<typeof RawKeyboardSchema>;
export type RawMouse = z.infer<typeof RawMouseSchema>;
export type RawHeadset = z.infer<typeof RawHeadsetSchema>;
