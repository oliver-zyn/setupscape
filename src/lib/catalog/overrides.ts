import * as z from "zod";
import { ModelIdSchema } from "../scene/schema";
import { applyCaseTypeOverride } from "./case-type";
import { applyChairTypeOverride } from "./chair-type";
import { applyKeyboardLayoutOverride } from "./keyboard-layout";
import { applyMonitorClassOverride } from "./monitor-class";
import {
  ImportedIdSchema,
  PRODUCT_NAME_MAX,
  Params3dSchema,
  type Product,
  ProductSchema,
  SpecValueSchema,
} from "./product";

/**
 * Correção manual de uma peça importada, aplicada pelo seed por cima do
 * registro da base. Só os campos presentes mudam:
 * - `nome`, `marca`, `modelo_3d_id` e `params_3d` substituem o valor inteiro;
 * - `specs` mescla chave a chave, e `null` remove a chave;
 * - `excluir: true` tira a peça do catálogo.
 * Num teclado, `specs.layout` também troca o `formato` e o `modelo_3d_id`
 * (veja keyboard-layout.ts); numa cadeira, `specs.tipo` troca o
 * `modelo_3d_id` (veja chair-type.ts); num monitor, `specs.curvo`,
 * `proporcao`, `resolucao` ou `tamanho_pol` trocam o `modelo_3d_id` e a
 * escala (veja monitor-class.ts); num gabinete, `specs.tipo`, `frente` ou
 * `ventoinhas_frontais` trocam o `modelo_3d_id` e as partes (veja
 * case-type.ts). O que a própria correção trouxer vale mais.
 */
export const ProductOverrideSchema = z.strictObject({
  nome: z.string().trim().min(1).max(PRODUCT_NAME_MAX).optional(),
  marca: z.string().trim().min(1).max(100).optional(),
  specs: z.record(z.string(), SpecValueSchema.nullable()).optional(),
  modelo_3d_id: ModelIdSchema.nullable().optional(),
  params_3d: Params3dSchema.optional(),
  excluir: z.literal(true).optional(),
});

export type ProductOverride = z.infer<typeof ProductOverrideSchema>;

export const OverridesFileSchema = z.strictObject({
  _leia_me: z.array(z.string()).optional(),
  overrides: z.record(ImportedIdSchema, ProductOverrideSchema),
});

export interface OverridesResult {
  products: Product[];
  applied: string[];
  excluded: string[];
  /** Ids de override sem peça correspondente (filtrada, removida da base ou digitada errado). */
  unknown: string[];
}

function mergeSpecs(
  specs: Product["specs"],
  changes: NonNullable<ProductOverride["specs"]>,
): Product["specs"] {
  const merged = { ...specs };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

/**
 * Layout de teclado, tipo de cadeira, classe de monitor ou tipo de gabinete
 * corrigidos, com o modelo que segue cada um; valor fora da lista gera erro
 * com o id da peça.
 */
function withModelChoice(product: Product, override: ProductOverride): Product {
  const choices = [
    applyKeyboardLayoutOverride,
    applyChairTypeOverride,
    applyMonitorClassOverride,
    applyCaseTypeOverride,
  ];
  try {
    return choices.reduce((current, apply) => apply(current, override), product);
  } catch (error) {
    throw new Error(`override de ${product.id}: ${(error as Error).message}`);
  }
}

/** Aplica as correções. Uma correção que deixe a peça inválida gera erro. */
export function applyOverrides(
  products: readonly Product[],
  overrides: Readonly<Record<string, ProductOverride>>,
): OverridesResult {
  const result: OverridesResult = { products: [], applied: [], excluded: [], unknown: [] };
  const seen = new Set<string>();

  for (const product of products) {
    const override = overrides[product.id];
    if (!override) {
      result.products.push(product);
      continue;
    }
    seen.add(product.id);
    if (override.excluir) {
      result.excluded.push(product.id);
      continue;
    }
    const { specs, ...fields } = override;
    const merged = { ...product, ...fields, specs: specs ? mergeSpecs(product.specs, specs) : product.specs };
    const corrected = ProductSchema.safeParse(withModelChoice(merged, override));
    if (!corrected.success) {
      throw new Error(
        `override de ${product.id} deixa a peça inválida: ${corrected.error.issues[0]?.message ?? ""}`,
      );
    }
    result.products.push(corrected.data);
    result.applied.push(product.id);
  }

  result.unknown = Object.keys(overrides).filter((id) => !seen.has(id));
  return result;
}
