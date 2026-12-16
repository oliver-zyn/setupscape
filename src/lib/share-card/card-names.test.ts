import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/pieces/categories";
import {
  describeCase,
  describeChair,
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
import { ROOM_DECOR_PIECES } from "@/lib/scene/schema";
import { SLOTS } from "@/lib/scene/slots";
import { CARD_TYPEFACES, parseCardFont } from "./card-style";
import { readFontMetrics, textWidth } from "./font-metrics";
import { OG_CARD_FORMAT, SHARE_CARD_FORMATS, type CardFormat } from "./formats";
import { cardLabel, layoutShareCard } from "./layout";
import { MAX_OG_PARTS } from "./og-card";
import { toOgText } from "./og-text";
import { ELLIPSIS, type MeasureText } from "./text";

/**
 * Varre os nomes de todas as opções do editor (cada formato, tamanho, tipo e
 * variante, em cada cor das paletas e em cores fora delas): o nome sai
 * inteiro no card story, no card feed e na imagem do link, com letras que a
 * fonte da imagem desenha.
 *
 * A medida é a das próprias fontes (as instâncias estáticas da Archivo em
 * `src/app/fonts/`), com uma folga `FONT_SLACK` para diferenças de desenho
 * entre o canvas e o servidor.
 */
const FONT_SLACK = 1.05;

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const metricsByFile = new Map(
  CARD_TYPEFACES.map((face) => [
    face.ogFile,
    readFontMetrics(readFileSync(path.join(projectRoot, "src/app/fonts", face.ogFile))),
  ]),
);

const measure: MeasureText = (text, font) => {
  const parsed = parseCardFont(font);
  const metrics = parsed && metricsByFile.get(parsed.face.ogFile);
  if (!parsed || !metrics) throw new Error(`fonte sem instância: ${font}`);
  return textWidth(metrics, text, parsed.size) * FONT_SLACK;
};

/** As cores das paletas do site e algumas fora delas (o nome vai pela família do tom). */
const COLORS = [
  "#1e1f24", "#f1f1f1", "#8a8d93", "#c4c7cc", "#c0392b", "#2f5fd0", "#3a8f5a", "#ec8fb0", "#c9a47c",
  "#e8735c", "#b9a3f0", "#7e57c2", "#7b5a43", "#2b2d36", "#efe6d8", "#ff9900", "#ffee00", "#00ffcc",
];

/** Todas as peças que o card e a lista podem mostrar, uma por combinação de opções e cor. */
function allPieces(): { text: PieceText; quantity: number }[] {
  const one = (text: PieceText) => ({ text, quantity: 1 });
  const pieces: { text: PieceText; quantity: number }[] = [];
  for (const cor of COLORS) {
    for (const tamanho of CASE_SIZES) {
      for (const estilo of tamanho === "medio" ? CASE_STYLES : [undefined]) {
        for (const lateral of CASE_SIDES) {
          pieces.push(one(describeCase({ slot: "pc", tamanho, ...(estilo ? { estilo } : {}), lateral, cor })));
        }
      }
    }
    for (const ventoinhas of GPU_FAN_COUNTS) pieces.push(one(describeGpu({ ventoinhas, cor })));
    for (const formato of MONITOR_FORMATS) {
      for (const tamanho of MONITOR_SIZES[formato]) {
        pieces.push({ text: describeMonitor({ formato, tamanho, cor }), quantity: SLOTS.monitor.maxItems });
      }
    }
    for (const formato of KEYBOARD_FORMATS) pieces.push(one(describeKeyboard({ formato, cor })));
    pieces.push(one(describeWristRest(cor)), one(describeMouse({ cor })), one(describeWallShelf(cor)));
    for (const tamanho of DESKMAT_SIZES) pieces.push(one(describeDeskmat({ tamanho, cor })));
    for (const tipo of CHAIR_TYPES) pieces.push(one(describeChair({ tipo, cor })));
    for (const tipo of EXTRA_TYPES) {
      const variants = variantIdsOf(tipo);
      for (const variante of variants.length > 0 ? variants : [undefined]) {
        pieces.push(one(describeExtra({ tipo, ...(variante ? { variante } : {}), cor })));
      }
    }
    for (const piece of ROOM_DECOR_PIECES) pieces.push(one(describeRoomDecor(piece, cor)));
  }
  return pieces;
}

const PIECES = allPieces();
const NAMES = [...new Set(PIECES.map(({ text }) => text.name))];

/** O rótulo mais largo que o card pode ter (em caixa alta): deixa a coluna dos nomes no mínimo. */
const widestLabel = Object.values(CATEGORIES)
  .map((category) => category.label)
  .reduce((widest, label) =>
    measure(cardLabel(label), "semi-expanded 650 20px x") > measure(cardLabel(widest), "semi-expanded 650 20px x")
      ? label
      : widest,
  );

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

  it("a fonte da imagem do link desenha todos os nomes e rótulos, sem limpar nada", () => {
    const labels = [...new Set(PIECES.map(({ text }) => text.label))];
    expect([...NAMES, ...labels].filter((text) => toOgText(text) !== text)).toEqual([]);
  });

  const FORMATS: CardFormat[] = [SHARE_CARD_FORMATS.story, SHARE_CARD_FORMATS.feed, OG_CARD_FORMAT];

  it.each(FORMATS)("$id: nenhum nome nem rótulo termina em reticências", (format) => {
    const problems: string[] = [];
    // Cada nome com outros curtos e com o rótulo mais largo: a lista diminui pelo nome mais longo.
    const filler = { label: widestLabel, group: "pc" as const, name: "Mouse preto" };
    const others = format.id === "og" ? MAX_OG_PARTS - 1 : 4;
    for (const { text, quantity } of PIECES) {
      const name = quantity > 1 ? `${quantity}× ${text.name}` : text.name;
      const layout = layoutShareCard(
        format,
        {
          title: "Meu canto de jogo com luz roxa",
          parts: [{ label: widestLabel, group: "pc", name }, ...Array.from({ length: others }, () => filler)],
          link: "setupscape.app/s/Ab3dE9xYz1",
        },
        measure,
      );
      const cut = layout.texts.filter(
        (entry) => (entry.role === "name" || entry.role === "label") && entry.text.endsWith(ELLIPSIS),
      );
      if (cut.length > 0) problems.push(name);
    }
    expect([...new Set(problems)]).toEqual([]);
  });
});
