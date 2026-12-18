import type { MonitorWallpaper } from "./slots";

/**
 * Papéis de parede das telas, desenhados em código num contexto 2D (nada de
 * imagem, nada de recurso externo). Cada tema tem uma semente fixa: a mesma
 * escolha sai sempre igual, no editor, no link e no card. Todo desenho é
 * original e genérico.
 *
 * A malha da tela recebe a UV pela caixa dela (paisagem, v = 1 em cima), e a
 * UV nunca muda (docs/MODELOS_3D.md). Em retrato o painel gira +90° em volta do eixo
 * da tela, então a imagem é desenhada de pé e girada dentro da textura de
 * paisagem, para aparecer em pé na cena.
 */

export const WALLPAPER_LABELS: Readonly<Record<MonitorWallpaper, string>> = {
  floresta: "Floresta",
  galaxia: "Galáxia",
  abstrato: "Abstrato",
  escuro: "Escuro",
  jogo: "Jogo",
};

/**
 * Luminância relativa (linear, de 0 a 1) máxima de qualquer cor do desenho.
 * A mistura de cores (degradês, transparência) nunca passa da mais clara, e
 * a emissão da tela com papel multiplica isso por `wallpaperEmissive`: o
 * ponto mais claro mal encosta no limiar do bloom à noite e fica abaixo dele
 * de dia, sem estourar.
 */
export const WALLPAPER_MAX_LUMINANCE = 0.6;

/** O pedaço do contexto 2D do canvas que o desenho usa (o teste grava as chamadas). */
export type Paint2D = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "globalAlpha"
  | "save"
  | "restore"
  | "translate"
  | "rotate"
  | "fillRect"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "quadraticCurveTo"
  | "arc"
  | "closePath"
  | "fill"
  | "createLinearGradient"
  | "createRadialGradient"
>;

/** Um papel numa tela: o tema, a proporção da tela em paisagem e a orientação. */
export interface WallpaperSpec {
  theme: MonitorWallpaper;
  /** Largura sobre altura da tela em paisagem (16:9, 21:9 ou 32:9). */
  aspect: number;
  portrait: boolean;
}

const ASPECT_16_9 = 16 / 9;

/**
 * Proporção da tela de cada família de monitor (docs/MODELOS_3D.md): o superwide é
 * 32:9, os ultrawide 21:9 e os outros (o plano e o curvo de 27") 16:9.
 */
export function screenAspectOf(modelId: string): number {
  if (modelId === "monitor_superwide_curved") return 32 / 9;
  if (modelId.startsWith("monitor_ultrawide_")) return 21 / 9;
  return ASPECT_16_9;
}

/**
 * Tamanho da textura (sempre em paisagem, como a UV): `resolution` pixels
 * de largura numa tela 16:9, mais largura nas telas mais largas (até o
 * dobro), para a densidade ficar parecida.
 */
export function wallpaperTextureSize(
  aspect: number,
  resolution: number,
): { width: number; height: number } {
  const width = Math.round(resolution * Math.min(Math.max(aspect / ASPECT_16_9, 1), 2));
  return { width, height: Math.max(1, Math.round(width / aspect)) };
}

/** Chave do cache de texturas: tema, proporção, orientação e resolução. */
export function wallpaperCacheKey(spec: WallpaperSpec, resolution: number): string {
  const orientation = spec.portrait ? "retrato" : "paisagem";
  return `${spec.theme}|${spec.aspect.toFixed(3)}|${orientation}|${resolution}`;
}

/** Gerador pseudoaleatório (mulberry32): a mesma semente dá a mesma sequência. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS: Readonly<Record<MonitorWallpaper, number>> = {
  floresta: 0x0f0e57a,
  galaxia: 0x6a1a8e,
  abstrato: 0xab57,
  escuro: 0xda4c,
  jogo: 0x9a3e,
};

/** Luminância relativa (linear) de uma cor `#rrggbb` ou `rgba(r, g, b, a)`. */
export function relativeLuminance(color: string): number {
  const channels = parseColor(color);
  const [r, g, b] = channels.map((channel) => srgbToLinear(channel / 255));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function parseColor(color: string): number[] {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex?.[1]) {
    const value = Number.parseInt(hex[1], 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(color);
  if (rgba?.[1]) {
    return rgba[1].split(",").slice(0, 3).map((part) => Number(part.trim()));
  }
  throw new Error(`cor fora do formato: ${color}`);
}

function srgbToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

/** Mesma cor de `#rrggbb` com transparência, para o fim dos degradês. */
function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseColor(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Um pinheiro de uma fileira: centro (0 a 1 da largura) e altura (fração da altura). */
export interface Pine {
  x: number;
  height: number;
}

/**
 * Os pinheiros de uma fileira, da esquerda para a direita: um a cada
 * `spacing` da altura (mais numa tela larga, menos em retrato), com o lugar
 * e a altura sorteados pela semente.
 */
export function pineRow(
  random: () => number,
  frameAspect: number,
  spacing: number,
  minHeight: number,
  maxHeight: number,
): Pine[] {
  const count = Math.max(3, Math.round(frameAspect / spacing));
  return Array.from({ length: count + 2 }, (_, index) => ({
    x: (index - 0.5 + (random() - 0.5) * 0.8) / count,
    height: minHeight + random() * (maxHeight - minHeight),
  }));
}

/** Uma estrela: lugar (0 a 1 nos dois eixos, y para baixo), raio em fração da altura e brilho. */
export interface Star {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

/** As estrelas do céu: `density` por área de altura ao quadrado, pela semente. */
export function starField(random: () => number, frameAspect: number, density: number): Star[] {
  const count = Math.round(density * frameAspect);
  return Array.from({ length: count }, () => {
    const size = random();
    return {
      x: random(),
      y: random(),
      radius: 0.0012 + size * size * 0.0034,
      alpha: 0.35 + random() * 0.65,
    };
  });
}

/**
 * Desenha o papel na textura `width` × `height` (paisagem, como a UV). Em
 * retrato, o desenho é feito de pé (`height` × `width`) e girado 90° para a
 * tela girada mostrá-lo em pé.
 */
export function drawWallpaper(
  context: Paint2D,
  spec: Pick<WallpaperSpec, "theme" | "portrait">,
  width: number,
  height: number,
): void {
  context.save();
  if (spec.portrait) {
    context.translate(width, 0);
    context.rotate(Math.PI / 2);
    paintTheme(context, spec.theme, height, width);
  } else {
    paintTheme(context, spec.theme, width, height);
  }
  context.restore();
}

function paintTheme(context: Paint2D, theme: MonitorWallpaper, width: number, height: number) {
  const random = seededRandom(SEEDS[theme]);
  PAINTERS[theme](context, { width, height, random });
}

interface Frame {
  width: number;
  height: number;
  random: () => number;
}

type Painter = (context: Paint2D, frame: Frame) => void;

function verticalGradient(
  context: Paint2D,
  height: number,
  stops: readonly (readonly [number, string])[],
): CanvasGradient {
  const gradient = context.createLinearGradient(0, 0, 0, height);
  for (const [offset, color] of stops) {
    gradient.addColorStop(offset, color);
  }
  return gradient;
}

function fillAll(context: Paint2D, { width, height }: Frame, style: string | CanvasGradient) {
  context.fillStyle = style;
  context.fillRect(0, 0, width, height);
}

/** Mancha redonda e suave (degradê radial da cor para transparente). */
function softSpot(
  context: Paint2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, withAlpha(color, 0));
  context.globalAlpha = alpha;
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  context.globalAlpha = 1;
}

// Floresta: céu em degradê com névoa no horizonte e fileiras de pinheiros, das
// mais claras (longe, na névoa) às mais escuras (perto).
const FOREST_SKY = [
  [0, "#16223d"],
  [0.45, "#3b5872"],
  [0.72, "#8aa5b0"],
  [1, "#9fb7c0"],
] as const;
const FOREST_MOON = "#c4ccc8";
const FOREST_LAYERS = [
  { color: "#5f7d8a", base: 0.7, min: 0.16, max: 0.26, spacing: 0.07 },
  { color: "#3e5b69", base: 0.78, min: 0.2, max: 0.32, spacing: 0.09 },
  { color: "#223945", base: 0.88, min: 0.26, max: 0.42, spacing: 0.12 },
  { color: "#0d1a20", base: 1.02, min: 0.38, max: 0.6, spacing: 0.17 },
] as const;
const FOREST_MIST = "#9fb7c0";

const paintForest: Painter = (context, frame) => {
  const { width, height, random } = frame;
  fillAll(context, frame, verticalGradient(context, height, FOREST_SKY));
  softSpot(context, width * 0.72, height * 0.24, height * 0.3, FOREST_MOON, 0.55);
  context.fillStyle = FOREST_MOON;
  context.beginPath();
  context.arc(width * 0.72, height * 0.24, height * 0.045, 0, Math.PI * 2);
  context.fill();
  FOREST_LAYERS.forEach((layer, index) => {
    if (index > 0) {
      softBand(context, frame, layer.base - layer.max, FOREST_MIST, 0.22);
    }
    context.fillStyle = layer.color;
    for (const pine of pineRow(random, width / height, layer.spacing, layer.min, layer.max)) {
      drawPine(context, pine.x * width, layer.base * height, pine.height * height);
    }
    context.fillRect(0, Math.min(layer.base, 1) * height - 1, width, height);
  });
};

/** Faixa de névoa do topo `top` (fração da altura) até o pé da tela, mais densa embaixo. */
function softBand(context: Paint2D, { width, height }: Frame, top: number, color: string, alpha: number) {
  const y = Math.max(0, top) * height;
  const gradient = context.createLinearGradient(0, y, 0, height);
  gradient.addColorStop(0, withAlpha(color, 0));
  gradient.addColorStop(1, color);
  context.globalAlpha = alpha;
  context.fillStyle = gradient;
  context.fillRect(0, y, width, height - y);
  context.globalAlpha = 1;
}

/** Pinheiro em silhueta: quatro andares de galhos e o tronco, com a base em `baseY`. */
function drawPine(context: Paint2D, x: number, baseY: number, height: number) {
  const tiers = 4;
  const halfWidth = height * 0.2;
  const top = baseY - height;
  const crown = height * 0.9;
  context.beginPath();
  context.moveTo(x, top);
  for (let tier = 1; tier <= tiers; tier += 1) {
    const y = top + (crown * tier) / tiers;
    const reach = (halfWidth * tier) / tiers;
    context.lineTo(x + reach, y);
    if (tier < tiers) context.lineTo(x + reach * 0.45, y);
  }
  context.lineTo(x + halfWidth * 0.1, baseY);
  context.lineTo(x - halfWidth * 0.1, baseY);
  for (let tier = tiers; tier >= 1; tier -= 1) {
    const y = top + (crown * tier) / tiers;
    const reach = (halfWidth * tier) / tiers;
    if (tier < tiers) context.lineTo(x - reach * 0.45, y);
    context.lineTo(x - reach, y);
  }
  context.closePath();
  context.fill();
}

// Galáxia: céu quase preto, uma faixa de nebulosa em manchas de cor e estrelas fixas.
const GALAXY_SKY = [
  [0, "#05060f"],
  [1, "#0c0a22"],
] as const;
const GALAXY_NEBULA = ["#5a34a8", "#24509e", "#9c3d82", "#3a2a8c"] as const;
const GALAXY_STARS = ["#c0c8f0", "#b8b0e8", "#d0c6b4"] as const;

const paintGalaxy: Painter = (context, frame) => {
  const { width, height, random } = frame;
  fillAll(context, frame, verticalGradient(context, height, GALAXY_SKY));
  const spots = 7;
  for (let index = 0; index < spots; index += 1) {
    const along = (index + 0.5) / spots;
    const color = GALAXY_NEBULA[index % GALAXY_NEBULA.length] ?? GALAXY_NEBULA[0];
    const x = along * width;
    const y = (0.75 - along * 0.5 + (random() - 0.5) * 0.18) * height;
    const radius = (0.28 + random() * 0.22) * Math.min(width, height);
    softSpot(context, x, y, radius, color, 0.5 + random() * 0.25);
  }
  for (const star of starField(random, width / height, 120)) {
    context.globalAlpha = star.alpha;
    context.fillStyle = GALAXY_STARS[Math.floor(star.alpha * 10) % GALAXY_STARS.length] ?? GALAXY_STARS[0];
    context.beginPath();
    context.arc(star.x * width, star.y * height, Math.max(0.6, star.radius * height), 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
};

// Abstrato: ondas em camadas e círculos nas cores do site sobre fundo escuro.
const ABSTRACT_BACKGROUND = [
  [0, "#141633"],
  [1, "#0b0c1c"],
] as const;
const ABSTRACT_WAVES = ["#5e3cc2", "#3d5afe", "#4fd3e6", "#ff85dc"] as const;
const ABSTRACT_RINGS = ["#8c9dff", "#ff85dc", "#4fd3e6"] as const;

const paintAbstract: Painter = (context, frame) => {
  const { width, height, random } = frame;
  fillAll(context, frame, verticalGradient(context, height, ABSTRACT_BACKGROUND));
  ABSTRACT_RINGS.forEach((color, index) => {
    const x = (0.15 + random() * 0.7) * width;
    const y = (0.15 + random() * 0.4) * height;
    const radius = (0.08 + index * 0.05) * Math.min(width, height) * 1.6;
    context.globalAlpha = 0.35;
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  });
  context.globalAlpha = 1;
  ABSTRACT_WAVES.forEach((color, index) => {
    const base = (0.48 + index * 0.13) * height;
    const amplitude = (0.05 + random() * 0.05) * height;
    const phase = random() * Math.PI * 2;
    const steps = 24;
    context.globalAlpha = 0.85;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, height);
    for (let step = 0; step <= steps; step += 1) {
      const x = (step / steps) * width;
      context.lineTo(x, base + Math.sin((step / steps) * Math.PI * 2 * 1.5 + phase) * amplitude);
    }
    context.lineTo(width, height);
    context.closePath();
    context.fill();
  });
  context.globalAlpha = 1;
};

// Escuro: quase preto, com um degradê leve e uma claridade fraca no meio (bom à noite).
const DARK_BACKGROUND = [
  [0, "#0b0c12"],
  [1, "#13151f"],
] as const;
const DARK_GLOW = "#1c2033";

const paintDark: Painter = (context, frame) => {
  const { width, height } = frame;
  fillAll(context, frame, verticalGradient(context, height, DARK_BACKGROUND));
  softSpot(context, width * 0.5, height * 0.45, Math.max(width, height) * 0.55, DARK_GLOW, 0.8);
};

// Jogo: pôr do sol estilizado com montanhas e chão em grade, e a interface por cima
// (barra de vida, minimapa e a barra de itens), sem copiar jogo nenhum.
const GAME_SKY = [
  [0, "#24184a"],
  [0.55, "#7a3b6e"],
  [0.78, "#e07a4f"],
  [1, "#e07a4f"],
] as const;
const GAME_SUN = "#f2b66a";
const GAME_MOUNTAINS = ["#4a2f6b", "#2e1f4c"] as const;
const GAME_GROUND = "#171230";
const GAME_GRID = "#9c4f8c";
const GAME_HUD_FRAME = "#0d0c18";
const GAME_HEALTH = "#3ec46d";
const GAME_ENERGY = "#4fa3e6";
const GAME_SLOT = "#3a3556";

const paintGame: Painter = (context, frame) => {
  const { width, height, random } = frame;
  const horizon = height * 0.66;
  fillAll(context, frame, verticalGradient(context, horizon, GAME_SKY));
  context.fillStyle = GAME_SUN;
  context.beginPath();
  context.arc(width * 0.5, horizon - height * 0.04, height * 0.14, Math.PI, Math.PI * 2);
  context.fill();
  GAME_MOUNTAINS.forEach((color, index) => {
    const peaks = Math.max(3, Math.round((width / height) * (3 + index * 2)));
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, horizon);
    for (let peak = 0; peak <= peaks; peak += 1) {
      const x = (peak / peaks) * width;
      const rise = (0.08 + random() * (0.16 - index * 0.05)) * height;
      context.lineTo(x - width / peaks / 2, horizon - rise);
      context.lineTo(x, horizon - rise * 0.4);
    }
    context.lineTo(width, horizon);
    context.closePath();
    context.fill();
  });
  context.fillStyle = GAME_GROUND;
  context.fillRect(0, horizon, width, height - horizon);
  drawGroundGrid(context, frame, horizon);
  drawHud(context, frame);
};

/** Linhas do chão: horizontais cada vez mais juntas no horizonte e raios até o centro dele. */
function drawGroundGrid(context: Paint2D, { width, height }: Frame, horizon: number) {
  const line = Math.max(1, height * 0.004);
  context.globalAlpha = 0.6;
  context.fillStyle = GAME_GRID;
  for (let row = 1; row <= 6; row += 1) {
    const y = horizon + (height - horizon) * Math.pow(row / 6, 1.8);
    context.fillRect(0, y - line / 2, width, line);
  }
  const rays = 10;
  for (let ray = 0; ray <= rays; ray += 1) {
    const footX = (ray / rays - 0.5) * width * 3 + width / 2;
    context.beginPath();
    context.moveTo(width / 2 - line / 2, horizon);
    context.lineTo(width / 2 + line / 2, horizon);
    context.lineTo(footX + line, height);
    context.lineTo(footX - line, height);
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 1;
}

/** Interface simples: barras de vida e energia no alto à esquerda, minimapa à direita e itens embaixo. */
function drawHud(context: Paint2D, { width, height }: Frame) {
  const unit = Math.min(width, height);
  const margin = unit * 0.05;
  const barWidth = Math.min(width * 0.32, unit * 0.6);
  const barHeight = unit * 0.035;
  const bars: readonly (readonly [string, number])[] = [
    [GAME_HEALTH, 0.72],
    [GAME_ENERGY, 0.48],
  ];
  bars.forEach(([color, fill], index) => {
    const y = margin + index * barHeight * 1.6;
    context.globalAlpha = 0.85;
    context.fillStyle = GAME_HUD_FRAME;
    context.fillRect(margin, y, barWidth, barHeight);
    context.globalAlpha = 1;
    context.fillStyle = color;
    const inset = barHeight * 0.2;
    context.fillRect(margin + inset, y + inset, (barWidth - inset * 2) * fill, barHeight - inset * 2);
  });
  const mapRadius = unit * 0.09;
  context.globalAlpha = 0.85;
  context.fillStyle = GAME_HUD_FRAME;
  context.beginPath();
  context.arc(width - margin - mapRadius, margin + mapRadius, mapRadius, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  context.fillStyle = GAME_HEALTH;
  context.beginPath();
  context.arc(width - margin - mapRadius, margin + mapRadius, mapRadius * 0.12, 0, Math.PI * 2);
  context.fill();
  const slots = 5;
  const slot = unit * 0.075;
  const gap = slot * 0.2;
  const rowWidth = slots * slot + (slots - 1) * gap;
  const top = height - margin - slot;
  for (let index = 0; index < slots; index += 1) {
    context.globalAlpha = 0.85;
    context.fillStyle = GAME_HUD_FRAME;
    context.fillRect((width - rowWidth) / 2 + index * (slot + gap), top, slot, slot);
    context.globalAlpha = 1;
    context.fillStyle = index === 0 ? GAME_SUN : GAME_SLOT;
    const inset = slot * 0.14;
    const left = (width - rowWidth) / 2 + index * (slot + gap);
    context.fillRect(left + inset, top + inset, slot - inset * 2, slot - inset * 2);
  }
}

const PAINTERS: Readonly<Record<MonitorWallpaper, Painter>> = {
  floresta: paintForest,
  galaxia: paintGalaxy,
  abstrato: paintAbstract,
  escuro: paintDark,
  jogo: paintGame,
};

// A tela padrão na miniatura do painel: a área de trabalho azul da noite (`screen-glow`).
const DEFAULT_SCREEN = [
  [0, "#142052"],
  [1, "#070b20"],
] as const;
const DEFAULT_SCREEN_GLOW = "#bfe6ff";

/** Miniatura da tela sem papel (a opção "Padrão"), no mesmo desenho da noite. */
export function drawDefaultScreen(context: Paint2D, width: number, height: number): void {
  const frame: Frame = { width, height, random: () => 0.5 };
  fillAll(context, frame, verticalGradient(context, height, DEFAULT_SCREEN));
  softSpot(context, width * 0.5, height * 0.4, height * 0.6, DEFAULT_SCREEN_GLOW, 0.7);
}
