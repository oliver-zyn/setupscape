import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import type { SpecValue } from "@/lib/catalog/product";
import type { Scene, SceneItem } from "@/lib/scene/schema";
import type { PresetPiece } from "./schema";

/** O catálogo como o modelo o vê ao ser aplicado. */
export interface PresetCatalog {
  /** A peça com este id, se o catálogo ainda a tem. */
  byId(id: string): PublicProduct | undefined;
  /** As peças da categoria, candidatas a equivalente. */
  candidates(categoria: CategoryId): readonly PublicProduct[];
}

/** A cena do modelo com o catálogo de agora e o que mudou nela. */
export interface ResolvedPresetScene {
  scene: Scene;
  /** Id que saiu do catálogo → a peça equivalente que entrou no lugar. */
  replaced: ReadonlyMap<string, string>;
  /** Ids que saíram do catálogo sem equivalente: a peça saiu da cena. */
  removed: readonly string[];
}

/**
 * A peça do catálogo que faz as vezes de `piece`: mesma categoria e mesmo
 * modelo 3D (nos monitores e gabinetes, a família), a de specs mais próximas
 * (diferença relativa nos números, igual ou não no resto) e, só no empate,
 * a da mesma cor e depois o menor id. Fora as de `taken` (extras que já estão na
 * cena). `null` se nenhuma serve.
 */
export function findEquivalent(
  piece: PresetPiece,
  candidates: readonly PublicProduct[],
  taken: ReadonlySet<string> = new Set(),
): PublicProduct | null {
  let best: { product: PublicProduct; rank: readonly [number, number, string] } | null = null;
  for (const product of candidates) {
    if (product.categoria !== piece.categoria || product.modelo_3d_id !== piece.modelo_3d_id || taken.has(product.id)) {
      continue;
    }
    const rank = [specDistance(piece.specs ?? {}, product.specs), colorDistance(piece.cor, product), product.id] as const;
    if (best === null || before(rank, best.rank)) {
      best = { product, rank };
    }
  }
  return best?.product ?? null;
}

function specDistance(wanted: Readonly<Record<string, SpecValue>>, specs: Readonly<Record<string, SpecValue>>): number {
  let total = 0;
  for (const [key, value] of Object.entries(wanted)) {
    const other = specs[key];
    if (typeof value === "number" && typeof other === "number") {
      total += Math.abs(value - other) / Math.max(Math.abs(value), Math.abs(other), 1);
    } else if (JSON.stringify(value) !== JSON.stringify(other)) {
      total += 1;
    }
  }
  return total;
}

function colorDistance(cor: string | undefined, product: PublicProduct): number {
  return cor !== undefined && product.params_3d.cor?.toLowerCase() !== cor ? 1 : 0;
}

/** `a` vem antes de `b`: specs, depois cor, depois id. */
function before(a: readonly [number, number, string], b: readonly [number, number, string]): boolean {
  if (a[0] !== b[0]) return a[0] < b[0];
  if (a[1] !== b[1]) return a[1] < b[1];
  return a[2] < b[2];
}

/**
 * A cena do modelo com o catálogo de agora, de forma determinística: cada
 * peça que o catálogo ainda tem fica; a que saiu vira a equivalente
 * (`findEquivalent`); sem equivalente, a peça sai e o resto fica. Nos
 * extras, a equivalente nunca repete um extra que já está na cena.
 */
export function resolvePresetScene(
  scene: Scene,
  pieces: Readonly<Record<string, PresetPiece>>,
  catalog: PresetCatalog,
): ResolvedPresetScene {
  const replaced = new Map<string, string>();
  const removed: string[] = [];
  const takenExtras = new Set(
    scene.itens.flatMap((item) => (item.slot === "extra" && catalog.byId(item.produto_id) ? [item.produto_id] : [])),
  );

  const resolve = (id: string, extra = false): string | null => {
    if (catalog.byId(id)) return id;
    const known = replaced.get(id);
    if (known !== undefined && !extra) return known;
    const piece = pieces[id];
    const equivalent = piece ? findEquivalent(piece, catalog.candidates(piece.categoria), extra ? takenExtras : undefined) : null;
    if (equivalent === null) {
      if (!removed.includes(id)) removed.push(id);
      return null;
    }
    replaced.set(id, equivalent.id);
    if (extra) takenExtras.add(equivalent.id);
    return equivalent.id;
  };

  const itens = scene.itens.flatMap((item): SceneItem[] => {
    const produto_id = resolve(item.produto_id, item.slot === "extra");
    if (produto_id === null) return [];
    if (item.slot !== "pc") return [{ ...item, produto_id }];
    return [{ ...item, produto_id, config: resolvePcConfig(item.config, resolve) }];
  });
  return { scene: { ...scene, itens }, replaced, removed };
}

type PcConfig = Extract<SceneItem, { slot: "pc" }>["config"];

/** As peças de dentro do PC, cada uma trocada pela equivalente ou tirada. */
function resolvePcConfig(config: PcConfig, resolve: (id: string) => string | null): PcConfig {
  const next: PcConfig = { ...config };
  for (const key of ["cpu", "gpu", "ram", "fonte"] as const) {
    const id = config[key];
    if (id === undefined) continue;
    const resolved = resolve(id);
    if (resolved === null) delete next[key];
    else next[key] = resolved;
  }
  if (config.armazenamento !== undefined) {
    const drives = config.armazenamento.flatMap((id) => {
      const resolved = resolve(id);
      return resolved === null ? [] : [resolved];
    });
    if (drives.length > 0) next.armazenamento = drives;
    else delete next.armazenamento;
  }
  return next;
}
