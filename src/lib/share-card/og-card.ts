import { loadSharedSetup, type SharedSetupDeps } from "@/lib/setups/shared-setup";
import { cardParts, type CardPart } from "./card-parts";
import { toOgText } from "./og-text";

/** Linhas de peças na imagem Open Graph (1200 × 630). */
export const MAX_OG_PARTS = 4;

/**
 * Medidas da lista de peças na imagem Open Graph (`opengraph-image.tsx`),
 * desenhada na fonte padrão do `next/og` (Geist Regular). Nome que não cabe
 * numa linha quebra em duas (`nameMaxLines`); as quatro peças com nomes em
 * duas linhas ainda cabem nos 630 px de altura. O teste de varredura do
 * catálogo confere que todo nome cabe nas duas linhas.
 */
export const OG_PARTS_LAYOUT = {
  width: 1200,
  paddingX: 72,
  panelPaddingX: 36,
  panelBorder: 1,
  labelWidth: 230,
  /** Espaço entre o rótulo e o nome. */
  labelGap: 16,
  labelSize: 26,
  nameSize: 28,
  nameLineHeight: 1.15,
  nameMaxLines: 2,
} as const;

/** Largura da coluna dos nomes: a imagem menos margens, borda do painel, rótulo e o espaço depois dele. */
export const OG_NAME_WIDTH =
  OG_PARTS_LAYOUT.width -
  2 * (OG_PARTS_LAYOUT.paddingX + OG_PARTS_LAYOUT.panelPaddingX + OG_PARTS_LAYOUT.panelBorder) -
  OG_PARTS_LAYOUT.labelWidth -
  OG_PARTS_LAYOUT.labelGap;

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
