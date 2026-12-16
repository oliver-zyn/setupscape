import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import type { SetupRepository } from "./repository";
import type { PublicSetup } from "./setup";
import { isValidSlug } from "./slug";

export interface SharedSetupData {
  setup: PublicSetup;
}

export interface SharedSetupDeps {
  setups: Pick<SetupRepository, "getBySlug">;
}

/**
 * Dados da página pública `/s/[slug]`: o setup, lido no servidor. Slug
 * inválido, setup inexistente, expirado ou gravado numa versão antiga da
 * cena (o repositório não o lê): null.
 */
export async function loadSharedSetup(
  slug: string,
  deps: SharedSetupDeps,
): Promise<SharedSetupData | null> {
  const setup = await deps.setups.getBySlug(slug);
  return setup === null ? null : { setup };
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
