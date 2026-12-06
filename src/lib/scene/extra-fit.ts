import type { PublicProduct } from "@/lib/catalog/api";
import type { ModelManifest } from "@/lib/models/manifest";
import { extraBlockedReason } from "@/lib/panel/extras";
import { assembleScene, type ProductLookup } from "./assembly";
import {
  addExtra,
  extraRuleOf,
  isExtraCategory,
  SceneEditError,
  setExtraSurface,
  type ExtraCategoryId,
  type ExtraPlacementRule,
} from "./edit";
import type { ExtraBlocker } from "./extra-layout";
import type { Scene } from "./schema";
import { SLOTS, type SceneSurface } from "./slots";

/** O que a montagem precisa saber da peça para decidir onde ela cabe. */
export type ExtraProduct = Pick<PublicProduct, "id" | "categoria" | "modelo_3d_id" | "params_3d"> &
  Partial<PublicProduct>;

/** Uma opção de "Onde fica": a superfície e, se não cabe lá, o motivo. */
export interface ExtraPlaceOption {
  superficie: SceneSurface;
  blocker: ExtraBlocker | null;
}

/** Id de uma peça que ainda não foi escolhida (o tamanho é o da caixa da categoria). */
const NOMINAL_ID = "novo-extra";

/**
 * Campos que só mudam a aparência: as cores (de peça, PC, mesa, parede,
 * prateleira, fitas e painel), o RGB do PC, o papel de parede dos monitores
 * e a luz do quarto. Nenhum deles muda onde um extra cabe.
 */
const LOOK_ONLY_FIELDS: ReadonlySet<string> = new Set([
  "cor",
  "cor_parede",
  "cor_painel",
  "rgb",
  "papel_de_parede",
  "ambiente",
]);

/**
 * A forma da cena: tudo o que pode mudar onde um extra cabe (peças,
 * superfícies, orientação, suporte, posição do PC, gaveteiro, prateleira,
 * painel e fitas), sem o que só muda a aparência. Cenas com a mesma chave dão
 * as mesmas opções de lugar e os mesmos `outcomes` dos extras.
 */
export function fitKey(scene: Scene): string {
  return JSON.stringify(scene, (key, value: unknown) => (LOOK_ONLY_FIELDS.has(key) ? undefined : value));
}

/**
 * Devolve sempre a mesma cena (o mesmo objeto) enquanto a forma dela
 * (`fitKey`) não muda, para memorizar o encaixe dos extras sem refazer as
 * montagens quando só uma cor muda. As cores dela podem estar velhas: serve
 * para o encaixe, não para desenhar.
 */
export function sameFitScene(): (scene: Scene) => Scene {
  let last: { scene: Scene; key: string; fit: Scene } | null = null;
  return (scene) => {
    if (last?.scene === scene) return last.fit;
    const key = fitKey(scene);
    last = { scene, key, fit: last?.key === key ? last.fit : scene };
    return last.fit;
  };
}

/** A regra de lugar da peça de extra (a do modelo, se ele tem regra própria); `null` se não é extra. */
export function placementRuleOf(product: Pick<ExtraProduct, "categoria" | "modelo_3d_id">): ExtraPlacementRule | null {
  return isExtraCategory(product.categoria) ? extraRuleOf(product.categoria, product.modelo_3d_id) : null;
}

/**
 * A peça tem mais de uma superfície para escolher ("Onde fica"). Sem modelo
 * (a aba da categoria), vale a regra da categoria.
 */
export function hasPlaceChoice(product: Pick<ExtraProduct, "categoria" | "modelo_3d_id">): boolean {
  return (placementRuleOf(product)?.permitidas.length ?? 0) > 1;
}

/**
 * Uma peça da categoria sem modelo nem escala: as medidas da caixa da
 * categoria, para dizer onde um extra dela cabe antes de a pessoa escolher.
 */
export function nominalExtra(categoria: ExtraCategoryId): ExtraProduct {
  return { id: NOMINAL_ID, categoria, modelo_3d_id: null, params_3d: {} };
}

/**
 * As superfícies que a peça aceita (a regra do modelo ou da categoria), na
 * ordem de `permitidas`, e se ela cabe em cada uma, como a montagem
 * decidiria: o extra novo vai para o fim da lista; o que já está na cena muda
 * de lugar sem sair da posição dele. Passar de 12 extras bloqueia todas
 * (`limite`).
 */
export function extraPlaceOptions(
  scene: Scene,
  product: ExtraProduct,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): ExtraPlaceOption[] {
  if (!isExtraCategory(product.categoria)) return [];
  const categoria = product.categoria;
  const inScene = scene.itens.some((item) => item.slot === "extra" && item.produto_id === product.id);
  const count = scene.itens.filter((item) => item.slot === "extra").length;
  const withProduct: ProductLookup = (id) => (id === product.id ? toProduct(product) : lookup(id));
  const modelId = product.modelo_3d_id;
  return extraRuleOf(categoria, modelId).permitidas.map((superficie) => {
    if (!inScene && count >= SLOTS.extra.maxItems) return { superficie, blocker: "limite" };
    if (superficie === "prateleira" && scene.prateleira === undefined) return { superficie, blocker: "sem_prateleira" };
    const next = inScene
      ? setExtraSurface(scene, product.id, categoria, superficie, modelId)
      : addExtra(scene, { id: product.id, categoria, modelo_3d_id: modelId }, superficie);
    const outcome = assembleScene(next, withProduct, manifest).extras.find((entry) => entry.produtoId === product.id);
    return { superficie, blocker: outcome?.blocker ?? null };
  });
}

/**
 * Acrescenta o extra onde ele cabe: na `superficie` pedida ou, sem ela, na
 * primeira que cabe (a padrão da categoria primeiro). Não cabendo, recusa com
 * o motivo (`SceneEditError`). O mesmo produto de novo não muda nada.
 */
export function addExtraWhereItFits(
  scene: Scene,
  product: ExtraProduct,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  superficie?: SceneSurface,
): Scene {
  if (!isExtraCategory(product.categoria)) {
    throw new SceneEditError(`a categoria "${product.categoria}" não é um extra`);
  }
  if (scene.itens.some((item) => item.slot === "extra" && item.produto_id === product.id)) {
    return scene;
  }
  const options = extraPlaceOptions(scene, product, lookup, manifest);
  const chosen =
    superficie === undefined
      ? (options.find((option) => option.blocker === null) ?? options[0])
      : options.find((option) => option.superficie === superficie);
  const extra = { id: product.id, categoria: product.categoria, modelo_3d_id: product.modelo_3d_id };
  if (!chosen) {
    // Superfície que a peça não aceita: `addExtra` explica.
    return addExtra(scene, extra, superficie);
  }
  if (chosen.blocker !== null) {
    throw new SceneEditError(extraBlockedReason(chosen.superficie, chosen.blocker));
  }
  return addExtra(scene, extra, chosen.superficie);
}

/** Leva o extra da cena para a `superficie`, se ele cabe lá; senão recusa com o motivo. */
export function moveExtraWhereItFits(
  scene: Scene,
  product: ExtraProduct,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  superficie: SceneSurface,
): Scene {
  const option = extraPlaceOptions(scene, product, lookup, manifest).find((entry) => entry.superficie === superficie);
  if (option && option.blocker !== null) {
    throw new SceneEditError(extraBlockedReason(superficie, option.blocker));
  }
  return setExtraSurface(scene, product.id, product.categoria, superficie, product.modelo_3d_id);
}

function toProduct(product: ExtraProduct): PublicProduct {
  return { nome: product.id, marca: "", specs: {}, ...product };
}
