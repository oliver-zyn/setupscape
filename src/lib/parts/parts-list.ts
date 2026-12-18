import { editorGroup, type EditorGroupId } from "@/lib/editor/groups";
import {
  colorName,
  describeCase,
  describeChair,
  describeDesk,
  describeDeskmat,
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
import {
  casePiece,
  chairPiece,
  deskmatPiece,
  extraPiece,
  fixedPiece,
  gpuPiece,
  keyboardPiece,
  monitorPiece,
  mousePiece,
  type Piece,
} from "@/lib/pieces/resolve";
import { monitorArmOf, roomDecorShown, shownMonitors, wallShelfShown, wristRestShown } from "@/lib/scene/assembly";
import { extraItems } from "@/lib/scene/edit";
import { ledStripColor, ledStripQuantity } from "@/lib/scene/led-strips";
import { lightBarAsked, lightBarColor } from "@/lib/scene/light-bar";
import { ROOM_DECOR_MODELS } from "@/lib/scene/room-decor";
import { monitorLines } from "@/lib/scene/monitors";
import { ROOM_DECOR_PIECES, type ItemOf, type Scene, type SceneItem } from "@/lib/scene/schema";
import { hexPanelColor } from "@/lib/scene/wall-shelf";

/**
 * Os grupos da lista, na ordem do que se vê: a mesa, o que fica em cima
 * dela, a cadeira, o PC e, no fim, a decoração (os extras e o que a cena põe
 * no quarto). São grupos do editor, com o nome e a zona de cor dele.
 */
export type PartsGroupId = Exclude<EditorGroupId, "quarto">;

export const PARTS_GROUP_ORDER: readonly PartsGroupId[] = ["mesa", "monitor", "perifericos", "cadeira", "pc", "decoracao"];

export interface PartsLine {
  /** Chave estável da linha (serve de `key` no React). */
  key: string;
  /** Rótulo da categoria ("Gabinete", "Placa de vídeo"). */
  categoryLabel: string;
  /** Unidades: monitores iguais lado a lado ou as fitas de LED acesas. */
  quantity: number;
  /** O nome em português pelas opções ("Teclado 65% preto"), com a nota do monitor ("(retrato)"). */
  name: string;
  /** A medida principal, na mono ("34\"", "90 × 40 cm"); `null` sem medida. */
  measure: string | null;
  /** Os detalhes da dica e do texto copiado ("lateral de vidro", "luz roxa"). */
  details: readonly string[];
  /** A cor da peça, ou a da luz que ela acende (`#rrggbb`), para a amostra da dica; `null` sem cor. */
  color: string | null;
}

export interface PartsGroup {
  id: PartsGroupId;
  label: string;
  /** As linhas à mostra (no PC, o gabinete e a placa de vídeo). */
  lines: readonly PartsLine[];
  /** As outras peças de dentro do PC, recolhidas em "Por dentro"; vazio nos outros grupos. */
  inside: readonly PartsLine[];
}

/** Uma peça da cena já descrita, antes de virar linha. */
interface PartEntry {
  key: string;
  text: PieceText;
  quantity?: number;
  color: string | null;
  /** Depois do nome, como " (retrato)". */
  note?: string;
  /** Detalhes depois dos da descrição ("luz roxa"). */
  extraDetails?: readonly string[];
}

/**
 * A lista das peças da cena, agrupada na ordem do que se vê
 * (`PARTS_GROUP_ORDER`): Mesa, Monitor, Periféricos (teclado, mouse e
 * tapete), Cadeira, PC (gabinete e placa de vídeo, com as peças de dentro à
 * parte) e Decoração. Grupos vazios ficam de fora. A mesa existe em toda
 * cena e entra junto com as outras peças: sem nenhuma outra, a lista fica
 * vazia. Cada peça pelas opções dela, em português: sem marca, preço nem
 * link de loja.
 */
export function buildPartsList(scene: Scene): PartsGroup[] {
  const pc = findItem(scene, "pc");
  const entries: Readonly<Record<PartsGroupId, { lines: PartEntry[]; inside?: PartEntry[] }>> = {
    mesa: { lines: [{ key: "mesa", text: describeDesk(scene.mesa), color: scene.mesa.cor }] },
    monitor: { lines: monitorEntries(scene) },
    perifericos: {
      lines: [
        ...itemEntry("teclado", findItem(scene, "teclado"), describeKeyboard, keyboardPiece),
        ...wristRestEntry(scene),
        ...itemEntry("mouse", findItem(scene, "mouse"), describeMouse, mousePiece),
        ...itemEntry("tapete", findItem(scene, "tapete"), describeDeskmat, deskmatPiece),
      ],
    },
    cadeira: { lines: itemEntry("cadeira", findItem(scene, "cadeira"), describeChair, chairPiece) },
    pc: { lines: pcEntries(pc), inside: insideEntries(pc) },
    decoracao: { lines: [...extraEntries(scene), ...decorEntries(scene)] },
  };
  const groups = PARTS_GROUP_ORDER.map((id) => ({
    id,
    label: editorGroup(id).label,
    lines: entries[id].lines.map(toLine),
    inside: (entries[id].inside ?? []).map(toLine),
  })).filter((group) => group.lines.length + group.inside.length > 0);
  return groups.some((group) => group.id !== "mesa") ? groups : [];
}

/** Quantas peças a lista tem: uma por linha, com as de dentro do PC ("2× Monitor" conta uma). */
export function partsCount(groups: readonly PartsGroup[]): number {
  return groups.reduce((total, group) => total + group.lines.length + group.inside.length, 0);
}

/**
 * A lista em texto simples, um grupo por bloco e uma peça por linha:
 * "- Monitor: 2× Monitor plano de 27\" branco". As peças de dentro do PC
 * vêm logo depois dele, mesmo recolhidas na tela. Lista vazia devolve "".
 */
export function partsListAsText(groups: readonly PartsGroup[]): string {
  return groups
    .map((group) =>
      [group.label, ...[...group.lines, ...group.inside].map((line) => `- ${lineAsText(line)}`)].join("\n"),
    )
    .join("\n\n");
}

function lineAsText(line: PartsLine): string {
  const quantity = line.quantity > 1 ? `${line.quantity}× ` : "";
  return `${line.categoryLabel}: ${quantity}${[line.name, ...line.details].join(" · ")}`;
}

function toLine({ key, text, quantity = 1, color, note = "", extraDetails = [] }: PartEntry): PartsLine {
  return {
    key,
    categoryLabel: text.label,
    quantity,
    name: `${text.name}${note}`,
    measure: text.measure,
    details: [...text.details, ...extraDetails],
    color,
  };
}

function findItem<S extends SceneItem["slot"]>(scene: Scene, slot: S): ItemOf<S> | undefined {
  return scene.itens.find((item): item is ItemOf<S> => item.slot === slot);
}

/** A cor que a cena desenha na peça: a escolhida, senão a padrão. */
function colorOf(piece: Piece): string | null {
  return piece.params.cor ?? null;
}

function itemEntry<S extends "teclado" | "mouse" | "tapete" | "cadeira">(
  slot: S,
  item: ItemOf<S> | undefined,
  describe: (item: ItemOf<S>) => PieceText,
  piece: (item: ItemOf<S>) => Piece,
): PartEntry[] {
  return item ? [{ key: slot, text: describe(item), color: colorOf(piece(item)) }] : [];
}

/** O gabinete e a placa de vídeo: o que o grupo PC mostra. */
function pcEntries(pc: ItemOf<"pc"> | undefined): PartEntry[] {
  if (!pc) return [];
  const gpu = pc.placa_de_video;
  return [
    { key: "pc", text: describeCase(pc), color: colorOf(casePiece(pc)) },
    ...(gpu ? [{ key: "pc:gpu", text: describeGpu(gpu), color: colorOf(gpuPiece(gpu)) }] : []),
  ];
}

/** As outras peças de dentro, como a cena desenha (as escolhas e os padrões do gabinete). */
function insideEntries(pc: ItemOf<"pc"> | undefined): PartEntry[] {
  if (!pc) return [];
  return describeInterior(pc).map(({ id, text, color, quantity }) => ({ key: `pc:${id}`, text, color, quantity }));
}

/** "luz roxa": a cor da luz que a peça acende, para o texto. */
function lightDetail(color: string): string {
  return `luz ${colorName(color, "f")}`;
}

/**
 * Os monitores como aparecem na cena: dois iguais desenhados numa linha com
 * "2×"; diferentes (formato, tamanho, cor ou orientação), um por linha. O
 * que não coube na mesa fica numa linha própria, avisando. Depois deles, o
 * braço que a cena monta ("Braço articulado duplo") e a barra de luz no
 * monitor 1, com a cor que ela acende.
 */
function monitorEntries(scene: Scene): PartEntry[] {
  const lines = monitorLines(shownMonitors(scene), { byOrientation: true });
  const arm = monitorArmOf(scene);
  return [
    ...lines.map(({ item, portrait, quantity, shown }, index) => ({
      key: index === 0 ? "monitor" : `monitor:${index}`,
      text: describeMonitor(item),
      quantity,
      color: colorOf(monitorPiece(item)),
      ...monitorNote(portrait, shown),
    })),
    ...(arm ? [{ key: "monitor:braco", text: describeMonitorArm(arm), color: null }] : []),
    ...lightBarEntry(scene),
  ];
}

/** A barra de luz, quando a cena a mostra no monitor 1, com a cor que ela acende. */
function lightBarEntry(scene: Scene): PartEntry[] {
  const color = lightBarAsked(scene) ? lightBarColor(scene) : null;
  return color === null
    ? []
    : [{ key: "monitor:barra_luz", text: describeLightBar(), color, extraDetails: [lightDetail(color)] }];
}

function monitorNote(portrait: boolean, shown: boolean): Pick<PartEntry, "note"> {
  if (!shown) return { note: " (não coube na mesa)" };
  return portrait ? { note: " (retrato)" } : {};
}

/** O apoio de pulso, logo depois do teclado, quando aparece na cena, com a cor escolhida. */
function wristRestEntry(scene: Scene): PartEntry[] {
  const rest = findItem(scene, "teclado")?.apoio_pulso;
  if (!rest || !wristRestShown(scene)) return [];
  const text = describeWristRest(rest.cor);
  return [{ key: "teclado:apoio_pulso", text, color: colorOf(fixedPiece("wrist_rest", rest.cor)) }];
}

function extraEntries(scene: Scene): PartEntry[] {
  // Pelo id; sem ele, com a posição (o mesmo tipo pode se repetir).
  return extraItems(scene).map((item, index) => ({
    key: item.id !== undefined ? `extra:id:${item.id}` : `extra:${index}:${item.tipo}`,
    text: describeExtra(item),
    color: colorOf(extraPiece(item)),
  }));
}

/**
 * No fim dos extras, o que a cena põe sozinha: a prateleira e o painel
 * hexagonal, quando aparecem na parede (com a cor da tábua e a luz do
 * painel), e as fitas de LED acesas numa linha só ("3× Fita de LED"),
 * contando a da mesa, uma atrás de cada monitor desenhado e a da prateleira,
 * com a cor que elas acendem.
 */
function decorEntries(scene: Scene): PartEntry[] {
  const shelf = wallShelfShown(scene);
  const entries: PartEntry[] = [];
  if (shelf.shelf) {
    const text = describeWallShelf(scene.prateleira?.cor);
    entries.push({ key: "extra:prateleira", text, color: colorOf(fixedPiece("wall_shelf", scene.prateleira?.cor)) });
  }
  const panelColor = hexPanelColor(scene);
  if (shelf.panel && panelColor !== null) {
    entries.push({
      key: "extra:painel-hexagonal",
      text: describeHexPanel(),
      color: panelColor,
      extraDetails: [lightDetail(panelColor)],
    });
  }
  const color = ledStripColor(scene);
  const monitors = shownMonitors(scene).filter((monitor) => monitor.shown).length;
  const quantity = ledStripQuantity(scene, monitors, shelf.strip);
  if (color !== null && quantity > 0) {
    entries.push({ key: "extra:fitas", text: describeLedStrip(), quantity, color, extraDetails: [lightDetail(color)] });
  }
  return [...entries, ...roomDecorEntries(scene)];
}

/** O quarto vestido que aparece na cena (o tapete, o banquinho, o painel ripado), com a cor escolhida. */
function roomDecorEntries(scene: Scene): PartEntry[] {
  const shown = roomDecorShown(scene);
  return ROOM_DECOR_PIECES.filter((piece) => shown[piece]).map((piece) => {
    const cor = scene.decoracao?.[piece]?.cor;
    return {
      key: `extra:${piece}`,
      text: describeRoomDecor(piece, cor),
      color: colorOf(fixedPiece(ROOM_DECOR_MODELS[piece], cor)),
    };
  });
}
