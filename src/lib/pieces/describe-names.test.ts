import { describe, expect, it } from "vitest";
import {
  describeCase,
  describeChair,
  describeDesk,
  describeDeskmat,
  describeExtra,
  describeGpu,
  describeKeyboard,
  describeMonitor,
  describeMouse,
  describeRoomDecor,
  describeWallShelf,
  describeWristRest,
  type PieceText,
} from "@/lib/pieces/describe";
import {
  CASE_SIDES,
  CASE_SIZES,
  CASE_STYLES,
  CHAIR_TYPES,
  DESKMAT_SIZES,
  EXTRA_TYPES,
  GPU_FAN_COUNTS,
  MONITOR_FORMATS,
  MONITOR_SIZES,
  variantIdsOf,
} from "@/lib/pieces/options";
import { KEYBOARD_FORMATS } from "@/lib/models/keyboard-layouts";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import { ROOM_DECOR_PIECES } from "@/lib/scene/schema";
import { DRAWER_SIDES } from "@/lib/scene/slots";

/**
 * Varre os nomes de todas as opções do editor (cada formato, tamanho, tipo e
 * variante, em cada cor das paletas e em cores fora delas, e cada mesa): é o
 * que a lista de peças do link mostra e o que "Copiar lista" leva.
 */

/** As cores das paletas do site e algumas fora delas (o nome vai pela família do tom). */
const COLORS = [
  "#1e1f24", "#f1f1f1", "#8a8d93", "#c4c7cc", "#c0392b", "#2f5fd0", "#3a8f5a", "#ec8fb0", "#c9a47c",
  "#e8735c", "#b9a3f0", "#7e57c2", "#7b5a43", "#2b2d36", "#efe6d8", "#ff9900", "#ffee00", "#00ffcc",
];

/** Todas as peças que a lista pode mostrar, uma por combinação de opções e cor. */
function allPieces(): PieceText[] {
  const pieces: PieceText[] = [];
  for (const cor of COLORS) {
    for (const modelo of DESK_MODEL_IDS) {
      for (const gaveteiro of DRAWER_SIDES) pieces.push(describeDesk({ modelo, cor, gaveteiro }));
    }
    for (const tamanho of CASE_SIZES) {
      for (const estilo of tamanho === "medio" ? CASE_STYLES : [undefined]) {
        for (const lateral of CASE_SIDES) {
          pieces.push(describeCase({ slot: "pc", tamanho, ...(estilo ? { estilo } : {}), lateral, cor }));
        }
      }
    }
    for (const ventoinhas of GPU_FAN_COUNTS) pieces.push(describeGpu({ ventoinhas, cor }));
    for (const formato of MONITOR_FORMATS) {
      for (const tamanho of MONITOR_SIZES[formato]) pieces.push(describeMonitor({ formato, tamanho, cor }));
    }
    for (const formato of KEYBOARD_FORMATS) pieces.push(describeKeyboard({ formato, cor }));
    pieces.push(describeWristRest(cor), describeMouse({ cor }), describeWallShelf(cor));
    for (const tamanho of DESKMAT_SIZES) pieces.push(describeDeskmat({ tamanho, cor }));
    for (const tipo of CHAIR_TYPES) pieces.push(describeChair({ tipo, cor }));
    for (const tipo of EXTRA_TYPES) {
      const variants = variantIdsOf(tipo);
      for (const variante of variants.length > 0 ? variants : [undefined]) {
        pieces.push(describeExtra({ tipo, ...(variante ? { variante } : {}), cor }));
      }
    }
    for (const piece of ROOM_DECOR_PIECES) pieces.push(describeRoomDecor(piece, cor));
  }
  return pieces;
}

const PIECES = allPieces();
const NAMES = [...new Set(PIECES.map((text) => text.name))];

describe("nomes das peças pelas opções", () => {
  it("varre centenas de nomes diferentes", () => {
    expect(NAMES.length).toBeGreaterThan(500);
  });

  it("em português natural: começa em maiúscula, sem id de opção, sem espaço sobrando", () => {
    const problems = NAMES.filter(
      (name) => !/^\p{Lu}/u.test(name) || /[_#]|\s{2}|^\s|\s$/u.test(name) || /\bundefined\b|\bnull\b/u.test(name),
    );
    expect(problems).toEqual([]);
  });

  it("detalhes também: começam em minúscula, sem id de opção nem espaço sobrando", () => {
    const details = [...new Set(PIECES.flatMap((text) => text.details))];
    const problems = details.filter(
      (detail) => !/^[\p{Ll}\d]/u.test(detail) || /[_#]|\s{2}|^\s|\s$/u.test(detail) || /\bundefined\b|\bnull\b/u.test(detail),
    );
    expect(problems).toEqual([]);
  });
});
