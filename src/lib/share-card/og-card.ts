import { loadSharedSetup, type SharedSetupDeps } from "@/lib/setups/shared-setup";
import { cardParts, type CardPart } from "./card-parts";
import { toOgText } from "./og-text";

/** Linhas de peças na imagem Open Graph (1200 × 630). */
export const MAX_OG_PARTS = 4;

/** Título da imagem genérica do site. */
export const OG_GENERIC_HEADLINE = "Monte o setup dos sonhos em 3D";

export type OgCardContent =
  /** `title`: o título dado ao setup, já limpo por `toOgText`; null sem título. */
  | { kind: "setup"; title: string | null; parts: CardPart[] }
  /** Setup inexistente, expirado ou que não deu para ler: a imagem do site. */
  | { kind: "generic" };

/**
 * O que a imagem Open Graph do setup mostra. Nunca lança: se abrir os
 * repositórios (`getDeps`) ou ler o setup falhar, a prévia sai genérica em vez
 * de quebrar. Os textos já vêm só com caracteres que a fonte do `next/og`
 * desenha (veja `toOgText`); peça cujo nome fica vazio dá lugar à próxima e
 * título que fica vazio (só emoji, por exemplo) vira null.
 */
export async function loadOgCardContent(
  slug: string,
  getDeps: () => SharedSetupDeps,
): Promise<OgCardContent> {
  let data;
  try {
    data = await loadSharedSetup(slug, getDeps());
  } catch (error) {
    console.error("Imagem Open Graph: não deu para ler o setup", error);
    return { kind: "generic" };
  }
  if (data === null) return { kind: "generic" };
  const byId = new Map(data.products.map((product) => [product.id, product]));
  // O nome é limpo antes do "2×": um nome que some inteiro pula a peça.
  const parts = cardParts(data.setup.cena, (id) => byId.get(id), MAX_OG_PARTS, toOgText).map(
    (part) => ({ ...part, label: toOgText(part.label) }),
  );
  const title = toOgText(data.setup.titulo ?? "");
  return { kind: "setup", title: title === "" ? null : title, parts };
}
