import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import type { CatalogRepository } from "@/lib/catalog/repository";
import { sceneProductIds } from "@/lib/panel/scene-products";
import type { PartsGroup } from "@/lib/parts/parts-list";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import type { SetupRepository } from "./repository";
import type { PublicSetup } from "./setup";
import { isValidSlug } from "./slug";

export interface SharedSetupData {
  setup: PublicSetup;
  /** As peças da cena que o catálogo tem, só com os campos públicos. */
  products: PublicProduct[];
  /** Ids da cena que o catálogo não tem mais (a peça foi tirada ou renomeada). */
  missingProductIds: string[];
}

export interface SharedSetupDeps {
  setups: Pick<SetupRepository, "getBySlug">;
  catalog: Pick<CatalogRepository, "getByIds">;
}

/**
 * Dados da página pública `/s/[slug]`: o setup e as peças da cena, lidas no
 * servidor. Slug inválido, setup inexistente ou expirado: null.
 */
export async function loadSharedSetup(
  slug: string,
  deps: SharedSetupDeps,
): Promise<SharedSetupData | null> {
  const setup = await deps.setups.getBySlug(slug);
  if (setup === null) return null;
  const ids = sceneProductIds(setup.cena);
  const products = (await deps.catalog.getByIds(ids)).map(toPublicProduct);
  const found = new Set(products.map((product) => product.id));
  return {
    setup,
    products,
    missingProductIds: ids.filter((id) => !found.has(id)),
  };
}

/**
 * A lista sem as linhas de peças que o catálogo não tem (na página pública
 * todas as peças já vêm do servidor: linha sem peça nunca vai carregar).
 * Grupos que ficam vazios saem.
 */
export function withoutUnavailableParts(groups: readonly PartsGroup[]): PartsGroup[] {
  return groups
    .map((group) => ({
      ...group,
      lines: group.lines.filter((line) => line.status === "ready"),
    }))
    .filter((group) => group.lines.length > 0);
}

export type BaseScene =
  /** Sem `?base`: editor vazio. */
  | { status: "none"; scene: Scene }
  /** Cópia da cena do setup: salvar cria um setup novo. */
  | { status: "copied"; slug: string; scene: Scene }
  /** `?base` com slug inválido, inexistente ou expirado: editor vazio com aviso. */
  | { status: "missing"; scene: Scene };

/**
 * Cena inicial do editor para "Montar o meu" (`/?base=<slug>`). Só abre os
 * setups (`getSetups`) quando o parâmetro tem o formato de um slug: a página
 * inicial sem `?base` não depende de DATA_DIR. Com o parâmetro repetido,
 * vale o primeiro.
 */
export async function loadBaseScene(
  value: string | string[] | undefined,
  getSetups: () => Pick<SetupRepository, "getBySlug">,
): Promise<BaseScene> {
  const slug = Array.isArray(value) ? value[0] : value;
  if (slug === undefined || slug === "") return { status: "none", scene: createEmptyScene() };
  const setup = isValidSlug(slug) ? await getSetups().getBySlug(slug) : null;
  if (setup === null) return { status: "missing", scene: createEmptyScene() };
  return { status: "copied", slug: setup.slug, scene: setup.cena };
}
