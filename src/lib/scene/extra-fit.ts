import type { ModelManifest } from "@/lib/models/manifest";
import { extraBlockedReason } from "@/lib/panel/extras";
import { isExtraType } from "@/lib/pieces/options";
import { assembleScene } from "./assembly";
import {
  addExtra,
  extraItems,
  extraRule,
  extraSurface,
  SceneEditError,
  setExtraSurface,
  setExtraVariant,
  type ExtraChoice,
} from "./edit";
import type { ExtraBlocker } from "./extra-layout";
import type { Scene } from "./schema";
import { SLOTS, type SceneSurface } from "./slots";

/** Uma opção de "Onde fica": a superfície e, se não cabe lá, o motivo. */
export interface ExtraPlaceOption {
  superficie: SceneSurface;
  blocker: ExtraBlocker | null;
}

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

/** O extra tem mais de uma superfície para escolher ("Onde fica"). */
export function hasPlaceChoice(extra: ExtraChoice): boolean {
  return extraRule(extra).permitidas.length > 1;
}

/**
 * As superfícies que o extra aceita (a regra do tipo e da variante), na
 * ordem de `permitidas`, e se ele cabe em cada uma, como a montagem
 * decidiria. `extra` é um extra novo (o tipo e a variante: vai para o fim da
 * lista) ou a posição de um que já está na cena (muda de lugar sem sair da
 * posição dele). Passar de 12 extras bloqueia todas as do novo (`limite`).
 */
export function extraPlaceOptions(
  scene: Scene,
  extra: ExtraChoice | number,
  manifest: ModelManifest | null,
): ExtraPlaceOption[] {
  const items = extraItems(scene);
  const inScene = typeof extra === "number";
  const choice = inScene ? items[extra] : extra;
  // Sem extra, ou um tipo que não existe: nenhuma opção (quem acrescenta deixa `addExtra` explicar).
  if (!choice || !isExtraType(choice.tipo)) return [];
  const index = inScene ? extra : items.length;
  return extraRule(choice).permitidas.map((superficie) => {
    if (!inScene && items.length >= SLOTS.extra.maxItems) return { superficie, blocker: "limite" };
    if (superficie === "prateleira" && scene.prateleira === undefined) return { superficie, blocker: "sem_prateleira" };
    const next = inScene ? setExtraSurface(scene, extra, superficie) : addExtra(scene, choice, superficie);
    const outcome = assembleScene(next, manifest).extras.find((entry) => entry.index === index);
    return { superficie, blocker: outcome?.blocker ?? null };
  });
}

/**
 * Acrescenta o extra onde ele cabe: na `superficie` pedida ou, sem ela, na
 * primeira que cabe (a padrão primeiro). Não cabendo, recusa com o motivo
 * (`SceneEditError`).
 */
export function addExtraWhereItFits(
  scene: Scene,
  extra: ExtraChoice,
  manifest: ModelManifest | null,
  superficie?: SceneSurface,
): Scene {
  const options = extraPlaceOptions(scene, extra, manifest);
  const chosen =
    superficie === undefined
      ? (options.find((option) => option.blocker === null) ?? options[0])
      : options.find((option) => option.superficie === superficie);
  if (!chosen) {
    // Tipo, variante ou superfície que o extra não aceita: `addExtra` explica.
    return addExtra(scene, extra, superficie);
  }
  if (chosen.blocker !== null) {
    throw new SceneEditError(extraBlockedReason(chosen.superficie, chosen.blocker));
  }
  return addExtra(scene, extra, chosen.superficie);
}

/** Uma troca de variante: a cena nova, ou o motivo de o extra não caber com ela. */
export type ExtraVariantFit = { scene: Scene; blocked: null } | { scene: null; blocked: string };

/**
 * O extra `index` na `variante`, sem sair da posição dele na lista: fica
 * onde a troca o põe (a superfície atual, se a variante aceita, ou a padrão
 * dela) se cabe lá, senão vai para a primeira da regra em que cabe. Não
 * cabendo em nenhuma, devolve o motivo do lugar em que ficaria.
 */
export function extraVariantFit(
  scene: Scene,
  index: number,
  variante: string,
  manifest: ModelManifest | null,
): ExtraVariantFit {
  const next = setExtraVariant(scene, index, variante);
  const changed = extraItems(next)[index];
  if (next === scene || !changed) return { scene: next, blocked: null };
  const target = extraSurface(changed);
  const options = extraPlaceOptions(next, index, manifest);
  const fitting =
    options.find((option) => option.superficie === target && option.blocker === null) ??
    options.find((option) => option.blocker === null);
  if (fitting) {
    return {
      scene: fitting.superficie === target ? next : setExtraSurface(next, index, fitting.superficie),
      blocked: null,
    };
  }
  const stuck = options.find((option) => option.superficie === target) ?? options[0];
  if (!stuck?.blocker) return { scene: next, blocked: null };
  return { scene: null, blocked: extraBlockedReason(stuck.superficie, stuck.blocker) };
}

/** Troca a variante do extra `index` onde ela cabe (`extraVariantFit`); não cabendo, recusa com o motivo. */
export function setExtraVariantWhereItFits(
  scene: Scene,
  index: number,
  variante: string,
  manifest: ModelManifest | null,
): Scene {
  const fit = extraVariantFit(scene, index, variante, manifest);
  if (fit.scene === null) throw new SceneEditError(fit.blocked);
  return fit.scene;
}

/** Leva o extra `index` da cena para a `superficie`, se ele cabe lá; senão recusa com o motivo. */
export function moveExtraWhereItFits(
  scene: Scene,
  index: number,
  manifest: ModelManifest | null,
  superficie: SceneSurface,
): Scene {
  const option = extraPlaceOptions(scene, index, manifest).find((entry) => entry.superficie === superficie);
  if (option && option.blocker !== null) {
    throw new SceneEditError(extraBlockedReason(superficie, option.blocker));
  }
  return setExtraSurface(scene, index, superficie);
}
