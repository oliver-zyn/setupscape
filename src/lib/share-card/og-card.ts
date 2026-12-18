import { validateSetupImage, type SetupImageStore } from "@/lib/setups/setup-image";
import { loadSharedSetup, type SharedSetupDeps } from "@/lib/setups/shared-setup";
import { toOgText } from "./og-text";

/** Título da imagem genérica do site. */
export const OG_GENERIC_HEADLINE = "Monte o setup dos sonhos em 3D";

/** Rodapé da imagem genérica, antes do endereço do site. */
export const OG_GENERIC_LINK_PREFIX = "Monte o seu em ";

export interface OgCardDeps extends SharedSetupDeps {
  /** Onde está a imagem da cena guardada ao salvar; sem ele, a prévia sai só com texto. */
  images?: Pick<SetupImageStore, "get">;
}

export type OgCardContent =
  | {
      kind: "setup";
      /** O título dado ao setup, já limpo por `toOgText`; null sem título. */
      title: string | null;
      /** A cena em JPEG, conferida de novo (`validateSetupImage`); null sem imagem. */
      image: Uint8Array | null;
    }
  /** Setup inexistente, expirado ou que não deu para ler: a imagem do site. */
  | { kind: "generic" };

/**
 * O que a imagem Open Graph do setup mostra. Nunca lança: se abrir os
 * repositórios (`getDeps`) ou ler o setup falhar, a prévia sai genérica em vez
 * de quebrar; se a imagem da cena faltar, não passar na conferência ou der
 * erro ao ler, a prévia sai sem ela. O título já vem só com caracteres que a
 * fonte da imagem desenha (veja `toOgText`); título que fica vazio (só
 * emoji, por exemplo) vira null. As peças não entram: a lista fica no link.
 */
export async function loadOgCardContent(
  slug: string,
  getDeps: () => OgCardDeps,
): Promise<OgCardContent> {
  let data;
  let deps: OgCardDeps;
  try {
    deps = getDeps();
    data = await loadSharedSetup(slug, deps);
  } catch (error) {
    console.error("Imagem Open Graph: não deu para ler o setup", error);
    return { kind: "generic" };
  }
  if (data === null) return { kind: "generic" };
  const title = toOgText(data.setup.titulo ?? "");
  const image = await loadImage(data.setup.slug, deps.images);
  return { kind: "setup", title: title === "" ? null : title, image };
}

async function loadImage(
  slug: string,
  images: OgCardDeps["images"],
): Promise<Uint8Array | null> {
  if (!images) return null;
  let bytes: Uint8Array | null;
  try {
    bytes = await images.get(slug);
  } catch (error) {
    console.error("Imagem Open Graph: não deu para ler a imagem da cena", error);
    return null;
  }
  if (bytes === null) return null;
  const check = validateSetupImage(bytes);
  if (check.ok) return bytes;
  console.warn(`Imagem Open Graph: a imagem guardada da cena não passou (${check.problem})`);
  return null;
}
