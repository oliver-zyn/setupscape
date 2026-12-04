import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import { EXTRA_SURFACES, isExtraCategory, type ExtraCategoryId } from "@/lib/scene/edit";
import type { Scene } from "@/lib/scene/schema";

/** Um extra da cena; categoria e nome vêm do cache de peças e podem faltar. */
export interface SceneExtra {
  produtoId: string;
  categoria?: CategoryId;
  nome?: string;
}

type ExtraSurface = (typeof EXTRA_SURFACES)[ExtraCategoryId];

const EXTRA_CATEGORY_IDS = CATEGORY_IDS.filter(isExtraCategory);

/** Gênero do nome da categoria, para "o headset" e "a luminária". */
const FEMININE: Readonly<Record<ExtraCategoryId, boolean>> = {
  headset: false,
  lamp: true,
  plant: true,
  poster: false,
};

const SURFACE_PLACES: Readonly<Record<ExtraSurface, { the: string; on: string }>> = {
  desk: { the: "a mesa", on: "na mesa" },
  floor: { the: "o chão", on: "no chão" },
  wall: { the: "a parede", on: "na parede" },
};

function nameOf(categoria: ExtraCategoryId): string {
  return CATEGORIES[categoria].label.toLowerCase();
}

/** "headset e luminária dividem a mesa" ou "só cabe uma planta no chão". */
function surfaceRule(surface: ExtraSurface): string {
  const sharing = EXTRA_CATEGORY_IDS.filter((categoria) => EXTRA_SURFACES[categoria] === surface);
  const place = SURFACE_PLACES[surface];
  const [only] = sharing;
  if (sharing.length === 1 && only) {
    return `só cabe ${FEMININE[only] ? "uma" : "um"} ${nameOf(only)} ${place.on}`;
  }
  return `${sharing.map(nameOf).join(" e ")} dividem ${place.the}`;
}

function surfaceOf(extra: SceneExtra): ExtraSurface | undefined {
  return extra.categoria && isExtraCategory(extra.categoria)
    ? EXTRA_SURFACES[extra.categoria]
    : undefined;
}

/**
 * Aviso de que o extra novo vai tirar o da mesma superfície, como faz
 * `addExtra`; `null` se a superfície está livre. Extras de categoria
 * desconhecida não contam: `addExtra` também não os troca.
 */
export function extraReplacementNotice(
  categoria: ExtraCategoryId,
  extras: readonly SceneExtra[],
): string | null {
  const surface = EXTRA_SURFACES[categoria];
  const replaced = extras.find((extra) => surfaceOf(extra) === surface);
  if (!replaced?.categoria || !isExtraCategory(replaced.categoria)) return null;
  const article = FEMININE[replaced.categoria] ? "a" : "o";
  const name = replaced.nome ? ` "${replaced.nome}"` : "";
  return (
    `Escolher ${FEMININE[categoria] ? "uma" : "um"} ${nameOf(categoria)} substitui ` +
    `${article} ${nameOf(replaced.categoria)}${name}: ${surfaceRule(surface)}.`
  );
}

/** A primeira categoria com a superfície livre, para abrir a busca nela. */
export function firstFreeExtraCategory(
  categories: readonly ExtraCategoryId[],
  extras: readonly SceneExtra[],
): ExtraCategoryId | undefined {
  const taken = new Set(extras.map(surfaceOf));
  return categories.find((categoria) => !taken.has(EXTRA_SURFACES[categoria])) ?? categories[0];
}

/** Os extras da cena, com a categoria e o nome das peças já carregadas. */
export function sceneExtras(
  scene: Scene,
  products: ReadonlyMap<string, { categoria: CategoryId; nome: string }>,
): SceneExtra[] {
  return scene.itens
    .filter((item) => item.slot === "extra")
    .map((item) => {
      const product = products.get(item.produto_id);
      return { produtoId: item.produto_id, categoria: product?.categoria, nome: product?.nome };
    });
}
