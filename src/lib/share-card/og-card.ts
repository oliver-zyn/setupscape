import { loadSharedSetup, type SharedSetupDeps } from "@/lib/setups/shared-setup";
import { cardParts, type CardPart } from "./card-parts";
import { toOgText } from "./og-text";

/** Linhas de peças na imagem Open Graph (1200 × 630). */
export const MAX_OG_PARTS = 4;

export type OgCardContent =
  | { kind: "setup"; parts: CardPart[] }
  /** Setup inexistente, expirado ou que não deu para ler: a imagem do site. */
  | { kind: "generic" };

/**
 * O que a imagem Open Graph do setup mostra. Nunca lança: a prévia do link
 * sai genérica em vez de quebrar. Os textos já vêm só com caracteres que a
 * fonte do `next/og` desenha (veja `toOgText`).
 */
export async function loadOgCardContent(
  slug: string,
  deps: SharedSetupDeps,
): Promise<OgCardContent> {
  let data;
  try {
    data = await loadSharedSetup(slug, deps);
  } catch (error) {
    console.error("Imagem Open Graph: não deu para ler o setup", error);
    return { kind: "generic" };
  }
  if (data === null) return { kind: "generic" };
  const byId = new Map(data.products.map((product) => [product.id, product]));
  const parts = cardParts(data.setup.cena, (id) => byId.get(id), MAX_OG_PARTS).map((part) => ({
    label: toOgText(part.label),
    name: toOgText(part.name),
  }));
  return { kind: "setup", parts };
}
