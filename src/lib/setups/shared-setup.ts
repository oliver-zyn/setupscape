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

/** O setup da página `/s/[slug]`, ou null (slug inválido, inexistente, expirado ou de versão de cena antiga). */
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

/** Cena inicial de `/?base=<slug>`; sem slug válido, nem abre os setups. Parâmetro repetido: vale o primeiro. */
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
