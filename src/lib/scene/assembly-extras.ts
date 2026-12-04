import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORY_IDS } from "@/lib/catalog/categories";
import type { ModelManifest } from "@/lib/models/manifest";
import {
  EXTRA_SURFACE_ORDER,
  type AnchorSurface,
  type DeskAnchors,
  type SlotAnchor,
} from "./anchors";
import {
  boxSizeOf,
  placed,
  resolveBody,
  sizeOf,
  withColor,
  type AssembledItem,
  type ItemBody,
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { EXTRA_SURFACES, isExtraCategory, type ExtraCategoryId } from "./edit";
import type { Scene } from "./schema";

/** Folga entre o extra da mesa e a borda esquerda do(s) monitor(es). */
export const DESK_EXTRA_GAP = 0.01;

/** Largura do extra de mesa mais largo, para decidir onde entraria o próximo. */
const WIDEST_DESK_EXTRA = Math.max(
  ...CATEGORY_IDS.filter(isExtraCategory)
    .filter((categoria) => EXTRA_SURFACES[categoria] === "desk")
    .map((categoria) => boxSizeOf(categoria)[0]),
);

export interface AssembledExtras {
  items: AssembledItem[];
  /** Superfícies com um extra desenhado. */
  surfaces: ReadonlySet<AnchorSurface>;
  /**
   * Onde entraria o próximo extra: a primeira superfície livre na ordem de
   * `EXTRA_SURFACE_ORDER`, já com o encaixe que a mesa usaria; com as três
   * ocupadas, a parede, onde a pessoa troca o item.
   */
  nextAnchor: SlotAnchor;
}

/** Os lugares dos extras numa mesa. */
export type ExtraAnchors = Pick<DeskAnchors, "extras" | "extraFront">;

interface ExtraEntry {
  item: ItemOf<"extra">;
  product: PublicProduct;
  categoria: ExtraCategoryId;
}

/**
 * Um extra por superfície (`EXTRA_SURFACES`), seja qual for a ordem na cena.
 * Se dois caírem na mesma superfície (peça que chegou depois de adicionada),
 * fica o mais recente, como em `addExtra`.
 */
export function assembleExtras(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  monitorLeft: number | null,
  anchors: ExtraAnchors,
): AssembledExtras {
  const bySurface = new Map<AnchorSurface, ExtraEntry>();
  for (const item of scene.itens) {
    const product = item.slot === "extra" ? lookup(item.produto_id) : undefined;
    if (item.slot === "extra" && product && isExtraCategory(product.categoria)) {
      bySurface.set(EXTRA_SURFACES[product.categoria], {
        item,
        product,
        categoria: product.categoria,
      });
    }
  }
  const items = EXTRA_SURFACE_ORDER.flatMap((surface) => {
    const entry = bySurface.get(surface);
    if (!entry) {
      return [];
    }
    const { item, product, categoria } = entry;
    const params = withColor(product.params_3d, item.cor);
    const body = resolveBody(categoria, product.modelo_3d_id, params, manifest);
    const anchor = extraAnchor(surface, body, monitorLeft, anchors);
    return [placed(`extra-${item.produto_id}`, "extra", anchor, body)];
  });
  const free = EXTRA_SURFACE_ORDER.find((surface) => !bySurface.has(surface));
  const nextAnchor =
    free === "desk"
      ? deskExtraAnchor(WIDEST_DESK_EXTRA, monitorLeft, anchors)
      : anchors.extras[free ?? "wall"];
  return { items, surfaces: new Set(bySurface.keys()), nextAnchor };
}

/**
 * Mesa: ver `deskExtraAnchor`. Parede: afastado do plano da parede metade da
 * profundidade, porque a origem fica no meio dela.
 */
function extraAnchor(
  surface: AnchorSurface,
  body: ItemBody,
  monitorLeft: number | null,
  anchors: ExtraAnchors,
): SlotAnchor {
  const [width, , depth] = sizeOf(body);
  if (surface === "desk") {
    return deskExtraAnchor(width, monitorLeft, anchors);
  }
  const anchor = anchors.extras[surface];
  if (surface === "wall") {
    const [x, y, z] = anchor.position;
    return { ...anchor, position: [x, y, z + depth / 2] };
  }
  return anchor;
}

/**
 * No `socket_extra` se o extra (largura já escalada) couber à esquerda do(s)
 * monitor(es), com `DESK_EXTRA_GAP` de folga; senão na frente à esquerda (na
 * `desk_l`, os dois são o mesmo lugar, no braço, à frente dos monitores).
 */
function deskExtraAnchor(
  width: number,
  monitorLeft: number | null,
  { extras, extraFront }: ExtraAnchors,
): SlotAnchor {
  const right = extras.desk.position[0] + width / 2;
  const fits = monitorLeft === null || right + DESK_EXTRA_GAP <= monitorLeft;
  return fits ? extras.desk : extraFront;
}
