import { CATEGORIES } from "@/lib/catalog/categories";
import { cardName } from "@/lib/catalog/display";
import type { ProductLookup } from "@/lib/parts/parts-list";
import { monitorArmOf, roomDecorShown, shownMonitors, wallShelfShown, wristRestShown } from "@/lib/scene/assembly";
import { LED_STRIP_PRODUCT_ID, ledStripQuantity } from "@/lib/scene/led-strips";
import { LIGHT_BAR_PRODUCT_ID, lightBarAsked } from "@/lib/scene/light-bar";
import { MONITOR_ARM_PRODUCT_IDS } from "@/lib/scene/monitor-arm";
import { monitorLines } from "@/lib/scene/monitors";
import { ROOM_DECOR_PRODUCT_IDS } from "@/lib/scene/room-decor";
import { ROOM_DECOR_PIECES, type Scene, type SceneItem } from "@/lib/scene/schema";
import { HEX_PANEL_PRODUCT_ID, WALL_SHELF_PRODUCT_ID } from "@/lib/scene/wall-shelf";
import { WRIST_REST_PRODUCT_ID } from "@/lib/scene/wrist-rest";
import {
  GROUP_OPTIONAL_SLOTS,
  SLOT_GROUPS,
  type SlotGroupId,
  type SlotId,
} from "@/lib/scene/slots";

/** Uma linha curta do card: a categoria e o nome da peça. */
export interface CardPart {
  /** Rótulo da categoria, de `CATEGORIES` ("Placa de vídeo"). */
  label: string;
  /** Grupo da peça no painel do site: dá a cor do ponto ao lado do rótulo. */
  group: SlotGroupId;
  /**
   * Nome da peça no card (`cardName`: o nome curto sem cor, material nem
   * descrição, com a capacidade do SSD e da memória), com "2× " na frente
   * quando há mais de uma.
   */
  name: string;
}

/** Linhas de peças no card de imagem. */
export const MAX_CARD_PARTS = 5;

interface Candidate {
  produtoId: string | undefined;
  quantity: number;
  /** Menor entra primeiro no card quando não cabem todas. */
  priority: number;
}

/** Quanto cada peça diz sobre o setup: decide quais entram quando não cabem todas. */
const PRIORITY = {
  gpu: 0,
  cpu: 1,
  monitor: 2,
  braco: 3,
  teclado: 4,
  mouse: 5,
  cadeira: 6,
  gabinete: 7,
  ram: 8,
  armazenamento: 9,
  fonte: 10,
  extra: 11,
} as const;

type ItemOf<S extends SceneItem["slot"]> = Extract<SceneItem, { slot: S }>;

/**
 * As peças que mais dizem sobre o setup: placa de vídeo, processador,
 * monitor (e o braço dele, se houver), teclado, mouse e, para completar
 * quando faltar alguma, cadeira,
 * gabinete, memória, armazenamento, fonte e extras. No card elas saem na
 * ordem da lista de peças da página (`buildPartsList`: gabinete, processador,
 * placa de vídeo, memória, armazenamento, fonte, monitor, teclado, mouse,
 * cadeira, extras). Peça que o catálogo não tem fica de fora e a próxima
 * entra no lugar. `cleanName` limpa o nome antes do "2×" (a imagem Open
 * Graph passa `toOgText`); peça cujo nome fica vazio também dá lugar à próxima.
 */
export function cardParts(
  scene: Scene,
  lookup: ProductLookup,
  max: number = MAX_CARD_PARTS,
  cleanName: (name: string) => string = (name) => name.trim(),
): CardPart[] {
  const pc = findItem(scene, "pc");
  // Na ordem da lista de peças.
  const candidates: Candidate[] = [
    { produtoId: pc?.produto_id, quantity: 1, priority: PRIORITY.gabinete },
    { produtoId: pc?.config.cpu, quantity: 1, priority: PRIORITY.cpu },
    { produtoId: pc?.config.gpu, quantity: 1, priority: PRIORITY.gpu },
    { produtoId: pc?.config.ram, quantity: 1, priority: PRIORITY.ram },
    ...countRepeated(pc?.config.armazenamento ?? []).map(([produtoId, quantity]) => ({
      produtoId,
      quantity,
      priority: PRIORITY.armazenamento,
    })),
    { produtoId: pc?.config.fonte, quantity: 1, priority: PRIORITY.fonte },
    // Os monitores da cena: dois da mesma peça com "2×"; o que não coube na mesa fica de fora.
    ...monitorLines(shownMonitors(scene, lookup), { byOrientation: false })
      .filter((line) => line.shown)
      .map(({ produtoId, quantity }) => ({ produtoId, quantity, priority: PRIORITY.monitor })),
    // O braço que a cena monta, logo depois dos monitores, no grupo deles.
    ...armCandidate(scene, lookup),
    // A barra de luz no monitor 1, no grupo dele, só para completar.
    ...(lightBarAsked(scene) ? [{ produtoId: LIGHT_BAR_PRODUCT_ID, quantity: 1, priority: PRIORITY.extra }] : []),
    { produtoId: findItem(scene, "teclado")?.produto_id, quantity: 1, priority: PRIORITY.teclado },
    // O apoio de pulso, logo depois do teclado (no grupo dele), só para completar.
    ...(wristRestShown(scene, lookup)
      ? [{ produtoId: WRIST_REST_PRODUCT_ID, quantity: 1, priority: PRIORITY.extra }]
      : []),
    { produtoId: findItem(scene, "mouse")?.produto_id, quantity: 1, priority: PRIORITY.mouse },
    { produtoId: findItem(scene, "cadeira")?.produto_id, quantity: 1, priority: PRIORITY.cadeira },
    ...scene.itens
      .filter((item) => item.slot === "extra")
      .map((item) => ({ produtoId: item.produto_id, quantity: 1, priority: PRIORITY.extra })),
    // A prateleira, o painel e as fitas de LED acesas, depois dos extras, como na lista de peças.
    ...decorCandidates(scene, lookup),
  ];
  const available = candidates.flatMap(({ produtoId, quantity, priority }) => {
    const product = produtoId === undefined ? undefined : lookup(produtoId);
    const name = product ? cleanName(cardName(product, { capacity: true })) : "";
    if (!product || name === "") return [];
    const prefix = quantity > 1 ? `${quantity}× ` : "";
    const category = CATEGORIES[product.categoria];
    const part: CardPart = {
      label: category.label,
      group: groupOfSlot(category.slot),
      name: `${prefix}${name}`,
    };
    return [{ part, priority }];
  });
  // O sort é estável: entre prioridades iguais (extras, armazenamentos) vale a ordem da lista.
  const chosen = new Set(
    [...available].sort((a, b) => a.priority - b.priority).slice(0, Math.max(0, max)),
  );
  return available.filter((entry) => chosen.has(entry)).map((entry) => entry.part);
}

function armCandidate(scene: Scene, lookup: ProductLookup): Candidate[] {
  const arm = monitorArmOf(scene, lookup);
  return arm ? [{ produtoId: MONITOR_ARM_PRODUCT_IDS[arm], quantity: 1, priority: PRIORITY.braco }] : [];
}

function decorCandidates(scene: Scene, lookup: ProductLookup): Candidate[] {
  const shelf = wallShelfShown(scene, lookup);
  const monitors = shownMonitors(scene, lookup).filter((monitor) => monitor.shown).length;
  const quantity = ledStripQuantity(scene, monitors, shelf.strip);
  return [
    ...(shelf.shelf ? [{ produtoId: WALL_SHELF_PRODUCT_ID, quantity: 1, priority: PRIORITY.extra }] : []),
    ...(shelf.panel ? [{ produtoId: HEX_PANEL_PRODUCT_ID, quantity: 1, priority: PRIORITY.extra }] : []),
    ...(quantity > 0 ? [{ produtoId: LED_STRIP_PRODUCT_ID, quantity, priority: PRIORITY.extra }] : []),
    ...roomDecorCandidates(scene, lookup),
  ];
}

/** O tapete, o banquinho e o painel ripado que aparecem na cena, depois do resto, como na lista de peças. */
function roomDecorCandidates(scene: Scene, lookup: ProductLookup): Candidate[] {
  const shown = roomDecorShown(scene, lookup);
  return ROOM_DECOR_PIECES.filter((piece) => shown[piece]).map((piece) => ({
    produtoId: ROOM_DECOR_PRODUCT_IDS[piece],
    quantity: 1,
    priority: PRIORITY.extra,
  }));
}

/** O grupo do painel que mostra o slot (o tapete fica em "Teclado e mouse"). */
function groupOfSlot(slot: SlotId): SlotGroupId {
  const group = SLOT_GROUPS.find(
    (candidate) =>
      (candidate.slots as readonly SlotId[]).includes(slot) ||
      (GROUP_OPTIONAL_SLOTS[candidate.id] ?? []).includes(slot),
  );
  if (!group) throw new Error(`slot sem grupo: ${slot}`);
  return group.id;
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
