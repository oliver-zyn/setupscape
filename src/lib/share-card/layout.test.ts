import { describe, expect, it } from "vitest";
import { SETUP_IMAGE_SIZE } from "@/lib/setups/setup-image";
import { MAX_CARD_PARTS, type CardPart } from "./card-parts";
import { CARD_COLORS, CARD_WORDMARK, CARD_ZONE_COLORS } from "./card-style";
import { OG_CARD_FORMAT, SHARE_CARD_FORMAT_IDS, SHARE_CARD_FORMATS, type CardFormat } from "./formats";
import {
  CARD_LINK_PREFIX,
  cardLabel,
  layoutShareCard,
  type CardText,
  type ShareCardContent,
  type ShareCardLayout,
} from "./layout";
import { ELLIPSIS, type MeasureText } from "./text";

/** Largura proporcional ao tamanho da fonte: 0,55 do tamanho por caractere. */
const measure: MeasureText = (text, font) => {
  const size = Number(/ (\d+)px/.exec(font)?.[1] ?? 16);
  return Array.from(text).length * size * 0.55;
};

const SHORT_PARTS: CardPart[] = [
  { label: "Placa de vídeo", group: "pc", name: "GeForce RTX 4070" },
  { label: "Processador", group: "pc", name: "Ryzen 7 7800X3D" },
  { label: "Monitor", group: "monitor", name: "2× LG 27GP850-B" },
  { label: "Teclado", group: "perifericos", name: "Keychron Q1" },
  { label: "Cadeira", group: "cadeira", name: "Secretlab Titan" },
];

const LONG_NAME = "ASUS ROG Strix GeForce RTX 4090 OC Edition White";
const ABSURD_NAME = `${"Palavra ".repeat(40)}fim`;
const LINK = "setupscape.app/s/Ab3dE9xYz1";
const FORMATS: CardFormat[] = [SHARE_CARD_FORMATS.story, SHARE_CARD_FORMATS.feed, OG_CARD_FORMAT];

function layoutFor(format: CardFormat, content: Partial<ShareCardContent> = {}): ShareCardLayout {
  return layoutShareCard(format, { parts: SHORT_PARTS, link: LINK, ...content }, measure);
}

function width(text: CardText): number {
  return measure(text.text, text.font) + text.tracking * Array.from(text.text).length;
}

function top(text: CardText): number {
  return text.y - text.lineHeight / 2;
}

function bottom(text: CardText): number {
  return text.y + text.lineHeight / 2;
}

const byRole = (layout: ShareCardLayout, role: CardText["role"]) =>
  layout.texts.filter((text) => text.role === role);

describe.each(FORMATS)("layoutShareCard ($id)", (format) => {
  it("tem o tamanho do formato e a cena em pixels inteiros", () => {
    const layout = layoutFor(format);
    expect([layout.width, layout.height]).toEqual([format.width, format.height]);
    for (const value of [layout.scene.x, layout.scene.y, layout.scene.width, layout.scene.height]) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it("todo texto fica dentro da imagem e fora da cena", () => {
    for (const content of [{}, { title: "Meu canto gamer com luz roxa e muita coisa" }]) {
      const layout = layoutFor(format, content);
      const { scene } = layout;
      for (const text of layout.texts) {
        expect(text.x, text.text).toBeGreaterThanOrEqual(0);
        expect(text.x + width(text), text.text).toBeLessThanOrEqual(format.width);
        expect(top(text), text.text).toBeGreaterThanOrEqual(0);
        expect(bottom(text), text.text).toBeLessThanOrEqual(format.height);
        const inScene =
          text.x < scene.x + scene.width && text.x + width(text) > scene.x &&
          top(text) < scene.y + scene.height && bottom(text) > scene.y;
        expect(inScene, text.text).toBe(false);
      }
    }
  });

  it("linhas da mesma coluna não se sobrepõem", () => {
    const layout = layoutFor(format, { title: "Meu canto", parts: SHORT_PARTS.map((part) => ({ ...part, name: LONG_NAME })) });
    const texts = layout.texts.filter((text) => text.role !== "wordmark");
    for (const a of texts) {
      for (const b of texts) {
        if (a === b || Math.abs(a.x - b.x) > 40) continue;
        const overlap = top(a) < bottom(b) - 0.5 && top(b) < bottom(a) - 0.5;
        expect(overlap, `"${a.text}" e "${b.text}"`).toBe(false);
      }
    }
  });

  it("a marca vem primeiro, com o filete de LED logo abaixo, em 40% da largura", () => {
    const layout = layoutFor(format);
    const [mark] = byRole(layout, "wordmark");
    expect(mark?.text).toBe(CARD_WORDMARK.text);
    expect(mark?.skew).toBe(CARD_WORDMARK.skewDeg);
    if (!mark) return;
    expect(layout.led.y).toBeCloseTo(bottom(mark));
    expect(layout.led.width).toBeCloseTo(measure(mark.text, mark.font) * CARD_WORDMARK.ledWidth);
    expect(layout.led.color).toBe(CARD_COLORS.led);
    for (const text of layout.texts) {
      if (text !== mark && text.x >= mark.x - 1 && text.x < mark.x + 100) {
        expect(top(text)).toBeGreaterThanOrEqual(layout.led.y + layout.led.height);
      }
    }
  });

  it("cada peça tem o rótulo em caixa alta com o ponto da zona e o nome embaixo", () => {
    const layout = layoutFor(format);
    const labels = byRole(layout, "label");
    const names = byRole(layout, "name");
    const shown = format.id === "og" ? SHORT_PARTS.slice(0, 5) : SHORT_PARTS;
    expect(labels.map((label) => label.text)).toEqual(shown.map((part) => cardLabel(part.label)));
    expect(names.map((name) => name.text)).toEqual(shown.map((part) => part.name));
    expect(layout.dots.map((dot) => dot.color)).toEqual(shown.map((part) => CARD_ZONE_COLORS[part.group]));
    labels.forEach((label, index) => {
      const name = names[index];
      const dot = layout.dots[index];
      expect(label.tracking).toBeGreaterThan(0);
      expect(label.color).toBe(CARD_COLORS.muted);
      expect(name && top(name)).toBeGreaterThanOrEqual(bottom(label));
      expect(dot && dot.x + dot.radius).toBeLessThan(label.x);
      expect(dot?.y).toBeCloseTo(label.y);
    });
  });

  it("o link fica no rodapé, depois de \"Veja em 3D em\"; sem link, sem rodapé", () => {
    const layout = layoutFor(format);
    const prefix = layout.texts.find((text) => text.text === CARD_LINK_PREFIX);
    const link = layout.texts.find((text) => text.text === LINK);
    expect(prefix && link).toBeTruthy();
    if (!prefix || !link) return;
    expect(link.y).toBe(prefix.y);
    expect(link.x).toBeCloseTo(prefix.x + measure(CARD_LINK_PREFIX, prefix.font));
    for (const name of byRole(layout, "name")) expect(bottom(name)).toBeLessThan(top(prefix));
    const without = layoutFor(format, { link: null });
    expect(without.texts.some((text) => text.text === CARD_LINK_PREFIX)).toBe(false);
  });

  it("nome longo diminui a lista toda, depois quebra em duas linhas, sem reticências", () => {
    const plain = byRole(layoutFor(format), "name");
    const long = byRole(layoutFor(format, { parts: [{ ...SHORT_PARTS[0]!, name: LONG_NAME }, ...SHORT_PARTS.slice(1)] }), "name");
    expect(long[0]?.size ?? 0).toBeLessThanOrEqual(plain[0]?.size ?? 0);
    expect(long.every((text) => !text.text.endsWith(ELLIPSIS))).toBe(true);
    expect(long.map((text) => text.text).join(" ")).toContain(LONG_NAME);
  });

  it("só o nome que nem em duas linhas cabe termina em \"…\"", () => {
    const layout = layoutFor(format, { parts: [{ ...SHORT_PARTS[0]!, name: ABSURD_NAME }] });
    const names = byRole(layout, "name");
    expect(names).toHaveLength(2);
    expect(names[1]?.text.endsWith(ELLIPSIS)).toBe(true);
  });

  it(`mostra no máximo ${MAX_CARD_PARTS} peças`, () => {
    const many = [...SHORT_PARTS, ...SHORT_PARTS];
    expect(byRole(layoutFor(format, { parts: many }), "label").length).toBeLessThanOrEqual(MAX_CARD_PARTS);
  });
});

describe.each(SHARE_CARD_FORMAT_IDS)("story e feed (%s)", (id) => {
  const format = SHARE_CARD_FORMATS[id];

  it("a cena vai de lado a lado, entre a marca e o texto, e se funde no fundo em cima e embaixo", () => {
    const layout = layoutFor(format);
    expect(layout.scene).toMatchObject({ x: 0, width: format.width });
    expect(layout.scene.y).toBeGreaterThan(layout.led.y + layout.led.height);
    expect(layout.scene.fade.top).toBeGreaterThan(0);
    expect(layout.scene.fade.bottom).toBeGreaterThan(0);
    expect(layout.scene.height).toBeGreaterThan(format.height * 0.45);
  });

  it("com título, ele vem entre a cena e as peças, e a cena encolhe para caber", () => {
    const plain = layoutFor(format);
    const titled = layoutFor(format, { title: "Meu canto gamer" });
    const [title] = byRole(titled, "title");
    expect(title?.text).toBe("Meu canto gamer");
    expect(top(title!)).toBeGreaterThan(titled.scene.y + titled.scene.height);
    for (const label of byRole(titled, "label")) expect(top(label)).toBeGreaterThan(bottom(title!));
    expect(titled.scene.height).toBeLessThan(plain.scene.height);
    expect(titled.scene.y).toBe(plain.scene.y);
  });

  it("título vazio ou só espaços não ocupa linha", () => {
    for (const title of [null, "", "   "]) {
      expect(byRole(layoutFor(format, { title }), "title")).toEqual([]);
    }
  });

  it("sem peças, a cena desce até o rodapé", () => {
    const empty = layoutFor(format, { parts: [] });
    expect(empty.dots).toEqual([]);
    expect(empty.scene.height).toBeGreaterThan(layoutFor(format).scene.height);
  });
});

describe("feed: duas colunas", () => {
  it("as três primeiras peças na esquerda e as outras na direita, cada uma com a metade da largura", () => {
    const layout = layoutFor(SHARE_CARD_FORMATS.feed);
    const labels = byRole(layout, "label");
    const [first, second, third, fourth, fifth] = labels;
    expect(first?.x).toBe(second?.x);
    expect(second?.x).toBe(third?.x);
    expect(fourth?.x).toBeGreaterThan((first?.x ?? 0) + 300);
    expect(fourth?.y).toBe(first?.y);
    expect(fifth?.x).toBe(fourth?.x);
  });
});

describe("imagem do link (og)", () => {
  it("a cena ocupa a esquerda inteira no tamanho da imagem guardada, fundindo à direita", () => {
    const layout = layoutFor(OG_CARD_FORMAT);
    expect(layout.scene).toMatchObject({ x: 0, y: 0, ...SETUP_IMAGE_SIZE });
    expect(layout.scene.fade).toMatchObject({ top: 0, bottom: 0, left: 0 });
    expect(layout.scene.fade.right).toBeGreaterThan(0);
    for (const text of layout.texts) expect(text.x).toBeGreaterThan(SETUP_IMAGE_SIZE.width);
  });

  it("título e quatro nomes em duas linhas ainda cabem acima do rodapé", () => {
    const parts = SHORT_PARTS.slice(0, 4).map((part) => ({ ...part, name: LONG_NAME }));
    const layout = layoutFor(OG_CARD_FORMAT, { title: "Meu canto de jogo com luz roxa no quarto", parts });
    const prefix = layout.texts.find((text) => text.text === CARD_LINK_PREFIX);
    const names = byRole(layout, "name");
    expect(byRole(layout, "label")).toHaveLength(4);
    expect(names.length).toBeGreaterThan(4);
    for (const name of names) expect(bottom(name)).toBeLessThan(top(prefix!));
  });

  it("sem espaço, o título fica numa linha e depois saem peças do fim, nunca sobrepondo o rodapé", () => {
    const parts = SHORT_PARTS.map((part) => ({ ...part, name: ABSURD_NAME }));
    const title = "Palavra ".repeat(30);
    const layout = layoutFor(OG_CARD_FORMAT, { title, parts });
    const prefix = layout.texts.find((text) => text.text === CARD_LINK_PREFIX);
    expect(byRole(layout, "title")).toHaveLength(1);
    for (const text of layout.texts) {
      if (text !== prefix && text.role !== "body") expect(bottom(text)).toBeLessThan(top(prefix!));
    }
  });

  it("sem a imagem da cena, o título grande vai no lugar dela e não se repete na coluna", () => {
    const layout = layoutFor(OG_CARD_FORMAT, { title: "Meu canto", heading: "Meu canto" });
    const titles = byRole(layout, "title");
    expect(titles.map((text) => text.text)).toEqual(["Meu canto"]);
    const [heading] = titles;
    expect(heading && heading.x + width(heading)).toBeLessThanOrEqual(SETUP_IMAGE_SIZE.width);
    expect(heading?.size).toBeGreaterThan(40);
  });

  it("sem peças, a descrição ocupa o lugar da lista", () => {
    const layout = layoutFor(OG_CARD_FORMAT, { parts: [], description: "Monte o setup dos sonhos em um quarto 3D." });
    const body = byRole(layout, "body").filter((text) => text.color === CARD_COLORS.muted && text.text !== CARD_LINK_PREFIX);
    expect(body.map((text) => text.text).join(" ")).toBe("Monte o setup dos sonhos em um quarto 3D.");
    expect(layout.dots).toEqual([]);
  });

  it("o rodapé aceita outro começo (imagem genérica)", () => {
    const layout = layoutFor(OG_CARD_FORMAT, { link: "setupscape.app", linkPrefix: "Monte o seu em " });
    expect(layout.texts.some((text) => text.text === "Monte o seu em ")).toBe(true);
  });
});
