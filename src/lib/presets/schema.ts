import * as z from "zod";
import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORY_IDS } from "@/lib/catalog/categories";
import { SpecValueSchema } from "@/lib/catalog/product";
import { itemProductIds } from "@/lib/panel/scene-products";
import type { LightingMode } from "@/lib/scene/lighting";
import { ModelIdSchema, ProductIdSchema, SceneSchema, type Scene } from "@/lib/scene/schema";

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
 * O que uma peça do modelo é, para achar a equivalente se o id sair do
 * catálogo: a categoria, o modelo 3D (a família, nos monitores e gabinetes) e
 * as specs que contam na escolha (tamanho, formato), mais a cor do modelo.
 * O teste dos modelos confere que bate com a peça do catálogo.
 */
const PresetPieceSchema = z.strictObject({
  categoria: z.enum(CATEGORY_IDS),
  modelo_3d_id: ModelIdSchema,
  specs: z.record(z.string(), SpecValueSchema).optional(),
  cor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/, "cor inválida: use hexadecimal minúsculo no formato #rrggbb")
    .optional(),
});

export type PresetPiece = z.infer<typeof PresetPieceSchema>;

/**
 * Um modelo de um clique ("Começar de um modelo"): nome e descrição curta
 * (genéricos, sem marca), a vista ao aplicar e a cena inteira, na versão
 * atual. `pecas` descreve cada peça escolhida da cena (itens e peças do
 * PC), sem faltar nem sobrar nenhuma.
 */
export const PresetSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/, "id do modelo inválido: use letras minúsculas, números ou -"),
    nome: z.string().trim().min(1).max(MAX_NAME_LENGTH),
    descricao: z.string().trim().min(1).max(MAX_DESCRIPTION_LENGTH),
    luz: z.enum(PRESET_LIGHTS, `luz inválida: use ${PRESET_LIGHTS.join(" ou ")}`),
    cena: SceneSchema,
    pecas: z.record(ProductIdSchema, PresetPieceSchema),
  })
  .superRefine((preset, ctx) => {
    const used = new Set(itemProductIds(preset.cena.itens));
    for (const id of used) {
      if (!Object.hasOwn(preset.pecas, id)) {
        ctx.addIssue({ code: "custom", path: ["pecas"], message: `falta a peça "${id}" da cena` });
      }
    }
    for (const id of Object.keys(preset.pecas)) {
      if (!used.has(id)) {
        ctx.addIssue({ code: "custom", path: ["pecas", id], message: `a peça "${id}" não está na cena` });
      }
    }
  });

export type Preset = z.output<typeof PresetSchema>;

/**
 * O modelo pronto para o navegador: a cena com as peças que o catálogo tem
 * (as que saíram trocadas pela equivalente), as peças dela para o cache e a
 * amostra de cores.
 */
export interface ResolvedPreset {
  id: string;
  nome: string;
  descricao: string;
  luz: PresetLight;
  cena: Scene;
  produtos: readonly PublicProduct[];
  amostra: readonly string[];
}
