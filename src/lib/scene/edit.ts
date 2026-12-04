import {
  CATEGORIES,
  type CategoryId,
  type PcConfigKey,
} from "../catalog/categories";
import type { AnchorSurface } from "./anchors";
import { DESK_MODEL_IDS, isDeskModelId, type DeskModelId } from "./desks";
import { ProductIdSchema, type Scene, type SceneItem } from "./schema";
import {
  MONITOR_QUANTITIES,
  PC_MAX_STORAGE_DRIVES,
  SLOTS,
  type SlotId,
} from "./slots";

/**
 * Edição da cena por funções puras: cada uma recebe uma cena válida e devolve
 * outra, sem mexer na entrada. O resultado sempre passa em `parseScene`.
 * Argumento inválido (id ou cor fora do formato, item que não existe) lança
 * `SceneEditError`. Edição sem efeito (remover o que não existe, repetir o
 * valor atual) devolve a própria `scene`, o mesmo objeto.
 */
export class SceneEditError extends Error {
  override name = "SceneEditError";
}

/** Slots de um item só, escolhido direto no painel. */
export type MainSlotId = Exclude<SlotId, "extra">;
/** Slots de um item só que aceitam cor (o PC guarda a do gabinete em `config.cor`). */
export type ColorableSlotId = Exclude<MainSlotId, "monitor">;
/** Peças do `config` do PC com um id só (o armazenamento é uma lista). */
export type PcPartKey = Exclude<PcConfigKey, "armazenamento">;
export type MonitorQuantity = (typeof MONITOR_QUANTITIES)[number];

/** Superfície de cada categoria de extra: no máximo um extra por superfície. */
export const EXTRA_SURFACES = {
  headset: "desk",
  lamp: "desk",
  plant: "floor",
  poster: "wall",
} as const satisfies Partial<Record<CategoryId, AnchorSurface>>;

export type ExtraCategoryId = keyof typeof EXTRA_SURFACES;

/** Onde uma peça da categoria entra na cena. */
export type CategoryPlacement =
  | { kind: "slot"; slot: MainSlotId }
  | { kind: "pc_config"; key: PcConfigKey }
  | { kind: "extra"; surface: AnchorSurface };

/** Categoria de um produto já visto, ou `undefined` se ainda não carregado. */
export type CategoryLookup = (produtoId: string) => CategoryId | undefined;

const MAIN_SLOT_IDS: readonly MainSlotId[] = ["pc", "monitor", "teclado", "mouse", "tapete", "cadeira"];
const COLORABLE_SLOT_IDS: readonly ColorableSlotId[] = ["pc", "teclado", "mouse", "tapete", "cadeira"];
const PC_PART_KEYS: readonly PcPartKey[] = ["cpu", "gpu", "ram", "fonte"];
const MAX_EXTRAS = SLOTS.extra.maxItems;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export function isExtraCategory(categoria: CategoryId): categoria is ExtraCategoryId {
  return Object.hasOwn(EXTRA_SURFACES, categoria);
}

/**
 * Mapa único categoria → lugar na cena: o slot vem de `CATEGORIES`, a
 * superfície dos extras de `EXTRA_SURFACES`.
 */
export function placementOf(categoria: CategoryId): CategoryPlacement {
  if (isExtraCategory(categoria)) {
    return { kind: "extra", surface: EXTRA_SURFACES[categoria] };
  }
  const { slot, pcConfigKey } = CATEGORIES[categoria];
  if (pcConfigKey) {
    return { kind: "pc_config", key: pcConfigKey };
  }
  if (slot === "extra") {
    throw new Error(`categoria de extra sem superfície: ${categoria}`);
  }
  return { kind: "slot", slot };
}

/**
 * Põe o produto no slot, no lugar do anterior. Trocar o produto apaga a cor
 * escolhida (volta à cor do produto); o PC mantém as peças do `config` e o
 * monitor mantém a quantidade. O mesmo produto de novo não muda nada.
 */
export function setSlotItem(scene: Scene, slot: MainSlotId, produtoId: string): Scene {
  checkOneOf(slot, MAIN_SLOT_IDS, "slot inválido");
  checkProductId(produtoId);
  const current = findItem(scene, slot);
  if (current?.produto_id === produtoId) {
    return scene;
  }
  const next = newMainItem(slot, produtoId, current);
  return current
    ? replaceItem(scene, current, next)
    : { ...scene, itens: [...scene.itens, next] };
}

export function removeSlotItem(scene: Scene, slot: MainSlotId): Scene {
  checkOneOf(slot, MAIN_SLOT_IDS, "slot inválido");
  return withoutItems(scene, (item) => item.slot === slot);
}

/**
 * Adiciona um extra no lugar do extra da mesma superfície (luminária e
 * headset na mesa, planta no chão, pôster na parede). O mesmo produto de novo
 * não muda nada (fica onde está, com a cor que tinha).
 *
 * `categoryOf` diz a categoria dos extras que já estão na cena. Extra de
 * categoria desconhecida (peça ainda não carregada ou que saiu do catálogo)
 * nunca é trocado por superfície: fica onde está. Se mesmo assim passar de 3
 * extras, saem primeiro os mais antigos de categoria desconhecida e depois os
 * mais antigos dos demais, até caber.
 */
export function addExtra(
  scene: Scene,
  extra: { id: string; categoria: CategoryId },
  categoryOf: CategoryLookup,
): Scene {
  if (typeof extra !== "object" || extra === null) {
    throw new SceneEditError("extra inválido: informe id e categoria");
  }
  checkProductId(extra.id);
  if (!isExtraCategory(extra.categoria)) {
    throw new SceneEditError(`a categoria "${extra.categoria}" não é um extra`);
  }
  const surface = EXTRA_SURFACES[extra.categoria];
  const surfaceOf = (produtoId: string): AnchorSurface | undefined => {
    const categoria = categoryOf(produtoId);
    return categoria && isExtraCategory(categoria) ? EXTRA_SURFACES[categoria] : undefined;
  };

  if (scene.itens.some((item) => item.slot === "extra" && item.produto_id === extra.id)) {
    return scene;
  }
  const added: SceneItem = { slot: "extra", produto_id: extra.id };
  const kept = scene.itens.filter(
    (item) => item.slot !== "extra" || surfaceOf(item.produto_id) !== surface,
  );

  const unknown = kept.filter(
    (item) => item.slot === "extra" && surfaceOf(item.produto_id) === undefined,
  );
  const known = kept.filter(
    (item) => item.slot === "extra" && surfaceOf(item.produto_id) !== undefined,
  );
  const extraCount = unknown.length + known.length + 1;
  const evicted = new Set([...unknown, ...known].slice(0, Math.max(0, extraCount - MAX_EXTRAS)));

  return { ...scene, itens: [...kept.filter((item) => !evicted.has(item)), added] };
}

export function removeExtra(scene: Scene, produtoId: string): Scene {
  return withoutItems(scene, (item) => item.slot === "extra" && item.produto_id === produtoId);
}

/** Cor do item do slot (`null` volta à cor do produto). No PC, a cor do gabinete. */
export function setSlotColor(scene: Scene, slot: ColorableSlotId, cor: string | null): Scene {
  checkOneOf(slot, COLORABLE_SLOT_IDS, "slot sem cor");
  const item = findItem(scene, slot);
  if (!item) {
    throw new SceneEditError(`escolha um item para o slot "${slot}" antes da cor`);
  }
  if (item.slot !== "pc") {
    return replaceItem(scene, item, withColor(item, cor));
  }
  const config = withColor(item.config, cor);
  return config === item.config ? scene : replaceItem(scene, item, { ...item, config });
}

/** Cor de um extra da cena (`null` volta à cor do produto). */
export function setExtraColor(scene: Scene, produtoId: string, cor: string | null): Scene {
  const item = scene.itens.find(
    (candidate) => candidate.slot === "extra" && candidate.produto_id === produtoId,
  );
  if (!item || item.slot !== "extra") {
    throw new SceneEditError(`o extra "${produtoId}" não está na cena`);
  }
  return replaceItem(scene, item, withColor(item, cor));
}

export function setWallColor(scene: Scene, cor: string): Scene {
  const corParede = normalizeColor(cor);
  return corParede === scene.quarto.cor_parede
    ? scene
    : { ...scene, quarto: { ...scene.quarto, cor_parede: corParede } };
}

export function setDeskColor(scene: Scene, cor: string): Scene {
  const corMesa = normalizeColor(cor);
  return corMesa === scene.mesa.cor ? scene : { ...scene, mesa: { ...scene.mesa, cor: corMesa } };
}

/**
 * Troca o modelo da mesa, mantendo a cor; as peças vão para os encaixes da
 * mesa nova na montagem. Repetir a mesa atual devolve a mesma cena.
 */
export function setDeskModel(scene: Scene, modelo: DeskModelId): Scene {
  if (!isDeskModelId(modelo)) {
    throw new SceneEditError(`mesa inválida: use uma de ${DESK_MODEL_IDS.join(", ")}`);
  }
  return modelo === scene.mesa.modelo ? scene : { ...scene, mesa: { ...scene.mesa, modelo } };
}

/**
 * Troca o tapete por outro tamanho (outra peça do catálogo) e, ao contrário
 * de `setSlotItem`, mantém a cor escolhida: é o mesmo tapete, maior ou menor.
 */
export function setDeskmatSize(scene: Scene, produtoId: string): Scene {
  checkProductId(produtoId);
  const deskmat = findItem(scene, "tapete");
  if (!deskmat) {
    throw new SceneEditError("escolha um mousepad ou desk mat antes do tamanho");
  }
  if (deskmat.produto_id === produtoId) {
    return scene;
  }
  return replaceItem(scene, deskmat, { ...deskmat, produto_id: produtoId });
}

/** Quantas unidades do mesmo monitor ficam lado a lado (1 ou 2). */
export function setMonitorQuantity(scene: Scene, quantidade: MonitorQuantity): Scene {
  if (!MONITOR_QUANTITIES.includes(quantidade)) {
    throw new SceneEditError(`quantidade inválida: use ${MONITOR_QUANTITIES.join(" ou ")}`);
  }
  const monitor = findItem(scene, "monitor");
  if (!monitor) {
    throw new SceneEditError("escolha um monitor antes da quantidade");
  }
  if (monitor.quantidade === quantidade) {
    return scene;
  }
  return replaceItem(scene, monitor, { ...monitor, quantidade });
}

/** Processador, placa de vídeo, memória ou fonte do PC (`null` remove). */
export function setPcPart(scene: Scene, key: PcPartKey, produtoId: string | null): Scene {
  checkOneOf(key, PC_PART_KEYS, "peça do PC inválida");
  if (produtoId !== null) checkProductId(produtoId);
  const pc = requirePc(scene);
  if ((pc.config[key] ?? null) === produtoId) {
    return scene;
  }
  const config = { ...pc.config };
  if (produtoId === null) {
    delete config[key];
  } else {
    config[key] = produtoId;
  }
  return replaceItem(scene, pc, { ...pc, config });
}

/** Mais uma unidade de armazenamento no PC (até 4; o mesmo id pode repetir). */
export function addPcStorage(scene: Scene, produtoId: string): Scene {
  checkProductId(produtoId);
  const pc = requirePc(scene);
  const drives = pc.config.armazenamento ?? [];
  if (drives.length >= PC_MAX_STORAGE_DRIVES) {
    throw new SceneEditError(
      `o PC aceita no máximo ${PC_MAX_STORAGE_DRIVES} unidades de armazenamento`,
    );
  }
  const config = { ...pc.config, armazenamento: [...drives, produtoId] };
  return replaceItem(scene, pc, { ...pc, config });
}

/** Tira a unidade de armazenamento na posição `index`. */
export function removePcStorage(scene: Scene, index: number): Scene {
  const pc = findItem(scene, "pc");
  const drives = pc?.config.armazenamento ?? [];
  if (!pc || !Number.isInteger(index) || index < 0 || index >= drives.length) {
    return scene;
  }
  const config = { ...pc.config };
  const remaining = drives.filter((_, position) => position !== index);
  if (remaining.length > 0) {
    config.armazenamento = remaining;
  } else {
    delete config.armazenamento;
  }
  return replaceItem(scene, pc, { ...pc, config });
}

type ItemOf<S extends SlotId> = Extract<SceneItem, { slot: S }>;

function findItem<S extends MainSlotId>(scene: Scene, slot: S): ItemOf<S> | undefined {
  return scene.itens.find((item): item is ItemOf<S> => item.slot === slot);
}

function requirePc(scene: Scene): ItemOf<"pc"> {
  const pc = findItem(scene, "pc");
  if (!pc) {
    throw new SceneEditError("escolha o gabinete antes de configurar o PC");
  }
  return pc;
}

function newMainItem(
  slot: MainSlotId,
  produtoId: string,
  previous: SceneItem | undefined,
): SceneItem {
  switch (slot) {
    case "pc":
      return {
        slot,
        produto_id: produtoId,
        config: previous?.slot === "pc" ? withColor(previous.config, null) : {},
      };
    case "monitor":
      return {
        slot,
        produto_id: produtoId,
        quantidade: previous?.slot === "monitor" ? previous.quantidade : 1,
      };
    default:
      return { slot, produto_id: produtoId };
  }
}

function replaceItem(scene: Scene, previous: SceneItem, next: SceneItem): Scene {
  if (next === previous) {
    return scene;
  }
  return { ...scene, itens: scene.itens.map((item) => (item === previous ? next : item)) };
}

function withoutItems(scene: Scene, matches: (item: SceneItem) => boolean): Scene {
  const itens = scene.itens.filter((item) => !matches(item));
  return itens.length === scene.itens.length ? scene : { ...scene, itens };
}

/**
 * Cópia com a cor trocada, ou sem a chave `cor` quando `null`. Se a cor já é
 * essa (ou já não há cor), devolve o próprio `target`.
 */
function withColor<T extends { cor?: string }>(target: T, cor: string | null): T {
  if (cor === null) {
    if (target.cor === undefined) return target;
    const copy = { ...target };
    delete copy.cor;
    return copy;
  }
  const normalized = normalizeColor(cor);
  return normalized === target.cor ? target : { ...target, cor: normalized };
}

/** Confere em tempo de execução o que o tipo já restringe (chamadas vindas de JS). */
function checkOneOf<T extends string>(value: T, allowed: readonly T[], message: string): void {
  if (!allowed.includes(value)) {
    throw new SceneEditError(`${message}: ${describeValue(value)}`);
  }
}

function checkProductId(produtoId: string): void {
  if (typeof produtoId !== "string" || !ProductIdSchema.safeParse(produtoId).success) {
    throw new SceneEditError(`id de produto inválido: ${describeValue(produtoId)}`);
  }
}

/** Valor curto para a mensagem de erro, seja qual for o tipo. */
function describeValue(value: unknown): string {
  return typeof value === "string" ? JSON.stringify(value.slice(0, 64)) : typeof value;
}

function normalizeColor(cor: string): string {
  if (typeof cor !== "string" || !COLOR_PATTERN.test(cor)) {
    throw new SceneEditError("cor inválida: use hexadecimal no formato #rrggbb");
  }
  return cor.toLowerCase();
}
