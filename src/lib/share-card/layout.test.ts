import { describe, expect, it } from "vitest";
import type { CardPart } from "./card-parts";
import { SHARE_CARD_FORMAT_IDS, SHARE_CARD_FORMATS } from "./formats";
import {
  CARD_BRAND,
  CARD_COLORS,
  CARD_LINK_PREFIX,
  layoutShareCard,
  type CardText,
  type ShareCardLayout,
} from "./layout";
import { ELLIPSIS, type MeasureText } from "./text";

/** Largura proporcional ao tamanho da fonte: 0,55 do tamanho por caractere. */
const measure: MeasureText = (text, font) => {
  const size = Number(/(\d+)px/.exec(font)?.[1] ?? 16);
  return Array.from(text).length * size * 0.55;
};

const SHORT_PARTS: CardPart[] = [
  { label: "Placa de vídeo", name: "GeForce RTX 4070" },
  { label: "Processador", name: "Ryzen 7 7800X3D" },
  { label: "Monitor", name: "2× LG 27GP850-B" },
];

const LONG_NAME =
  "ASUS ROG Strix GeForce RTX 4090 OC Edition 24GB GDDR6X White Gaming Graphics Card com nome enorme";
const LONG_PARTS: CardPart[] = [
  "Placa de vídeo",
  "Processador",
  "Monitor",
  "Teclado",
  "Mouse",
  "Cadeira",
].map((label) => ({ label, name: LONG_NAME }));

const LINK = "setupscape.app/s/Ab3dE9xYz1";

function layoutFor(format: (typeof SHARE_CARD_FORMAT_IDS)[number], parts: CardPart[], link = LINK) {
  return layoutShareCard(SHARE_CARD_FORMATS[format], { parts, link }, measure);
}

function right(text: CardText): number {
  return text.x + measure(text.text, text.font);
}

function nameTexts(layout: ShareCardLayout): CardText[] {
  return layout.texts.filter((text) => text.font.startsWith("600 "));
}

describe.each(SHARE_CARD_FORMAT_IDS)("layoutShareCard (%s)", (format) => {
  const { width, height } = SHARE_CARD_FORMATS[format];

  it("tem o tamanho do formato e a cena em pixels inteiros", () => {
    const layout = layoutFor(format, SHORT_PARTS);
    expect([layout.width, layout.height]).toEqual([width, height]);
    expect(Number.isInteger(layout.scene.width)).toBe(true);
    expect(Number.isInteger(layout.scene.height)).toBe(true);
  });

  it("empilha marca, cena, peças e link sem sobrepor", () => {
    const layout = layoutFor(format, SHORT_PARTS);
    const brand = layout.texts.find((text) => text.text === CARD_BRAND);
    const prefix = layout.texts.find((text) => text.text === CARD_LINK_PREFIX);
    const panel = layout.panel;
    expect(brand && panel && prefix).toBeTruthy();
    if (!brand || !panel || !prefix) return;
    expect(brand.y).toBeLessThan(layout.scene.y);
    expect(layout.scene.y + layout.scene.height).toBeLessThan(panel.y);
    expect(panel.y + panel.height).toBeLessThan(prefix.y);
    expect(prefix.y).toBeLessThan(height);
  });

  it("com título, ele fica entre a marca e a cena, e a cena encolhe para caber", () => {
    const plain = layoutFor(format, SHORT_PARTS);
    const titled = layoutShareCard(
      SHARE_CARD_FORMATS[format],
      { title: "Meu canto gamer", parts: SHORT_PARTS, link: LINK },
      measure,
    );
    const brand = titled.texts.find((text) => text.text === CARD_BRAND);
    const title = titled.texts.find((text) => text.text === "Meu canto gamer");
    expect(brand && title).toBeTruthy();
    if (!brand || !title) return;
    expect(title.font.startsWith("700 ")).toBe(true);
    expect(title.color).toBe(CARD_COLORS.text);
    expect(brand.y).toBeLessThan(title.y);
    expect(title.y).toBeLessThan(titled.scene.y);
    expect(titled.scene.height).toBeLessThan(plain.scene.height);
    expect(titled.texts).toHaveLength(plain.texts.length + 1);
  });

  it("sem título (null ou ausente) o card fica igual ao de antes", () => {
    const plain = layoutFor(format, SHORT_PARTS);
    const nullTitle = layoutShareCard(
      SHARE_CARD_FORMATS[format],
      { title: null, parts: SHORT_PARTS, link: LINK },
      measure,
    );
    expect(nullTitle).toEqual(plain);
  });

  it("título longo quebra em até duas linhas no story e numa no feed, com reticências", () => {
    const title = "Estação ".repeat(30).trim();
    const layout = layoutShareCard(
      SHARE_CARD_FORMATS[format],
      { title, parts: SHORT_PARTS, link: LINK },
      measure,
    );
    const lines = layout.texts.filter((text) => text.text.startsWith("Estação"));
    expect(lines).toHaveLength(format === "story" ? 2 : 1);
    expect(lines.at(-1)?.text.endsWith(ELLIPSIS)).toBe(true);
  });

  it("põe as peças dentro do painel, uma linha por peça, na ordem recebida", () => {
    const layout = layoutFor(format, SHORT_PARTS);
    const panel = layout.panel;
    if (!panel) throw new Error("sem painel");
    const inside = layout.texts.filter((text) => text.y > panel.y && text.y < panel.y + panel.height);
    expect(inside.map((text) => text.text)).toEqual(
      SHORT_PARTS.flatMap((part) => [part.label, part.name]),
    );
    for (const text of inside) expect(right(text)).toBeLessThanOrEqual(panel.x + panel.width);
  });

  it("nenhum texto estoura a largura, mesmo com nomes e link longos", () => {
    const layout = layoutFor(format, LONG_PARTS, `${"sub.".repeat(20)}setupscape.app/s/Ab3dE9xYz1`);
    for (const text of layout.texts) {
      expect(text.x).toBeGreaterThanOrEqual(0);
      expect(right(text)).toBeLessThanOrEqual(width - layout.scene.x);
    }
    const link = layout.texts.find((text) => text.x > layout.scene.x && text.text.includes("sub."));
    expect(link?.text.endsWith(ELLIPSIS)).toBe(true);
  });

  it("mostra no máximo 5 peças e deixa a maior parte da altura para a cena", () => {
    const layout = layoutFor(format, LONG_PARTS);
    const labels = layout.texts.filter((text) => text.font.startsWith("500 ") && text.text !== CARD_LINK_PREFIX);
    expect(labels).toHaveLength(5);
    expect(layout.scene.height).toBeGreaterThanOrEqual(height * 0.4);
  });

  it("sem peças, não tem painel e a cena cresce", () => {
    const empty = layoutFor(format, []);
    const withParts = layoutFor(format, SHORT_PARTS);
    expect(empty.panel).toBeNull();
    expect(empty.scene.height).toBeGreaterThan(withParts.scene.height);
    expect(empty.texts.map((text) => text.text)).toEqual([CARD_BRAND, CARD_LINK_PREFIX, LINK]);
  });
});

describe("nomes longos", () => {
  it.each(SHARE_CARD_FORMAT_IDS)(
    "no %s, quebram em duas linhas na fonte mínima, a última com reticências",
    (format) => {
      const names = nameTexts(layoutFor(format, [LONG_PARTS[0] as CardPart]));
      expect(names).toHaveLength(2);
      expect(names.map(fontSize)).toEqual([28, 28]);
      expect(names[0]?.text.endsWith(ELLIPSIS)).toBe(false);
      expect(names[1]?.text.endsWith(ELLIPSIS)).toBe(true);
    },
  );

  it("nomes curtos saem inteiros", () => {
    const names = nameTexts(layoutFor("feed", SHORT_PARTS)).map((text) => text.text);
    expect(names).toEqual(SHORT_PARTS.map((part) => part.name));
  });

  it("nome um pouco longo diminui a fonte da lista toda e sai inteiro no feed", () => {
    // 0,55 × 34 px por caractere: os 41 caracteres passam da linha do feed no 34 e cabem no 29.
    const long = "Gigabyte AORUS XTREME WATERFORCE RTX 4090";
    const parts: CardPart[] = [SHORT_PARTS[0] as CardPart, { label: "Cadeira", name: long }];
    const names = nameTexts(layoutFor("feed", parts));
    expect(names.map((text) => text.text)).toEqual([SHORT_PARTS[0]?.name, long]);
    const sizes = new Set(names.map(fontSize));
    expect(sizes.size).toBe(1);
    const [size = 0] = [...sizes];
    expect(size).toBeLessThan(34);
    expect(size).toBeGreaterThanOrEqual(28);
  });

  it("no story, nome um pouco longo diminui a fonte de 40 e fica numa linha", () => {
    // 0,55 × 40 px por caractere: os 30 caracteres passam da linha do story no 40 e cabem no 36.
    const long = "Gigabyte AORUS XTREME RTX 4090";
    const parts: CardPart[] = [SHORT_PARTS[0] as CardPart, { label: "Cadeira", name: long }];
    const names = nameTexts(layoutFor("story", parts));
    expect(names.map((text) => text.text)).toEqual([SHORT_PARTS[0]?.name, long]);
    const sizes = new Set(names.map(fontSize));
    expect(sizes.size).toBe(1);
    const [size = 0] = [...sizes];
    expect(size).toBeLessThan(40);
    expect(size).toBeGreaterThanOrEqual(34);
  });

  it("nome que não cabe numa linha nem na fonte mínima quebra em duas, inteiro", () => {
    const long = "Keychron Lemokey P1 Mini QMK/VIA Knob Pro Wired/Bluetooth/Wireless";
    const parts: CardPart[] = [SHORT_PARTS[0] as CardPart, { label: "Teclado", name: long }];
    const names = nameTexts(layoutFor("feed", parts));
    expect(names.map((text) => text.text)).toEqual([
      SHORT_PARTS[0]?.name,
      "Keychron Lemokey P1 Mini QMK/VIA Knob Pro",
      "Wired/Bluetooth/Wireless",
    ]);
    expect(names.map(fontSize)).toEqual([28, 28, 28]);
  });

  it("com nomes curtos a fonte fica no tamanho cheio", () => {
    expect(nameTexts(layoutFor("feed", SHORT_PARTS)).map(fontSize)).toEqual([34, 34, 34]);
    expect(nameTexts(layoutFor("story", SHORT_PARTS)).map(fontSize)).toEqual([40, 40, 40]);
  });
});

/** Medidas mais largas que a do topo, para não depender de uma fonte estreita. */
const wideMeasure: MeasureText = (text, font) => {
  const size = Number(/(\d+)px/.exec(font)?.[1] ?? 16);
  return Array.from(text).length * size * 0.75;
};

function fontSize(text: CardText): number {
  return Number(/(\d+)px/.exec(text.font)?.[1]);
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function textBox(text: CardText, measureText: MeasureText): Box {
  const half = fontSize(text) / 2;
  return {
    left: text.x,
    right: text.x + measureText(text.text, text.font),
    top: text.y - half,
    bottom: text.y + half,
  };
}

function rectBox(rect: { x: number; y: number; width: number; height: number }): Box {
  return { left: rect.x, top: rect.y, right: rect.x + rect.width, bottom: rect.y + rect.height };
}

function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function contains(outer: Box, inner: Box): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

const HUGE_LABEL = "Categoria com um rótulo absurdamente comprido que não cabe";
const HUGE_NAME = `${"Supercalifragilisticexpialidocious".repeat(4)} ${LONG_NAME}`;

function partsOf(count: number, name: string, label = "Placa de vídeo"): CardPart[] {
  return Array.from({ length: count }, (_, index) => ({ label, name: `${name} ${index}` }));
}

const CASES: { title: string; parts: CardPart[]; cardTitle?: string }[] = [
  { title: "0 peças", parts: [] },
  { title: "1 peça curta", parts: [{ label: "Monitor", name: "LG 27GP850-B" }] },
  { title: "5 peças curtas", parts: partsOf(5, "RTX 4070") },
  { title: "5 peças com nomes enormes", parts: partsOf(5, HUGE_NAME) },
  { title: "5 peças com rótulos e nomes enormes", parts: partsOf(5, HUGE_NAME, HUGE_LABEL) },
  { title: "8 peças com nomes enormes", parts: partsOf(8, HUGE_NAME, HUGE_LABEL) },
  { title: "nome só de espaços", parts: [{ label: "Mouse", name: "   " }] },
  { title: "título curto sem peças", parts: [], cardTitle: "Meu canto" },
  {
    title: "título enorme com 8 peças enormes",
    parts: partsOf(8, HUGE_NAME, HUGE_LABEL),
    cardTitle: `${"Estação de trabalho e jogo ".repeat(2)}🎮`.slice(0, 60),
  },
  { title: "título de uma palavra enorme", parts: partsOf(5, HUGE_NAME), cardTitle: "W".repeat(60) },
];

describe.each(SHARE_CARD_FORMAT_IDS)("layoutShareCard (%s): geometria", (format) => {
  const { width, height } = SHARE_CARD_FORMATS[format];
  const canvas: Box = { left: 0, top: 0, right: width, bottom: height };

  describe.each([
    ["medida estreita", measure],
    ["medida larga", wideMeasure],
  ] as const)("%s", (_, measureText) => {
    it.each(CASES)("$title: nada sai do canvas nem se sobrepõe", ({ parts, cardTitle }) => {
      const layout = layoutShareCard(
        SHARE_CARD_FORMATS[format],
        { title: cardTitle, parts, link: `${"sub.".repeat(30)}setupscape.app/s/Ab3dE9xYz1` },
        measureText,
      );
      const scene = rectBox(layout.scene);
      expect(contains(canvas, scene)).toBe(true);
      expect(layout.scene.width).toBeGreaterThan(0);
      expect(layout.scene.height).toBeGreaterThan(0);
      expect(Number.isInteger(layout.scene.x) && Number.isInteger(layout.scene.y)).toBe(true);

      const panel = layout.panel ? rectBox(layout.panel) : null;
      expect(panel === null).toBe(parts.length === 0);
      if (panel) {
        expect(contains(canvas, panel)).toBe(true);
        expect(overlaps(scene, panel)).toBe(false);
        expect(panel.top).toBeGreaterThan(scene.bottom);
      }

      const boxes = layout.texts.map((text) => textBox(text, measureText));
      boxes.forEach((box, index) => {
        const text = layout.texts[index];
        expect(contains(canvas, box), `"${text?.text}" fora do canvas`).toBe(true);
        expect(overlaps(box, scene), `"${text?.text}" em cima da cena`).toBe(false);
        if (panel && box.top >= panel.top && box.bottom <= panel.bottom) {
          expect(contains(panel, box), `"${text?.text}" fora do painel`).toBe(true);
        } else if (panel) {
          expect(overlaps(box, panel), `"${text?.text}" em cima do painel`).toBe(false);
        }
        for (let other = index + 1; other < boxes.length; other += 1) {
          const otherBox = boxes[other];
          if (!otherBox) continue;
          expect(
            overlaps(box, otherBox),
            `"${text?.text}" sobre "${layout.texts[other]?.text}"`,
          ).toBe(false);
        }
      });

      const labelsInPanel = layout.texts.filter(
        (text) =>
          text.color === CARD_COLORS.muted &&
          panel !== null &&
          contains(panel, textBox(text, measureText)),
      );
      expect(labelsInPanel).toHaveLength(Math.min(parts.length, 5));
    });
  });

  it("com uma peça só, a cena fica maior que com cinco", () => {
    const one = layoutFor(format, [{ label: "Monitor", name: "LG 27GP850-B" }]);
    const five = layoutFor(format, partsOf(5, HUGE_NAME));
    expect(one.scene.height).toBeGreaterThan(five.scene.height);
    expect(one.scene.y).toBe(five.scene.y);
  });

  it("rótulo enorme termina em reticências e não invade a coluna dos nomes", () => {
    const layout = layoutFor(format, [{ label: HUGE_LABEL, name: "RTX 4070" }]);
    const label = layout.texts.find((text) => text.text.startsWith("Categoria"));
    const name = layout.texts.find((text) => text.text === "RTX 4070");
    expect(label?.text.endsWith(ELLIPSIS)).toBe(true);
    if (!label || !name) throw new Error("sem rótulo ou nome");
    expect(right(label)).toBeLessThan(name.x);
  });

  it("a cena sempre fica com pelo menos 40% da altura", () => {
    for (const { parts } of CASES) {
      expect(layoutFor(format, parts).scene.height).toBeGreaterThanOrEqual(height * 0.4);
    }
  });
});
