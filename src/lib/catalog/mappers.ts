import type * as z from "zod";
import type { ImportedCategoryId } from "./categories";
import {
  type Draft,
  type Filtered,
  filtered,
  mapChair,
  mapCpu,
  mapGpu,
  mapHeadset,
  mapKeyboard,
  mapMonitor,
  mapMouse,
  mapPcCase,
  mapPsu,
  mapRam,
  mapStorage,
} from "./drafts";
import { LISTING_NOISE, MAX_NAME_LENGTH } from "./filters";
import { type Product, ProductSchema, type SpecValue } from "./product";
import {
  type RawBase,
  RawChairSchema,
  RawCpuSchema,
  RawGpuSchema,
  RawHeadsetSchema,
  RawKeyboardSchema,
  RawMonitorSchema,
  RawMouseSchema,
  RawPcCaseSchema,
  RawPsuSchema,
  RawRamSchema,
  RawStorageSchema,
} from "./raw";

export type MapResult =
  | { kind: "ok"; product: Product }
  | { kind: "filtered"; reason: string }
  | { kind: "invalid"; reason: string };

/** Remove símbolos de marca registrada e espaços repetidos. */
export function cleanName(value: string): string {
  return value.replace(/[™®©]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Nomes de gabinete na base descrevem painel e portas depois de "with"
 * ("... Mid Tower Black with Tempered Glass Side Panel and USB 3.2 ...").
 * Isso já está nas specs, então sai do nome. Se dois gabinetes ficarem com o
 * mesmo nome, o importador põe o painel ou a cor entre parênteses (variants.ts).
 */
function shortenName(category: ImportedCategoryId, name: string): string {
  return category === "pc_case" ? name.replace(/\s+with\s.*$/i, "") : name;
}

function compactSpecs(specs: Draft["specs"]): Record<string, SpecValue> {
  return Object.fromEntries(
    Object.entries(specs).filter((entry): entry is [string, SpecValue] => entry[1] != null),
  );
}

function issuePath(error: z.ZodError): string {
  const path = error.issues[0]?.path.join(".");
  return path ? path : "registro";
}

type RecordMapper = (category: ImportedCategoryId, data: unknown) => MapResult;

function createMapper<T extends RawBase>(
  schema: z.ZodType<T>,
  map: (raw: T, name: string) => Draft | Filtered,
): RecordMapper {
  return (category, data) => {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      return { kind: "invalid", reason: `campo ausente ou inválido: ${issuePath(parsed.error)}` };
    }
    const raw = parsed.data;
    const nome = shortenName(category, cleanName(raw.metadata.name));
    const marca = cleanName(raw.metadata.manufacturer);
    if (nome === "") return { kind: "invalid", reason: "sem nome" };
    if (marca === "") return { kind: "invalid", reason: "sem marca" };
    if (nome.length > MAX_NAME_LENGTH) return filtered("nome de anúncio (longo demais)");
    if (LISTING_NOISE.test(nome)) return filtered("kit, pacote ou recondicionado");

    const draft = map(raw, nome);
    if ("kind" in draft) return draft;

    const product = ProductSchema.safeParse({
      id: raw.opendb_id,
      categoria: category,
      nome,
      marca,
      specs: compactSpecs(draft.specs),
      modelo_3d_id: draft.modelo_3d_id,
      params_3d: draft.params_3d,
      fonte: "buildcores-open-db",
    });
    if (!product.success) {
      return { kind: "invalid", reason: `produto fora do schema: ${issuePath(product.error)}` };
    }
    return { kind: "ok", product: product.data };
  };
}

const MAPPERS: Readonly<Record<ImportedCategoryId, RecordMapper>> = {
  cpu: createMapper(RawCpuSchema, mapCpu),
  gpu: createMapper(RawGpuSchema, mapGpu),
  ram: createMapper(RawRamSchema, mapRam),
  storage: createMapper(RawStorageSchema, mapStorage),
  psu: createMapper(RawPsuSchema, mapPsu),
  pc_case: createMapper(RawPcCaseSchema, mapPcCase),
  monitor: createMapper(RawMonitorSchema, mapMonitor),
  keyboard: createMapper(RawKeyboardSchema, mapKeyboard),
  mouse: createMapper(RawMouseSchema, mapMouse),
  chair: createMapper(RawChairSchema, mapChair),
  headset: createMapper(RawHeadsetSchema, mapHeadset),
};

/**
 * Converte um registro da base em produto do catálogo. Função pura: valida o
 * registro, aplica o filtro da categoria e devolve o produto ou o motivo de
 * ter sido descartado.
 */
export function mapRecord(category: ImportedCategoryId, data: unknown): MapResult {
  return MAPPERS[category](category, data);
}
