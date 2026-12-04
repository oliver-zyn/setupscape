import * as z from "zod";
import ptBR from "zod/v4/locales/pt-BR.js";
import { ModelIdSchema } from "@/lib/scene/schema";
import { MODEL_AXES, MODEL_CATEGORIES } from "./contract";

const MAX_ISSUES_IN_MESSAGE = 5;

const PartNameSchema = z
  .string()
  .regex(/^part_[a-z0-9_]+$/, "parte inválida: use o nome do objeto part_*");

const SocketNameSchema = z
  .string()
  .regex(/^socket_[a-z0-9_]+$/, "encaixe inválido: use o nome do empty socket_*");

const DimensionSchema = z.number().positive();

/**
 * Objetos sem `strict`: chaves novas que o modelador acrescentar não quebram
 * o site e são descartadas, então só o que o contrato prevê chega à cena.
 */
const ModelEntrySchema = z
  .object({
    id: ModelIdSchema,
    file: z.string(),
    category: z.enum(MODEL_CATEGORIES),
    triangles: z.int().nonnegative(),
    size_kb: z.number().nonnegative(),
    dimensions_m: z.object({
      x: DimensionSchema,
      y: DimensionSchema,
      z: DimensionSchema,
    }),
    params: z.object({
      color: z.boolean(),
      scale_axes: z
        .array(z.enum(MODEL_AXES))
        .refine(isUnique, "eixo repetido em scale_axes"),
      parts: z.array(PartNameSchema).refine(isUnique, "parte repetida"),
    }),
    sockets: z.array(SocketNameSchema).refine(isUnique, "encaixe repetido"),
  })
  .superRefine((entry, ctx) => {
    const expected = `${entry.id}.glb`;
    if (entry.file !== expected) {
      ctx.addIssue({
        code: "custom",
        path: ["file"],
        message: `arquivo inválido: o modelo "${entry.id}" usa "${expected}"`,
      });
    }
  });

export const ModelManifestSchema = z.object({
  version: z.literal(1),
  models: z.array(ModelEntrySchema).superRefine((models, ctx) => {
    const seen = new Set<string>();
    models.forEach((model, index) => {
      if (seen.has(model.id)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: `id repetido: "${model.id}"`,
        });
      }
      seen.add(model.id);
    });
  }),
});

export type ModelManifest = z.output<typeof ModelManifestSchema>;
export type ModelEntry = ModelManifest["models"][number];

export type ParseModelManifestResult =
  | { ok: true; manifest: ModelManifest }
  | { ok: false; error: string };

const ptBRErrorMap = ptBR().localeError;

/**
 * Valida o manifesto lido de `public/models/manifest.json`. O erro sai em
 * pt-BR, numa linha com o caminho de cada problema, para o console do servidor.
 */
export function parseModelManifest(input: unknown): ParseModelManifestResult {
  const result = ModelManifestSchema.safeParse(input, { error: ptBRErrorMap });
  if (result.success) {
    return { ok: true, manifest: result.data };
  }
  return { ok: false, error: formatIssues(result.error.issues) };
}

function isUnique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

function formatIssues(issues: readonly z.core.$ZodIssue[]): string {
  const shown = issues.slice(0, MAX_ISSUES_IN_MESSAGE).map((issue) => {
    const path = formatPath(issue.path);
    return path ? `${path}: ${issue.message}` : issue.message;
  });
  const hidden = issues.length - shown.length;
  if (hidden > 0) {
    shown.push(`e mais ${hidden} ${hidden === 1 ? "erro" : "erros"}`);
  }
  return shown.join("; ");
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((text, key) => {
    if (typeof key === "number") {
      return `${text}[${key}]`;
    }
    return text ? `${text}.${String(key)}` : String(key);
  }, "");
}
