import { CATEGORIES } from "@/lib/catalog/categories";
import { displayName } from "@/lib/catalog/display";
import type { ProductLookup } from "@/lib/parts/parts-list";
import type { Scene, SceneItem } from "@/lib/scene/schema";

/** Uma linha curta do card: a categoria e o nome da peça. */
export interface CardPart {
  /** Rótulo da categoria, de `CATEGORIES` ("Placa de vídeo"). */
  label: string;
  /** Nome curto da peça (marca + série + chip), com "2× " na frente quando há mais de uma. */
  name: string;
}

/** Linhas de peças no card de imagem. */
export const MAX_CARD_PARTS = 5;

interface Candidate {
  produtoId: string | undefined;
  quantity: number;
}

type ItemOf<S extends SceneItem["slot"]> = Extract<SceneItem, { slot: S }>;

/**
 * As peças que mais dizem sobre o setup, na ordem em que aparecem no card:
 * placa de vídeo, processador, monitor, teclado, mouse e, para completar
 * quando faltar alguma, cadeira, gabinete, memória, armazenamento, fonte e
 * extras. Peça que o catálogo não tem fica de fora e a próxima entra no lugar.
 * `cleanName` limpa o nome antes do "2×" (a imagem Open Graph passa
 * `toOgText`); peça cujo nome fica vazio também dá lugar à próxima.
 */
export function cardParts(
  scene: Scene,
  lookup: ProductLookup,
  max: number = MAX_CARD_PARTS,
  cleanName: (name: string) => string = (name) => name.trim(),
): CardPart[] {
  const pc = findItem(scene, "pc");
  const monitor = findItem(scene, "monitor");
  const candidates: Candidate[] = [
    { produtoId: pc?.config.gpu, quantity: 1 },
    { produtoId: pc?.config.cpu, quantity: 1 },
    { produtoId: monitor?.produto_id, quantity: monitor?.quantidade ?? 1 },
    { produtoId: findItem(scene, "teclado")?.produto_id, quantity: 1 },
    { produtoId: findItem(scene, "mouse")?.produto_id, quantity: 1 },
    { produtoId: findItem(scene, "cadeira")?.produto_id, quantity: 1 },
    { produtoId: pc?.produto_id, quantity: 1 },
    { produtoId: pc?.config.ram, quantity: 1 },
    ...countRepeated(pc?.config.armazenamento ?? []).map(([produtoId, quantity]) => ({
      produtoId,
      quantity,
    })),
    { produtoId: pc?.config.fonte, quantity: 1 },
    ...scene.itens
      .filter((item) => item.slot === "extra")
      .map((item) => ({ produtoId: item.produto_id, quantity: 1 })),
  ];
  return candidates
    .flatMap(({ produtoId, quantity }) => {
      const product = produtoId === undefined ? undefined : lookup(produtoId);
      const name = product ? cleanName(displayName(product)) : "";
      if (!product || name === "") return [];
      const prefix = quantity > 1 ? `${quantity}× ` : "";
      return [{ label: CATEGORIES[product.categoria].label, name: `${prefix}${name}` }];
    })
    .slice(0, Math.max(0, max));
}

function findItem<S extends SceneItem["slot"]>(scene: Scene, slot: S): ItemOf<S> | undefined {
  return scene.itens.find((item): item is ItemOf<S> => item.slot === slot);
}

/** Ids na ordem da primeira aparição, com quantas vezes aparecem. */
function countRepeated(ids: readonly string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts];
}
