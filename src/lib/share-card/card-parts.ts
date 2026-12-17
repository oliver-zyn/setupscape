import {
  describeCase,
  describeChair,
  describeExtra,
  describeGpu,
  describeHexPanel,
  describeKeyboard,
  describeLedStrip,
  describeLightBar,
  describeMonitor,
  describeMonitorArm,
  describeMouse,
  describeRoomDecor,
  describeWallShelf,
  describeWristRest,
  type PieceText,
} from "@/lib/pieces/describe";
import { describeInterior } from "@/lib/pieces/describe-interior";
import { monitorArmOf, roomDecorShown, shownMonitors, wallShelfShown, wristRestShown } from "@/lib/scene/assembly";
import { extraItems } from "@/lib/scene/edit";
import { ledStripQuantity } from "@/lib/scene/led-strips";
import { lightBarAsked } from "@/lib/scene/light-bar";
import { monitorLines } from "@/lib/scene/monitors";
import { ROOM_DECOR_PIECES, type ItemOf, type Scene, type SceneItem } from "@/lib/scene/schema";
import {
  GROUP_OPTIONAL_SLOTS,
  SLOT_GROUPS,
  type SlotGroupId,
  type SlotId,
} from "@/lib/scene/slots";

/** Uma linha curta do card: a categoria e o nome da peça. */
export interface CardPart {
  /** Rótulo da categoria ("Placa de vídeo"). */
  label: string;
  /** Grupo da peça no painel do site: dá a cor do ponto ao lado do rótulo. */
  group: SlotGroupId;
  /**
   * O nome da peça pelas opções, em português ("Teclado 65% preto"), com
   * "2× " na frente quando há mais de uma.
   */
  name: string;
}

/** Linhas de peças no card de imagem. */
export const MAX_CARD_PARTS = 5;

interface Candidate {
  text: PieceText;
  /** O slot de onde a peça vem: dá o grupo dela. */
  slot: SlotId;
  quantity: number;
  /** Menor entra primeiro no card quando não cabem todas. */
  priority: number;
}

/** Quanto cada peça diz sobre o setup: decide quais entram quando não cabem todas. */
const PRIORITY = {
  gpu: 0,
  gabinete: 1,
  monitor: 2,
  braco: 3,
  teclado: 4,
  mouse: 5,
  cadeira: 6,
  cooler: 7,
  extra: 8,
  interior: 9,
} as const;

/**
 * As peças que mais dizem sobre o setup: placa de vídeo, gabinete, monitor
 * (e o braço dele, se houver), teclado, mouse e, para completar quando
 * faltar alguma, cadeira, cooler, extras e as outras peças de dentro do PC. No
 * card elas saem na ordem da lista de peças da página (`buildPartsList`:
 * gabinete, placa de vídeo, peças de dentro, monitor, teclado, mouse,
 * cadeira, extras). `cleanName` limpa o nome antes do "2×" (a imagem
 * Open Graph passa `toOgText`); peça cujo nome fica vazio dá lugar à próxima.
 */
export function cardParts(
  scene: Scene,
  max: number = MAX_CARD_PARTS,
  cleanName: (name: string) => string = (name) => name.trim(),
): CardPart[] {
  const pc = findItem(scene, "pc");
  const keyboard = findItem(scene, "teclado");
  const mouse = findItem(scene, "mouse");
  const chair = findItem(scene, "cadeira");
  const one = (text: PieceText, slot: SlotId, priority: number): Candidate => ({ text, slot, quantity: 1, priority });
  // Na ordem da lista de peças.
  const candidates: Candidate[] = [
    ...(pc ? [one(describeCase(pc), "pc", PRIORITY.gabinete)] : []),
    ...(pc?.placa_de_video ? [one(describeGpu(pc.placa_de_video), "pc", PRIORITY.gpu)] : []),
    // As peças de dentro: o cooler diz mais; as outras só completam, depois dos extras.
    ...(pc ? describeInterior(pc) : []).map(({ id, text, quantity }) => ({
      text,
      slot: "pc" as const,
      quantity,
      priority: id === "cooler" ? PRIORITY.cooler : PRIORITY.interior,
    })),
    // Os monitores da cena: dois iguais com "2×"; o que não coube na mesa fica de fora.
    ...monitorLines(shownMonitors(scene), { byOrientation: false })
      .filter((line) => line.shown)
      .map(({ item, quantity }) => ({ text: describeMonitor(item), slot: "monitor" as const, quantity, priority: PRIORITY.monitor })),
    // O braço que a cena monta, logo depois dos monitores, no grupo deles.
    ...armCandidate(scene),
    // A barra de luz no monitor 1, no grupo dele, só para completar.
    ...(lightBarAsked(scene) ? [one(describeLightBar(), "monitor", PRIORITY.extra)] : []),
    ...(keyboard ? [one(describeKeyboard(keyboard), "teclado", PRIORITY.teclado)] : []),
    // O apoio de pulso, logo depois do teclado (no grupo dele), só para completar.
    ...(keyboard?.apoio_pulso && wristRestShown(scene)
      ? [one(describeWristRest(keyboard.apoio_pulso.cor), "teclado", PRIORITY.extra)]
      : []),
    ...(mouse ? [one(describeMouse(mouse), "mouse", PRIORITY.mouse)] : []),
    ...(chair ? [one(describeChair(chair), "cadeira", PRIORITY.cadeira)] : []),
    ...extraItems(scene).map((item) => one(describeExtra(item), "extra", PRIORITY.extra)),
    // A prateleira, o painel e as fitas de LED acesas, depois dos extras, como na lista de peças.
    ...decorCandidates(scene),
  ];
  const available = candidates.flatMap(({ text, slot, quantity, priority }) => {
    const name = cleanName(text.name);
    if (name === "") return [];
    const prefix = quantity > 1 ? `${quantity}× ` : "";
    const part: CardPart = { label: text.label, group: groupOfSlot(slot), name: `${prefix}${name}` };
    return [{ part, priority }];
  });
  // O sort é estável: entre prioridades iguais (os extras) vale a ordem da lista.
  const chosen = new Set(
    [...available].sort((a, b) => a.priority - b.priority).slice(0, Math.max(0, max)),
  );
  return available.filter((entry) => chosen.has(entry)).map((entry) => entry.part);
}

function armCandidate(scene: Scene): Candidate[] {
  const arm = monitorArmOf(scene);
  return arm ? [{ text: describeMonitorArm(arm), slot: "monitor", quantity: 1, priority: PRIORITY.braco }] : [];
}

function decorCandidates(scene: Scene): Candidate[] {
  const shelf = wallShelfShown(scene);
  const monitors = shownMonitors(scene).filter((monitor) => monitor.shown).length;
  const quantity = ledStripQuantity(scene, monitors, shelf.strip);
  const extra = (text: PieceText, count = 1): Candidate => ({ text, slot: "extra", quantity: count, priority: PRIORITY.extra });
  const shownDecor = roomDecorShown(scene);
  return [
    ...(shelf.shelf ? [extra(describeWallShelf(scene.prateleira?.cor))] : []),
    ...(shelf.panel ? [extra(describeHexPanel())] : []),
    ...(quantity > 0 ? [extra(describeLedStrip(), quantity)] : []),
    // O tapete, o banquinho e o painel ripado que aparecem na cena, depois do resto, como na lista de peças.
    ...ROOM_DECOR_PIECES.filter((piece) => shownDecor[piece]).map((piece) =>
      extra(describeRoomDecor(piece, scene.decoracao?.[piece]?.cor)),
    ),
  ];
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
