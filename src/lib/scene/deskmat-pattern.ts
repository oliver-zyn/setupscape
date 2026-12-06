import type { DeskmatPattern } from "./slots";
import { relativeLuminance, seededRandom, type Paint2D } from "./wallpaper";

/**
 * Desenhos da face de cima do tapete (desk mat ou mousepad), feitos em
 * código num contexto 2D, sem imagem nem recurso externo. Cada tema tem uma
 * semente fixa: a mesma escolha sai sempre igual, no editor, no link e no
 * card. Os tons saem da cor do tapete (mais claros num tapete escuro, mais
 * escuros num claro), com contraste suave, e as medidas são em metros: a lua
 * fica redonda e as estrelas e os hexágonos têm o mesmo tamanho no desk mat
 * e no mousepad. "Liso" não desenha nada: é o tapete de sempre.
 */

/** Os temas que desenham alguma coisa. */
export type DrawnDeskmatPattern = Exclude<DeskmatPattern, "liso">;

export const DESKMAT_PATTERN_LABELS: Readonly<Record<DeskmatPattern, string>> = {
  liso: "Liso",
  lua_estrelas: "Lua e estrelas",
  geometrico: "Geométrico",
};

/** O desenho num tapete: o tema, a cor e a face de cima em metros, já com a escala. */
export interface DeskmatPatternSpec {
  theme: DrawnDeskmatPattern;
  /** Cor `#rrggbb` do tapete: a base do desenho. */
  color: string;
  /** Largura (x) e fundo (z) reais do tapete. */
  width: number;
  depth: number;
}

/** O contexto 2D do desenho: o do papel de parede e o traço das linhas. */
export type PatternPaint2D = Paint2D &
  Pick<CanvasRenderingContext2D, "strokeStyle" | "lineWidth" | "lineJoin" | "stroke">;

/** Largura de referência: o desk mat de 90 cm ganha a resolução da qualidade. */
const REFERENCE_WIDTH = 0.9;
/** A textura nunca passa disso, em fração da resolução (o mousepad, de um lado e o desk mat grande, do outro). */
const MIN_SIDE = 0.5;
const MAX_SIDE = 4 / 3;

/**
 * Tamanho da textura na proporção real do tapete: o lado maior tem
 * `resolution` pixels a cada 90 cm (entre metade e 4/3 da resolução) e o
 * outro sai da proporção, para nada esticar.
 */
export function deskmatTextureSize(
  width: number,
  depth: number,
  resolution: number,
): { width: number; height: number } {
  const longest = Math.max(width, depth);
  const side = Math.round(
    Math.min(MAX_SIDE * resolution, Math.max(MIN_SIDE * resolution, (resolution * longest) / REFERENCE_WIDTH)),
  );
  const pixelsPerMeter = side / longest;
  return {
    width: Math.max(1, Math.round(width * pixelsPerMeter)),
    height: Math.max(1, Math.round(depth * pixelsPerMeter)),
  };
}

/** Chave do cache de texturas: tema, cor, medidas (ao milímetro) e resolução. */
export function deskmatCacheKey(spec: DeskmatPatternSpec, resolution: number): string {
  return `${spec.theme}|${spec.color.toLowerCase()}|${spec.width.toFixed(3)}|${spec.depth.toFixed(3)}|${resolution}`;
}

/** Acima desta luminância o tapete é claro e o desenho escurece; abaixo, clareia. */
export const LIGHT_MAT_LUMINANCE = 0.18;

/** Os tons do desenho: a base (a cor do tapete) e três passos em direção ao branco ou ao preto. */
export interface DeskmatTones {
  base: string;
  /** Preenchimentos discretos. */
  faint: string;
  /** Linhas e estrelas pequenas. */
  soft: string;
  /** A lua e as estrelas maiores. */
  bright: string;
}

const TONE_STEPS = { faint: 0.12, soft: 0.22, bright: 0.34 } as const;

/** O preto dos tapetes do catálogo: a cor de uma cor fora de `#rrggbb`. */
export const DEFAULT_DESKMAT_COLOR = "#1e1f24";

/** A cor em `#rrggbb` minúsculo; fora do formato, a cor padrão do tapete. */
export function normalizeDeskmatColor(color: string | undefined): string {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : DEFAULT_DESKMAT_COLOR;
}

export function deskmatTones(rawColor: string): DeskmatTones {
  const color = normalizeDeskmatColor(rawColor);
  const target = relativeLuminance(color) > LIGHT_MAT_LUMINANCE ? "#000000" : "#ffffff";
  const base = color;
  return {
    base,
    faint: mixHex(base, target, TONE_STEPS.faint),
    soft: mixHex(base, target, TONE_STEPS.soft),
    bright: mixHex(base, target, TONE_STEPS.bright),
  };
}

/** Razão de contraste WCAG entre duas cores `#rrggbb`. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function mixHex(from: string, to: string, amount: number): string {
  const a = hexChannels(from);
  const b = hexChannels(to);
  return `#${a
    .map((channel, index) => Math.round(channel + ((b[index] ?? 0) - channel) * amount))
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

function hexChannels(hex: string): number[] {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) {
    throw new Error(`cor fora do formato: ${hex}`);
  }
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const SEEDS: Readonly<Record<DrawnDeskmatPattern, number>> = {
  lua_estrelas: 0x10a57a,
  geometrico: 0x6e0e3e,
};

/** Faixa da borda que fica na cor do tapete: o acabamento e as laterais da malha. */
export const DESKMAT_EDGE_MARGIN = 0.012;

interface Frame {
  width: number;
  height: number;
  /** Pixels por metro (o mesmo nos dois eixos). */
  scale: number;
  random: () => number;
  tones: DeskmatTones;
}

type Painter = (context: PatternPaint2D, frame: Frame) => void;

/**
 * Desenha o tema na textura `width` × `height` (a face de cima vista de
 * cima, com a borda de trás do tapete no alto da imagem). A borda fica na
 * cor do tapete, para as laterais da malha não mostrarem o desenho.
 */
export function drawDeskmatPattern(
  context: PatternPaint2D,
  spec: DeskmatPatternSpec,
  width: number,
  height: number,
): void {
  const frame: Frame = {
    width,
    height,
    scale: Math.min(width / spec.width, height / spec.depth),
    random: seededRandom(SEEDS[spec.theme]),
    tones: deskmatTones(spec.color),
  };
  context.save();
  context.fillStyle = frame.tones.base;
  context.fillRect(0, 0, width, height);
  PAINTERS[spec.theme](context, frame);
  paintEdge(context, frame);
  context.restore();
}

function paintEdge(context: PatternPaint2D, { width, height, scale, tones }: Frame) {
  const band = Math.max(1, DESKMAT_EDGE_MARGIN * scale);
  context.globalAlpha = 1;
  context.fillStyle = tones.base;
  context.fillRect(0, 0, width, band);
  context.fillRect(0, height - band, width, band);
  context.fillRect(0, 0, band, height);
  context.fillRect(width - band, 0, band, height);
}

// Lua e estrelas: estrelas espalhadas pela semente (as maiores com quatro
// pontas), uma constelação simples no fundo à esquerda e uma lua crescente no
// fundo à direita, longe do teclado e do mouse.

/** Estrelas por metro quadrado. */
const STAR_DENSITY = 170;
/** Raio da lua: até 7,5 cm, menor no tapete raso (o mousepad). */
const MOON_MAX_RADIUS = 0.075;
const MOON_DEPTH_SHARE = 0.2;
/** A constelação: pontos numa caixa de 1 × 0,55, ligados em ordem. */
const CONSTELLATION = [
  [0, 0.42],
  [0.22, 0.18],
  [0.45, 0.3],
  [0.7, 0],
  [1, 0.12],
  [0.62, 0.55],
] as const;
const CONSTELLATION_MAX_WIDTH = 0.18;

/** Uma estrela: centro e raio em pixels e se tem quatro pontas. */
export interface MatStar {
  x: number;
  y: number;
  radius: number;
  sparkle: boolean;
}

/** As estrelas do tapete pela semente: quantidade pela área real, raio em metros. */
export function matStars(random: () => number, widthM: number, depthM: number, scale: number): MatStar[] {
  const count = Math.max(4, Math.round(STAR_DENSITY * widthM * depthM));
  return Array.from({ length: count }, () => {
    const size = random();
    return {
      x: random() * widthM * scale,
      y: random() * depthM * scale,
      radius: (0.0012 + size * size * 0.0026) * scale,
      sparkle: size > 0.82,
    };
  });
}

/** A lua crescente: centro e raio em pixels. */
export function matMoon(width: number, height: number, scale: number): { x: number; y: number; radius: number } {
  const radius = Math.min(MOON_MAX_RADIUS * scale, MOON_DEPTH_SHARE * height);
  const inset = DESKMAT_EDGE_MARGIN * scale + radius * 1.15;
  return {
    x: Math.max(inset, Math.min(width - inset, width * 0.82)),
    y: Math.max(inset, Math.min(height - inset, height * 0.36)),
    radius,
  };
}

const paintMoonAndStars: Painter = (context, frame) => {
  const { width, height, scale, random, tones } = frame;
  for (const star of matStars(random, width / scale, height / scale, scale)) {
    context.fillStyle = star.sparkle ? tones.bright : tones.soft;
    if (star.sparkle) {
      sparkle(context, star.x, star.y, star.radius * 2.2);
    } else {
      dot(context, star.x, star.y, star.radius);
    }
  }
  paintConstellation(context, frame);
  const moon = matMoon(width, height, scale);
  context.fillStyle = tones.bright;
  dot(context, moon.x, moon.y, moon.radius);
  // A mordida na cor do tapete deixa a lua crescente, aberta para a direita.
  context.fillStyle = tones.base;
  dot(context, moon.x + moon.radius * 0.42, moon.y - moon.radius * 0.16, moon.radius * 0.86);
};

function paintConstellation(context: PatternPaint2D, { width, height, scale, tones }: Frame) {
  const span = Math.min(CONSTELLATION_MAX_WIDTH * scale, width * 0.3);
  const left = DESKMAT_EDGE_MARGIN * scale + Math.min(0.05 * scale, width * 0.08);
  const top = DESKMAT_EDGE_MARGIN * scale + Math.min(0.04 * scale, height * 0.1);
  const points = CONSTELLATION.map(([x, y]) => [left + x * span, top + y * span] as const);
  context.strokeStyle = tones.faint;
  context.lineWidth = Math.max(1, 0.0014 * scale);
  context.lineJoin = "round";
  context.beginPath();
  points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.stroke();
  context.fillStyle = tones.bright;
  for (const [x, y] of points) {
    dot(context, x, y, 0.0028 * scale);
  }
}

function dot(context: PatternPaint2D, x: number, y: number, radius: number) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

/** Estrela de quatro pontas (um losango de lados côncavos). */
function sparkle(context: PatternPaint2D, x: number, y: number, radius: number) {
  const inner = radius * 0.3;
  context.beginPath();
  for (let index = 0; index < 8; index += 1) {
    const angle = (index * Math.PI) / 4 - Math.PI / 2;
    const reach = index % 2 === 0 ? radius : inner;
    const px = x + Math.cos(angle) * reach;
    const py = y + Math.sin(angle) * reach;
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
}

// Geométrico: uma grade de hexágonos de 3,5 cm de raio com o contorno em tom
// suave e alguns preenchidos (sorteados pela semente).

/** Raio (centro ao vértice) de cada hexágono. */
export const HEX_RADIUS = 0.035;
const HEX_LINE = 0.0014;

const paintGeometric: Painter = (context, { width, height, scale, random, tones }) => {
  const radius = HEX_RADIUS * scale;
  const rowStep = Math.sqrt(3) * radius;
  const columns = Math.ceil(width / (1.5 * radius)) + 1;
  const rows = Math.ceil(height / rowStep) + 1;
  const outlines: (readonly [number, number])[] = [];
  for (let column = 0; column <= columns; column += 1) {
    for (let row = -1; row <= rows; row += 1) {
      const x = column * 1.5 * radius;
      const y = row * rowStep + (column % 2 === 1 ? rowStep / 2 : 0);
      const pick = random();
      if (pick < 0.13) {
        context.fillStyle = pick < 0.035 ? tones.soft : tones.faint;
        hexagon(context, x, y, radius);
        context.fill();
      }
      outlines.push([x, y]);
    }
  }
  context.strokeStyle = tones.soft;
  context.lineWidth = Math.max(1, HEX_LINE * scale);
  context.lineJoin = "round";
  for (const [x, y] of outlines) {
    hexagon(context, x, y, radius);
    context.stroke();
  }
};

/** Hexágono de topo reto em volta de (x, y). */
function hexagon(context: PatternPaint2D, x: number, y: number, radius: number) {
  context.beginPath();
  for (let index = 0; index < 6; index += 1) {
    const angle = (index * Math.PI) / 3;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
}

const PAINTERS: Readonly<Record<DrawnDeskmatPattern, Painter>> = {
  lua_estrelas: paintMoonAndStars,
  geometrico: paintGeometric,
};
