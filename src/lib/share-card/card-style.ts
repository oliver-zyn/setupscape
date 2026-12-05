import type { SlotGroupId } from "@/lib/scene/slots";

/**
 * O visual do card (story, feed e imagem do link): o tema escuro do site,
 * mesmo com o site no tema claro. Cada valor espelha um token do bloco
 * escuro do `globals.css` (o nome está em `CARD_COLOR_TOKENS`); o teste
 * `card-style.test.ts` confere que batem e que o texto passa 4,5:1.
 */
export const CARD_COLORS = {
  /** Fundo do card. */
  background: "#14151f",
  /** Lugar da cena na imagem do link sem a imagem guardada. */
  raised: "#1e1f2d",
  text: "#f2f1f8",
  /** Rótulos, "Veja em 3D em" e a descrição. */
  muted: "#bdbcd0",
  /** Cantos escurecidos (vinheta) do card e da cena. */
  vignette: "rgb(8 8 14 / 0.6)",
  /** Filete de LED sob a marca: o acento sem zona escolhida. */
  led: "#f1f0f7",
} as const;

export type CardColor = keyof typeof CARD_COLORS;

/** O token do `globals.css` (tema escuro) de cada cor do card. */
export const CARD_COLOR_TOKENS: Readonly<Record<CardColor, string>> = {
  background: "--color-bg",
  raised: "--color-raised",
  text: "--color-text",
  muted: "--color-text-muted",
  vignette: "--color-vignette",
  led: "--color-zone-neutro",
};

/**
 * Luz por zona: o ponto ao lado do rótulo de cada peça tem a cor do grupo
 * dela, como no painel de peças do site (`--color-zone-<grupo>`, escuro).
 */
export const CARD_ZONE_COLORS: Readonly<Record<SlotGroupId, string>> = {
  pc: "#8c9dff",
  monitor: "#4fd3e6",
  perifericos: "#ff85dc",
  cadeira: "#ffb648",
  extras: "#6fdc9c",
};

/** Brilho do filete de LED: o `--accent-glow` (55% do acento). */
export const CARD_LED_GLOW_ALPHA = 0.55;

/** Espaçamento do rótulo em caixa alta (`--label-tracking`), em ems. */
export const CARD_LABEL_TRACKING_EM = 0.14;

/** A marca como no site (`Wordmark`): minúsculas, inclinada em `--wordmark-skew`. */
export const CARD_WORDMARK = {
  text: "setupscape",
  skewDeg: -9,
  /** O filete ocupa 40% da largura do nome, à esquerda. */
  ledWidth: 0.4,
} as const;

/**
 * A vinheta do palco (`--stage-vignette`): radial a partir de 50% × 45%,
 * transparente até 40% do raio (até o canto mais longe) e `vignette` nos cantos.
 */
export const CARD_VIGNETTE = { centerX: 0.5, centerY: 0.45, clearUntil: 0.4 } as const;

/** Papéis do texto no card; cada um tem uma instância da Archivo. */
export type CardTypeRole = "wordmark" | "title" | "label" | "name" | "body";

/** Larguras que o `font` do canvas aceita (só palavras-chave). */
type CardStretch = "expanded" | "semi-expanded" | "normal" | "semi-condensed";

export interface CardTypeface {
  /** Largura da Archivo: expandida 125%, semi 112,5%, normal 100%, semicondensada 87,5%. */
  stretch: CardStretch;
  weight: number;
  /**
   * A mesma largura e peso como fonte estática em `src/app/fonts/` (a imagem
   * do link não lê fonte variável): o nome da família lá e o arquivo.
   */
  ogFamily: string;
  ogFile: string;
}

const EXPANDED_900: CardTypeface = {
  stretch: "expanded",
  weight: 900,
  ogFamily: "Archivo Expanded",
  ogFile: "archivo-expanded-900.ttf",
};

/**
 * A largura da letra como hierarquia, como no site: expandida e pesada para
 * a marca e o título; um pouco larga para os rótulos em caixa alta;
 * semicondensada para os nomes das peças; normal para o link.
 */
export const CARD_TYPE: Readonly<Record<CardTypeRole, CardTypeface>> = {
  wordmark: EXPANDED_900,
  title: EXPANDED_900,
  label: {
    stretch: "semi-expanded",
    weight: 650,
    ogFamily: "Archivo SemiExpanded",
    ogFile: "archivo-semiexpanded-650.ttf",
  },
  name: {
    stretch: "semi-condensed",
    weight: 600,
    ogFamily: "Archivo SemiCondensed",
    ogFile: "archivo-semicondensed-600.ttf",
  },
  body: { stretch: "normal", weight: 500, ogFamily: "Archivo", ogFile: "archivo-500.ttf" },
};

/** Família quando a página não diz a do `next/font` (testes, servidor). */
export const CARD_FALLBACK_FAMILY = "Archivo, sans-serif";

/** O `font` do canvas: largura, peso, tamanho e família ("semi-condensed 600 34px …"). */
export function cardFont(role: CardTypeRole, size: number, family: string): string {
  const { stretch, weight } = CARD_TYPE[role];
  return `${stretch} ${weight} ${size}px ${family}`;
}

/** A instância e o tamanho de um `font` feito por `cardFont`; null se não é um deles. */
export function parseCardFont(font: string): { face: CardTypeface; size: number } | null {
  const match = /^(\S+) (\d+) (\d+(?:\.\d+)?)px /.exec(font);
  if (!match) return null;
  const face = Object.values(CARD_TYPE).find(
    (candidate) => candidate.stretch === match[1] && String(candidate.weight) === match[2],
  );
  return face ? { face, size: Number(match[3]) } : null;
}

/** As instâncias distintas (uma por arquivo), na ordem de `CARD_TYPE`. */
export const CARD_TYPEFACES: readonly CardTypeface[] = [
  ...new Map(Object.values(CARD_TYPE).map((face) => [face.ogFile, face])).values(),
];

/** Canais (0 a 255) e transparência (0 a 1) de uma cor do card (`#rrggbb` ou `rgb(r g b / a)`). */
export function cardColorChannels(color: string): { r: number; g: number; b: number; a: number } {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (hex) {
    const [r, g, b] = [hex[1], hex[2], hex[3]].map((digits) => parseInt(digits ?? "0", 16));
    return { r: r ?? 0, g: g ?? 0, b: b ?? 0, a: 1 };
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(color);
  if (!rgb) throw new Error(`cor do card não reconhecida: ${color}`);
  return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: rgb[4] === undefined ? 1 : Number(rgb[4]) };
}

/**
 * A cor em `rgba(r, g, b, a)`, que o canvas e a imagem do link entendem
 * igual; `alpha` multiplica a transparência que a cor já tem.
 */
export function rgba(color: string, alpha = 1): string {
  const { r, g, b, a } = cardColorChannels(color);
  return `rgba(${r}, ${g}, ${b}, ${round(a * alpha)})`;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * A elipse da vinheta numa área `width × height`, como o `radial-gradient`
 * do CSS sem tamanho (elipse até o canto mais longe, com a proporção dos
 * lados mais perto): centro e raios em pixels.
 */
export function vignetteEllipse(width: number, height: number) {
  const cx = width * CARD_VIGNETTE.centerX;
  const cy = height * CARD_VIGNETTE.centerY;
  const sideX = Math.min(cx, width - cx);
  const sideY = Math.min(cy, height - cy);
  const cornerX = Math.max(cx, width - cx);
  const cornerY = Math.max(cy, height - cy);
  const scale = Math.hypot(cornerX / sideX, cornerY / sideY);
  return { cx, cy, rx: sideX * scale, ry: sideY * scale };
}
