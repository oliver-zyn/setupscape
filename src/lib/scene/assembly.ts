import type { ModelManifest } from "@/lib/models/manifest";
import { chairPiece } from "@/lib/pieces/resolve";
import { DESK_ANCHORS, type AnchorSurface, type SlotAnchor } from "./anchors";
import {
  findItem,
  pieceBody,
  placed,
  sizeOf,
  type AssembledItem,
  type ItemOf,
} from "./assembly-body";
import {
  asksHangingPlant,
  beyondSpeaker,
  extraEntries,
  leadArea,
  leadingDeskExtra,
  leadRoom,
  MAIN_MONITOR_KEY,
  nextExtra,
  placeFirstExtras,
  placeLateExtras,
  placeMonitorExtras,
  showsHangingPlant,
  speakerPairEdges,
  usedSurfaces,
  type ExtraOutcome,
  type LateExtras,
  type LateSurroundings,
  type LeadExtra,
} from "./assembly-extras";
import { assembleMonitors, MONITOR_ARM_KEY } from "./assembly-monitors";
import {
  assemblePc,
  pcDeskBlockers,
  type AssembledPc,
  type PcBlocker,
  type PcSurroundings,
} from "./assembly-pc";
import { assemblePeripherals, footprint, raiseOverDeskmat } from "./assembly-peripherals";
import { drawersOnRight, resolveDeskModel, type TopRect } from "./desks";
import { itemBox } from "./framing-subject";
import { assembleLedStrips, type LedStripAssembly } from "./led-strips";
import { LIGHT_BAR_KEY, lightBarGlow, placeLightBar, type LightBarGlow } from "./light-bar";
import { secondMonitorSide } from "./monitors";
import {
  assembleRoomDecor,
  mountOnSlatPanel,
  placeRoomDecor,
  roomDecorShownOf,
  type RoomDecorAssembly,
  type RoomDecorLayout,
  type RoomDecorShown,
} from "./room-decor";
import type { Scene } from "./schema";
import type { PcDeskPosition, SlotId } from "./slots";
import { asksWristRest, type WristRestLayout } from "./wrist-rest";
import {
  assembleWallShelf,
  wallShelfShownOf,
  type WallShelfAssembly,
  type WallShelfLayout,
  type WallShelfShown,
} from "./wall-shelf";

export type {
  AssembledItem,
  BoxBody,
  ItemBody,
  ModelBody,
  ModelPose,
} from "./assembly-body";
export { localBoxOf, sizeOf } from "./assembly-body";
export { DESK_EXTRA_GAP } from "./assembly-extras";
export type { ExtraOutcome } from "./assembly-extras";
export {
  MONITOR_ARM_KEY,
  MONITOR_GAP,
  monitorArmOf,
  monitorStandWidth,
  monitorsFit,
  SECOND_MONITOR_TURN,
  shownMonitors,
} from "./assembly-monitors";
export { GPU_ROTATION_Y, GPU_SOCKET, PC_MONITOR_GAP } from "./assembly-pc";
export type { PcBlocker } from "./assembly-pc";
export { KEYBOARD_MOUSE_GAP, MOUSEPAD_MAX_WIDTH } from "./assembly-peripherals";

export interface AssembledScene {
  /**
   * PC, monitor(es) e o braço deles, teclado, mouse, tapete, cadeira e
   * extras (mesa, chão, parede). O que se apoia no tampo e cruza o tapete já
   * subiu a espessura dele; o braço, preso na borda, e os monitores que ele
   * segura não sobem.
   */
  items: readonly AssembledItem[];
  /**
   * Onde a peça de cada slot está ou entraria (o PC no chão quando não cabe
   * na mesa; nos extras, a próxima superfície livre). Os marcadores apontam
   * para cá.
   */
  slotAnchors: Readonly<Record<SlotId, SlotAnchor>>;
  /** Superfícies (mesa, chão, parede) com algum extra desenhado; a prateleira não entra. */
  usedExtraSurfaces: ReadonlySet<AnchorSurface>;
  /** Não cabe mais nenhum extra: o marcador "Adicionar extra" fica como preenchido. */
  extrasFull: boolean;
  /**
   * Onde cada extra da cena ficou (o encaixe) ou por que não aparece, na
   * ordem da cena: o que não coube fica guardado na cena, não é desenhado e
   * o painel avisa.
   */
  extras: readonly ExtraOutcome[];
  /** Altura (y) do topo do monitor desenhado (sem o braço); `null` sem monitor. */
  monitorTop: number | null;
  /** Altura (y) do topo do gabinete desenhado, na mesa ou no chão; `null` sem gabinete. */
  pcTop: number | null;
  /**
   * Fitas de LED acesas (`fitas`): sob o tampo e atrás de cada monitor
   * desenhado, com os decalques de brilho delas. Fora de `items`: não são
   * peças escolhidas nem têm marcador.
   */
  ledStrips: LedStripAssembly;
  /**
   * A prateleira na parede e o painel hexagonal sob ela (`prateleira`), com
   * o lugar que cabe (ou o motivo) e o halo do painel. Fora de `items`,
   * como as fitas.
   */
  wallShelf: WallShelfAssembly;
  /**
   * O quarto vestido (`decoracao`): o tapete, o banquinho e o painel ripado,
   * com o lugar de cada um (ou `null` sem lugar). Fora de `items`: não são
   * peças escolhidas e nada sobe por cima do tapete. Com o painel desenhado,
   * o que está pendurado na parede sobre ele (em `items`, `wallShelf` e
   * `ledStrips`) já fica montado nas ripas.
   */
  roomDecor: RoomDecorAssembly;
  /** Algum projetor de estrelas está desenhado: à noite, na qualidade Alta, a cena acende as estrelas. */
  starProjector: boolean;
  /**
   * A barra de luz desenhada no topo do monitor 1 (a peça está em `items`):
   * de onde sai e para onde aponta o spot dela e a poça de luz no tampo.
   * `null` sem barra.
   */
  lightBar: LightBarGlow | null;
}

/**
 * Monta a lista do que desenhar a partir da cena (cada peça pelas opções
 * dela, `pieces/resolve.ts`) e do manifesto, nos encaixes da mesa da cena
 * (`mesa.modelo`; a `desk_120` se o site não a conhece). Mesa e quarto ficam
 * de fora (são sempre desenhados). Peça sem modelo no manifesto (ou de outra
 * categoria) vira a caixa da categoria.
 */
export function assembleScene(scene: Scene, manifest: ModelManifest | null): AssembledScene {
  const base = assembleBase(scene, manifest);
  const { desk, anchors, monitors, pc, peripherals, entries, first, bar } = base;
  const wall = placeWall(scene, base, manifest);
  const { surroundings, late } = wall;
  const decorLayout = placeRoomDecor(
    desk,
    drawersOnRight(desk, scene.mesa.gaveteiro),
    base.items,
    new Set([MONITOR_ARM_KEY, ...first.clamped]),
  );
  const roomDecor = assembleRoomDecor(scene, decorLayout, manifest);
  const { items, wallShelf, ledStrips } = mountOnSlatPanel(roomDecor.slatPanel ? decorLayout.slatPanel : null, {
    items: [...base.items, ...late.wall, ...late.shelf],
    shelfItemKeys: new Set(late.shelf.map((item) => item.key)),
    wallShelf: wall.wallShelf,
    ledStrips: wall.ledStrips,
  });
  const next = nextExtra({
    entries,
    first,
    late,
    items: base.items,
    surroundings,
    leadRoom: base.room,
    desk,
    anchors,
    extraCount: scene.itens.filter((item) => item.slot === "extra").length,
  });
  const extras = [...first.outcomes, ...late.outcomes].sort((a, b) => a.index - b.index);
  const stars = new Set(entries.filter((entry) => entry.categoria === "star_projector").map((entry) => entry.index));
  return {
    items,
    slotAnchors: {
      pc: pc.anchor,
      monitor: monitors.anchor,
      ...peripherals.anchors,
      cadeira: anchors.cadeira,
      extra: next.anchor,
    },
    usedExtraSurfaces: usedSurfaces(first, late),
    extrasFull: next.full,
    extras,
    monitorTop: topOf(
      items.filter((item) => item.key !== MONITOR_ARM_KEY && item.key !== LIGHT_BAR_KEY),
      "monitor",
    ),
    pcTop: topOf(items, "pc"),
    ledStrips,
    wallShelf,
    roomDecor,
    starProjector: extras.some((outcome) => outcome.blocker === null && stars.has(outcome.index)),
    lightBar: bar ? lightBarGlow(bar, desk) : null,
  };
}

/**
 * Tudo menos a prateleira, o que vai nela e os pôsteres depois do 1º: as
 * peças, os extras da mesa e do chão e o 1º pôster, já sobre o tapete. É o
 * que a prateleira e as fitas olham para achar o lugar delas.
 */
function assembleBase(scene: Scene, manifest: ModelManifest | null) {
  const desk = resolveDeskModel(scene.mesa.modelo);
  const anchors = DESK_ANCHORS[desk];
  const { monitors, entries, lead, room, pc } = beforeCase(scene, manifest);
  const peripherals = assemblePeripherals(scene, manifest, anchors, caseOnTop(pc.items));
  const fixed = [
    ...pc.items,
    ...monitors.items,
    ...(monitors.arm ? [monitors.arm] : []),
    ...peripherals.items,
    ...assembleChair(findItem(scene, "cadeira"), manifest, anchors.cadeira),
  ];
  const placedFirst = placeFirstExtras(entries, lead, fixed, desk, anchors);
  const raised = raiseOverDeskmat(
    [...fixed, ...placedFirst.desk, ...placedFirst.floor, ...placedFirst.wall],
    anchors.topY,
    new Set([...monitors.onArm, MONITOR_ARM_KEY, ...placedFirst.clamped]),
  );
  // A webcam e a barra de luz vão no monitor já na altura final (o tapete pode tê-lo levantado).
  const onMonitor = placeMonitorExtras(entries, raised, scene.barra_luz !== undefined);
  const bar = placeLightBar(scene, raised.find((item) => item.key === MAIN_MONITOR_KEY), manifest);
  const first = { ...placedFirst, outcomes: [...placedFirst.outcomes, ...onMonitor.outcomes] };
  const items = [...raised, ...onMonitor.items, ...(bar ? [bar] : [])];
  return { desk, anchors, monitors, pc, peripherals, entries, first, room, items, bar };
}

type AssembledBase = ReturnType<typeof assembleBase>;

/** A prateleira e o painel, as fitas e os extras que vêm depois deles (a prateleira e os outros pôsteres). */
interface WallAssembly {
  wallShelf: WallShelfAssembly;
  ledStrips: LedStripAssembly;
  surroundings: LateSurroundings;
  late: LateExtras;
}

/**
 * A parede sobre a base. Com uma planta pendente pedida, a prateleira sobe
 * para os ramos caírem livres (`raiseForPlant`), mas só se a planta aparece
 * nela assim e o painel pedido não perde o lugar com a subida: senão fica na
 * altura de sempre, e a planta que não tem lugar lá fica guardada com o
 * motivo (`folhagem`, `cheia`…).
 */
function placeWall(scene: Scene, base: AssembledBase, manifest: ModelManifest | null): WallAssembly {
  const at = (raiseForPlant: boolean) => assembleWall(scene, base, manifest, raiseForPlant);
  if (scene.prateleira === undefined || !asksHangingPlant(base.entries)) return at(false);
  const raised = at(true);
  if (!showsHangingPlant(base.entries, raised.late)) return at(false);
  if (raised.wallShelf.layout.panelBlocker !== "espaco") return raised;
  const plain = at(false);
  return plain.wallShelf.layout.panelBlocker === "espaco" ? raised : plain;
}

function assembleWall(
  scene: Scene,
  { desk, anchors, items, entries }: AssembledBase,
  manifest: ModelManifest | null,
  raiseForPlant: boolean,
): WallAssembly {
  const wallShelf = assembleWallShelf(scene, desk, items, manifest, raiseForPlant);
  const ledStrips = assembleLedStrips(scene, desk, items, manifest, wallShelf.shelf ? wallShelf.layout.shelf : null);
  const surroundings: LateSurroundings = {
    shelfAsked: scene.prateleira !== undefined,
    shelf: scene.prateleira === undefined ? null : wallShelf.layout.shelf,
    panel: wallShelf.panel ? wallShelf.layout.panel : null,
    glow: [...ledStrips.glow, ...wallShelf.glow],
  };
  return { wallShelf, ledStrips, surroundings, late: placeLateExtras(entries, items, surroundings, anchors) };
}

/**
 * Onde a prateleira e o painel caberiam na cena como ela está (ou por que
 * não), pedidos ou não, como a montagem decidiria com os dois ligados: o
 * painel da cena usa para bloquear o interruptor que não cabe e dizer o
 * motivo.
 */
export function wallShelfFit(scene: Scene, manifest: ModelManifest | null = null): WallShelfLayout {
  const asked: Scene = { ...scene, prateleira: { ...scene.prateleira, painel: true } };
  return placeWall(asked, assembleBase(asked, manifest), manifest).wallShelf.layout;
}

/**
 * O que a cena desenha da prateleira (ela, o painel e a fita na borda), para
 * a lista de peças e o card. Sem o manifesto: as caixas têm as medidas dos
 * modelos, e a decisão é a mesma da cena.
 */
export function wallShelfShown(scene: Scene): WallShelfShown {
  if (scene.prateleira === undefined) {
    return { shelf: false, panel: false, strip: false };
  }
  return wallShelfShownOf(scene, assembleScene(scene, null).wallShelf.layout);
}

/**
 * Onde o tapete, o banquinho e o painel ripado caberiam na cena como ela
 * está (pedidos ou não): o painel da cena usa para bloquear o interruptor
 * que não cabe e dizer o motivo.
 */
export function roomDecorFit(scene: Scene, manifest: ModelManifest | null = null): RoomDecorLayout {
  return assembleScene(scene, manifest).roomDecor.layout;
}

/**
 * O que a cena desenha do quarto vestido, para a lista de peças e o card.
 * Sem o manifesto: as caixas têm as medidas dos modelos, e a decisão é a
 * mesma da cena.
 */
export function roomDecorShown(scene: Scene): RoomDecorShown {
  if (scene.decoracao === undefined) {
    return { tapete: false, banquinho: false, painel_ripado: false };
  }
  return roomDecorShownOf(scene, assembleScene(scene, null).roomDecor.layout);
}

/**
 * Onde o apoio de pulso caberia na cena como ela está (pedido ou não), ou
 * por que não: o painel usa para bloquear o interruptor que não cabe e dizer
 * o motivo. Só olha o teclado e a mesa (o gabinete e os extras não mudam).
 */
export function wristRestFit(scene: Scene, manifest: ModelManifest | null = null): WristRestLayout {
  const anchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  return assemblePeripherals(scene, manifest, anchors).wristRest;
}

/** A cena desenha o apoio de pulso (pedido, com o teclado na cena e cabendo), para a lista de peças e o card. */
export function wristRestShown(scene: Scene): boolean {
  return asksWristRest(scene) && wristRestFit(scene).blocker === null;
}

/**
 * O que a montagem põe antes do gabinete (monitores, o braço deles e o 1º
 * extra de cima da mesa), o que disso o gabinete na mesa não pode cobrir e o
 * gabinete. O 1º extra fica do lado oposto ao segundo monitor (`leadRoom`).
 * Com caixas de som, uma decisão só: o 1º extra sai do lugar de sempre para
 * fora da caixa do lado dele só se, com ele lá, o gabinete (onde ele fica
 * então) deixa o par inteiro no tampo; senão o 1º extra fica no lugar de
 * sempre e o par não cabe. Os outros extras da mesa vêm depois e desviam do
 * gabinete.
 */
function beforeCase(scene: Scene, manifest: ModelManifest | null) {
  const desk = resolveDeskModel(scene.mesa.modelo);
  const anchors = DESK_ANCHORS[desk];
  const monitors = assembleMonitors(scene, manifest, anchors);
  const span = spanOf(monitors.items);
  const entries = extraEntries(scene, manifest);
  const secondLeft = monitors.items.length > 1 && secondMonitorSide(scene) === "esquerda";
  const room = leadRoom(span, secondLeft, anchors);
  const around = (lead: LeadExtra | null): PcSurroundings => ({
    monitors: span,
    arm: monitors.armArea,
    deskExtras: lead ? [leadArea(lead)] : [],
    drawersRight: drawersOnRight(desk, scene.mesa.gaveteiro),
  });
  const withLead = (lead: LeadExtra | null) => {
    const surroundings = around(lead);
    return { lead, surroundings, pc: assemblePc(findItem(scene, "pc"), manifest, surroundings, anchors) };
  };
  const plain = withLead(leadingDeskExtra(entries, room, monitors.items, anchors));
  const monitorSet = [...monitors.items, ...(monitors.arm ? [monitors.arm] : [])];
  const pairEdges = (pc: AssembledPc) => speakerPairEdges(entries, monitorSet, pc.items, desk, anchors);
  const chosen = (() => {
    const pair = pairEdges(plain.pc);
    if (pair === null) return plain;
    const lead = leadingDeskExtra(entries, beyondSpeaker(room, pair), monitors.items, anchors);
    if (samePlace(lead, plain.lead)) return plain;
    const moved = withLead(lead);
    return pairEdges(moved.pc) === null ? plain : moved;
  })();
  return { monitors, entries, room, ...chosen };
}

/** Os dois 1º extras estão no mesmo lugar (ou não há nenhum): o gabinete fica igual. */
function samePlace(a: LeadExtra | null, b: LeadExtra | null): boolean {
  if (a === null || b === null) return a === b;
  return a.item.rotationY === b.item.rotationY && a.item.position.every((value, axis) => value === b.item.position[axis]);
}

/**
 * Por que o gabinete da cena não cabe em cada lado do tampo (`null`: cabe),
 * como `assembleScene` decide; `null` sem gabinete. O painel usa para
 * bloquear a posição que não cabe e dizer o motivo.
 */
export function pcDeskFit(
  scene: Scene,
  manifest: ModelManifest | null = null,
): Readonly<Record<PcDeskPosition, PcBlocker | null>> | null {
  const anchors = DESK_ANCHORS[resolveDeskModel(scene.mesa.modelo)];
  const { surroundings } = beforeCase(scene, manifest);
  return pcDeskBlockers(findItem(scene, "pc"), manifest, surroundings, anchors);
}

/** O contorno do gabinete desenhado no tampo; `null` sem gabinete ou com ele no chão. */
function caseOnTop(pcItems: readonly AssembledItem[]): TopRect | null {
  const drawn = pcItems.find((item) => item.slot === "pc" && item.position[1] > 0);
  return drawn ? footprint(drawn) : null;
}

function assembleChair(
  item: ItemOf<"cadeira"> | undefined,
  manifest: ModelManifest | null,
  anchor: SlotAnchor,
): AssembledItem[] {
  return item ? [placed("cadeira", "cadeira", anchor, pieceBody(chairPiece(item), manifest))] : [];
}

interface MonitorSpan {
  /** Menor x da borda esquerda. */
  left: number;
  /** Maior x da borda direita. */
  right: number;
}

/** Bordas dos monitores desenhados, pela caixa de cada um com o giro (o segundo vira para a cadeira); `null` sem monitor. */
function spanOf(monitors: readonly AssembledItem[]): MonitorSpan | null {
  if (monitors.length === 0) {
    return null;
  }
  const bounds = monitors.map(itemBox);
  return {
    left: Math.min(...bounds.map((bound) => bound.min[0])),
    right: Math.max(...bounds.map((bound) => bound.max[0])),
  };
}

/** Altura (y) do topo mais alto das peças do slot; `null` sem nenhuma. */
function topOf(items: readonly AssembledItem[], slot: SlotId): number | null {
  const tops = items
    .filter((item) => item.slot === slot)
    .map(({ position: [, y], body }) => y + sizeOf(body)[1]);
  return tops.length > 0 ? Math.max(...tops) : null;
}
