import { describe, expect, it } from "vitest";
import { SETUP_IMAGE_SIZE } from "@/lib/setups/setup-image";
import { CARD_COLORS, CARD_WORDMARK } from "./card-style";
import { OG_CARD_FORMAT, SHARE_CARD_FORMAT_IDS, SHARE_CARD_FORMATS, type CardFormat } from "./formats";
import {
  CARD_LINK_PREFIX,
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

const TITLE = "Meu canto gamer com luz roxa";
const LONG_TITLE = "Meu canto de jogo com luz roxa no quarto";
const ABSURD_TITLE = `${"Palavra ".repeat(40)}fim`;
const LINK = "setupscape.app/s/Ab3dE9xYz1";
const FORMATS: CardFormat[] = [SHARE_CARD_FORMATS.story, SHARE_CARD_FORMATS.feed, OG_CARD_FORMAT];
const TITLES = [null, TITLE, LONG_TITLE] as const;

function layoutFor(format: CardFormat, content: Partial<ShareCardContent> = {}): ShareCardLayout {
  return layoutShareCard(format, { link: LINK, ...content }, measure);
}

function width(text: CardText): number {
  return measure(text.text, text.font);
}

function top(text: CardText): number {
  return text.y - text.lineHeight / 2;
}

function bottom(text: CardText): number {
  return text.y + text.lineHeight / 2;
}

const byRole = (layout: ShareCardLayout, role: CardText["role"]) =>
  layout.texts.filter((text) => text.role === role);

/** As linhas do rodapé: o convite (cinza) e o link (claro). */
function footerOf(layout: ShareCardLayout): { prefix: CardText; link: CardText } {
  const body = byRole(layout, "body");
  const prefix = body.find((text) => text.color === CARD_COLORS.muted && CARD_LINK_PREFIX.startsWith(text.text));
  const link = body.find((text) => text.color === CARD_COLORS.text);
  if (!prefix || !link) throw new Error("sem rodapé");
  return { prefix, link };
}

describe.each(FORMATS)("layoutShareCard ($id)", (format) => {
  it("tem o tamanho do formato e a cena em pixels inteiros", () => {
    for (const title of TITLES) {
      const layout = layoutFor(format, { title });
      expect([layout.width, layout.height]).toEqual([format.width, format.height]);
      for (const value of [layout.scene.x, layout.scene.y, layout.scene.width, layout.scene.height]) {
        expect(Number.isInteger(value)).toBe(true);
      }
    }
  });

  it("só a marca, o título (se houver) e o rodapé: nada da lista de peças", () => {
    for (const title of TITLES) {
      const layout = layoutFor(format, { title });
      const roles = new Set(layout.texts.map((text) => text.role));
      expect([...roles].sort()).toEqual(title ? ["body", "title", "wordmark"] : ["body", "wordmark"]);
      expect(byRole(layout, "body").every((text) => [CARD_LINK_PREFIX, CARD_LINK_PREFIX.trimEnd(), LINK].includes(text.text))).toBe(
        true,
      );
      expect(byRole(layout, "title").map((text) => text.text).join(" ")).toBe(title ?? "");
    }
  });

  it("todo texto fica dentro da imagem e fora da cena", () => {
    for (const title of [...TITLES, ABSURD_TITLE]) {
      const layout = layoutFor(format, { title });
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
    for (const title of [...TITLES, ABSURD_TITLE]) {
      const texts = layoutFor(format, { title }).texts;
      for (const a of texts) {
        for (const b of texts) {
          if (a === b || a.y === b.y) continue;
          const overlap = top(a) < bottom(b) - 0.5 && top(b) < bottom(a) - 0.5;
          expect(overlap, `"${a.text}" e "${b.text}"`).toBe(false);
        }
      }
    }
  });

  it("a marca vem primeiro, com o filete de LED logo abaixo, em 40% da largura", () => {
    for (const title of TITLES) {
      const layout = layoutFor(format, { title });
      const [mark] = byRole(layout, "wordmark");
      expect(mark?.text).toBe(CARD_WORDMARK.text);
      expect(mark?.skew).toBe(CARD_WORDMARK.skewDeg);
      if (!mark) return;
      expect(layout.led.y).toBeCloseTo(bottom(mark));
      expect(layout.led.width).toBeCloseTo(measure(mark.text, mark.font) * CARD_WORDMARK.ledWidth);
      expect(layout.led.color).toBe(CARD_COLORS.led);
      for (const text of layout.texts) {
        if (text !== mark) expect(top(text)).toBeGreaterThanOrEqual(layout.led.y + layout.led.height);
      }
    }
  });

  it("o convite fala das peças, e o link vem logo depois dele, rente ao pé", () => {
    expect(CARD_LINK_PREFIX).toBe("Veja em 3D e as peças em ");
    const layout = layoutFor(format);
    const { prefix, link } = footerOf(layout);
    expect(link.text).toBe(LINK);
    expect(link.color).toBe(CARD_COLORS.text);
    expect(prefix.color).toBe(CARD_COLORS.muted);
    if (link.y === prefix.y) {
      expect(prefix.text).toBe(CARD_LINK_PREFIX);
      expect(link.x).toBeCloseTo(prefix.x + measure(CARD_LINK_PREFIX, prefix.font));
    } else {
      // Os dois não cabem numa linha: o link desce, alinhado ao convite.
      expect(prefix.text).toBe(CARD_LINK_PREFIX.trimEnd());
      expect(link.x).toBe(prefix.x);
      expect(top(link)).toBeCloseTo(bottom(prefix));
    }
    expect(Math.max(...layout.texts.map(bottom))).toBe(bottom(link));
  });

  it("o rodapé vai para duas linhas só quando convite e link não cabem numa", () => {
    const short = footerOf(layoutFor(format, { link: "x.y/s/a" }));
    expect(short.link.y).toBe(short.prefix.y);
    const long = layoutFor(format, { link: `setupscape.app/s/${"Ab3dE9xYz1".repeat(4)}` });
    const { prefix, link } = footerOf(long);
    expect(link.y).toBeGreaterThan(prefix.y);
    expect(link.x + width(link)).toBeLessThanOrEqual(format.width);
  });

  it("convite longo demais para a linha termina em \"…\", sem passar da margem", () => {
    const linkPrefix = `${"Veja tudo ".repeat(30)}em `;
    const layout = layoutFor(format, { linkPrefix });
    const prefix = byRole(layout, "body").find((text) => text.color === CARD_COLORS.muted)!;
    expect(prefix.text.endsWith(ELLIPSIS)).toBe(true);
    expect(prefix.x + width(prefix)).toBeLessThanOrEqual(format.width);
    expect(byRole(layout, "body").find((text) => text.color === CARD_COLORS.text)?.text).toBe(LINK);
  });

  it("sem link, sem rodapé", () => {
    const layout = layoutFor(format, { link: null, title: TITLE });
    expect(byRole(layout, "body")).toEqual([]);
    expect(byRole(layout, "title").length).toBeGreaterThan(0);
  });

  it("o título fica logo acima do rodapé; vazio ou só espaços não ocupa linha", () => {
    const layout = layoutFor(format, { title: TITLE });
    const titles = byRole(layout, "title");
    const { prefix } = footerOf(layout);
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) {
      expect(bottom(title)).toBeLessThan(top(prefix));
      expect(title.color).toBe(CARD_COLORS.text);
    }
    for (const title of [null, "", "   "]) {
      expect(byRole(layoutFor(format, { title }), "title")).toEqual([]);
    }
  });

  it("título longo quebra; só o que nem assim cabe termina em \"…\"", () => {
    const long = byRole(layoutFor(format, { title: LONG_TITLE }), "title");
    expect(long.length).toBeGreaterThan(1);
    expect(long.map((text) => text.text).join(" ")).toBe(LONG_TITLE);
    const absurd = byRole(layoutFor(format, { title: ABSURD_TITLE }), "title");
    expect(absurd.at(-1)?.text.endsWith(ELLIPSIS)).toBe(true);
  });
});

describe.each(SHARE_CARD_FORMAT_IDS)("story e feed (%s)", (id) => {
  const format = SHARE_CARD_FORMATS[id];

  it("a cena vai de lado a lado, da marca ao título (ou ao rodapé), e se funde no fundo em cima e embaixo", () => {
    for (const title of TITLES) {
      const layout = layoutFor(format, { title });
      expect(layout.scene).toMatchObject({ x: 0, width: format.width });
      expect(layout.scene.y).toBeGreaterThan(layout.led.y + layout.led.height);
      expect(layout.scene.fade.top).toBeGreaterThan(0);
      expect(layout.scene.fade.bottom).toBeGreaterThan(0);
      const below = layout.texts.filter((text) => text.role !== "wordmark");
      expect(Math.min(...below.map(top))).toBeGreaterThan(layout.scene.y + layout.scene.height);
    }
  });

  it("sem a lista, a cena fica com quase toda a altura: mais de 3/4 sem título, mais de 2/3 com um de duas linhas", () => {
    expect(layoutFor(format).scene.height).toBeGreaterThan(format.height * 0.75);
    const titled = layoutFor(format, { title: LONG_TITLE });
    expect(byRole(titled, "title")).toHaveLength(2);
    expect(titled.scene.height).toBeGreaterThan(format.height * (2 / 3));
  });

  it("com título, a cena encolhe por baixo para caber; o alto dela não muda", () => {
    const plain = layoutFor(format);
    const titled = layoutFor(format, { title: TITLE });
    const [title] = byRole(titled, "title");
    expect(top(title!)).toBeGreaterThan(titled.scene.y + titled.scene.height);
    expect(titled.scene.height).toBeLessThan(plain.scene.height);
    expect(titled.scene.y).toBe(plain.scene.y);
  });

  it("o título quebra em até duas linhas", () => {
    expect(byRole(layoutFor(format, { title: ABSURD_TITLE }), "title")).toHaveLength(2);
  });
});

describe("imagem do link (og)", () => {
  it("a cena ocupa a esquerda inteira no tamanho da imagem guardada, fundindo à direita", () => {
    for (const title of TITLES) {
      const layout = layoutFor(OG_CARD_FORMAT, { title });
      expect(layout.scene).toMatchObject({ x: 0, y: 0, ...SETUP_IMAGE_SIZE });
      expect(layout.scene.fade).toMatchObject({ top: 0, bottom: 0, left: 0 });
      expect(layout.scene.fade.right).toBeGreaterThan(0);
      for (const text of layout.texts) expect(text.x).toBeGreaterThan(SETUP_IMAGE_SIZE.width);
    }
  });

  it("o título vai grande (o lugar que era da lista), em até quatro linhas, entre a marca e o rodapé", () => {
    const layout = layoutFor(OG_CARD_FORMAT, { title: LONG_TITLE });
    const titles = byRole(layout, "title");
    expect(titles[0]?.size).toBeGreaterThanOrEqual(40);
    expect(titles[0]!.size).toBeGreaterThan(2 * footerOf(layout).link.size);
    expect(titles.length).toBeGreaterThan(1);
    const absurd = byRole(layoutFor(OG_CARD_FORMAT, { title: ABSURD_TITLE }), "title");
    expect(absurd).toHaveLength(4);
    expect(absurd.at(-1)?.text.endsWith(ELLIPSIS)).toBe(true);
  });

  it("sem a imagem da cena, o título grande vai no lugar dela e não se repete na coluna", () => {
    const layout = layoutFor(OG_CARD_FORMAT, { title: "Meu canto", heading: "Meu canto" });
    const titles = byRole(layout, "title");
    expect(titles.map((text) => text.text)).toEqual(["Meu canto"]);
    const [heading] = titles;
    expect(heading && heading.x + width(heading)).toBeLessThanOrEqual(SETUP_IMAGE_SIZE.width);
    expect(heading?.size).toBeGreaterThan(40);
  });

  it("a imagem genérica: a frase embaixo da marca e outro começo no rodapé", () => {
    const layout = layoutFor(OG_CARD_FORMAT, {
      link: "setupscape.app",
      linkPrefix: "Monte o seu em ",
      description: "Monte o setup dos sonhos em um quarto 3D.",
    });
    const description = byRole(layout, "body").filter((text) => text.color === CARD_COLORS.muted && text.text !== "Monte o seu em ");
    expect(description.map((text) => text.text).join(" ")).toBe("Monte o setup dos sonhos em um quarto 3D.");
    expect(top(description[0]!)).toBeGreaterThan(layout.led.y);
    expect(layout.texts.some((text) => text.text === "Monte o seu em ")).toBe(true);
  });
});
