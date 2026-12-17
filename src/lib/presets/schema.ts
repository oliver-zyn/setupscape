import * as z from "zod";
import type { LightingMode } from "@/lib/scene/lighting";
import { SceneSchema } from "@/lib/scene/schema";

/** A vista que o modelo pede ao ser aplicado: de dia ou de noite. */
export const PRESET_LIGHTS = ["dia", "noite"] as const;

export type PresetLight = (typeof PRESET_LIGHTS)[number];

/** A vista da cena (`LightingMode`) de cada luz do modelo. */
export const PRESET_LIGHTING: Readonly<Record<PresetLight, LightingMode>> = {
  dia: "day",
  noite: "night",
};

const MAX_NAME_LENGTH = 40;
const MAX_DESCRIPTION_LENGTH = 120;

/**
 * Um modelo de um clique ("Começar de um modelo"): nome e descrição curta
 * (genéricos, sem marca), a vista ao aplicar e a cena inteira, na versão
 * atual.
 */
export const PresetSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/, "id do modelo inválido: use letras minúsculas, números ou -"),
  nome: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  descricao: z.string().trim().min(1).max(MAX_DESCRIPTION_LENGTH),
  luz: z.enum(PRESET_LIGHTS, `luz inválida: use ${PRESET_LIGHTS.join(" ou ")}`),
  cena: SceneSchema,
});

export type Preset = z.output<typeof PresetSchema>;

/** O modelo pronto para o editor: com a amostra de cores da lista. */
export interface EditorPreset extends Preset {
  amostra: readonly string[];
}
