import * as z from "zod";
import { ModelIdSchema, ProductIdSchema } from "../scene/schema";
import { CATEGORY_IDS } from "./categories";

/** Id de peça importada: o `opendb_id` da base, UUID em minúsculas. */
export const IMPORTED_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const PRODUCT_SOURCES = ["buildcores-open-db", "manual"] as const;

export const ImportedIdSchema = z
  .string()
  .regex(IMPORTED_ID_PATTERN, "id importado inválido: use o opendb_id (UUID em minúsculas)");

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "cor inválida: use hexadecimal no formato #rrggbb");

/** Limites de um valor de spec: texto curto e listas pequenas, para o catálogo seguir leve. */
export const SPEC_TEXT_MAX = 120;
export const SPEC_LIST_MAX = 20;
export const PRODUCT_NAME_MAX = 200;

const SpecTextSchema = z.string().max(SPEC_TEXT_MAX);

export const SpecValueSchema = z.union([
  SpecTextSchema,
  z.number(),
  z.boolean(),
  z.array(SpecTextSchema).max(SPEC_LIST_MAX),
]);

export type SpecValue = z.infer<typeof SpecValueSchema>;

const SpecKeySchema = z
  .string()
  .regex(/^[a-z0-9_]{1,40}$/, "chave de spec inválida: use letras minúsculas, números ou _");

export const SpecsSchema = z.record(SpecKeySchema, SpecValueSchema);

/** Razão sobre a medida nominal do modelo-base (1 = tamanho do modelo). */
const ScaleRatioSchema = z.number().min(0.1).max(5);

export const Params3dSchema = z.strictObject({
  cor: HexColorSchema.optional(),
  escala: z
    .strictObject({
      x: ScaleRatioSchema.optional(),
      y: ScaleRatioSchema.optional(),
      z: ScaleRatioSchema.optional(),
    })
    .optional(),
  partes: z
    .record(
      z.string().regex(/^part_[a-z0-9_]+$/, "parte inválida: use o nome do objeto part_*"),
      z.boolean(),
    )
    .optional(),
});

export type Params3d = z.infer<typeof Params3dSchema>;

export const ProductSchema = z
  .strictObject({
    id: ProductIdSchema,
    categoria: z.enum(CATEGORY_IDS),
    nome: z.string().trim().min(1).max(PRODUCT_NAME_MAX),
    marca: z.string().trim().min(1).max(100),
    specs: SpecsSchema,
    modelo_3d_id: ModelIdSchema.nullable(),
    params_3d: Params3dSchema,
    fonte: z.enum(PRODUCT_SOURCES),
  })
  .superRefine((product, ctx) => {
    const imported = IMPORTED_ID_PATTERN.test(product.id);
    if (product.fonte === "buildcores-open-db" && !imported) {
      ctx.addIssue({
        code: "custom",
        path: ["id"],
        message: "peça importada usa o opendb_id (UUID em minúsculas) como id",
      });
    }
    if (product.fonte === "manual" && imported) {
      ctx.addIssue({
        code: "custom",
        path: ["id"],
        message: "peça manual usa um slug próprio, não um UUID",
      });
    }
  });

export type Product = z.infer<typeof ProductSchema>;

/** Formato de cada arquivo de produtos em `data/catalog/`. */
export const CatalogFileSchema = z.strictObject({
  _leia_me: z.string().optional(),
  produtos: z.array(ProductSchema),
});

export type CatalogFile = z.infer<typeof CatalogFileSchema>;
