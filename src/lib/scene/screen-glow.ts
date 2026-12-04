import {
  BufferAttribute,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  RGBAFormat,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Texture,
} from "three";

/**
 * A tela do monitor à noite: em vez do branco chapado do `emissive_screen`,
 * uma área de trabalho escura e fria com um brilho suave, desenhada em código
 * numa textura pequena (nada de arquivo). A textura entra como `emissiveMap`,
 * que multiplica a emissão do material: branca, não muda nada (o dia); com o
 * desenho, a emissão vira o degradê (a noite). Só o centro do brilho passa do
 * limiar do bloom; as bordas ficam abaixo dele.
 */

/** Tamanho da textura (16:9, como a tela do `monitor_27_flat`). */
export const SCREEN_GLOW_WIDTH = 96;
export const SCREEN_GLOW_HEIGHT = 54;

/** Cores do desenho em sRGB; a mistura é feita em linear. */
const DESKTOP_BOTTOM = "#070b20";
const DESKTOP_TOP = "#142052";
const DESKTOP_GLOW = "#bfe6ff";
/** Centro do brilho em (u, v), com v = 1 em cima: um pouco acima do meio. */
const GLOW_CENTER: readonly [number, number] = [0.5, 0.62];
/** Escala do brilho em cada eixo, em fração da tela: uma elipse larga. */
const GLOW_SPREAD: readonly [number, number] = [0.42, 0.55];
/** Queda do brilho (gaussiana): maior, mais curto. */
const GLOW_FALLOFF = 2.6;

const bottom = new Color(DESKTOP_BOTTOM);
const top = new Color(DESKTOP_TOP);
const glowColor = new Color(DESKTOP_GLOW);
const scratch = new Color();

/**
 * Cor (linear) da área de trabalho no ponto (u, v) da tela, de 0 a 1 nos dois
 * eixos, com v = 1 em cima: um degradê de baixo (azul-noite) para cima (azul
 * frio) e um brilho suave, em gaussiana, um pouco acima do meio.
 */
export function desktopColorAt(u: number, v: number, target: Color = new Color()): Color {
  target.copy(bottom).lerp(top, MathUtils.smoothstep(v, 0, 1));
  const dx = (u - GLOW_CENTER[0]) / GLOW_SPREAD[0];
  const dy = (v - GLOW_CENTER[1]) / GLOW_SPREAD[1];
  return target.lerp(glowColor, Math.exp(-GLOW_FALLOFF * (dx * dx + dy * dy)));
}

/** Desenho da noite em linear (RGB por pixel, linha 0 embaixo), calculado uma vez. */
let desktopPixels: Float32Array | null = null;

function desktop(): Float32Array {
  if (desktopPixels) {
    return desktopPixels;
  }
  const pixels = new Float32Array(SCREEN_GLOW_WIDTH * SCREEN_GLOW_HEIGHT * 3);
  for (let row = 0; row < SCREEN_GLOW_HEIGHT; row += 1) {
    const v = (row + 0.5) / SCREEN_GLOW_HEIGHT;
    for (let column = 0; column < SCREEN_GLOW_WIDTH; column += 1) {
      const u = (column + 0.5) / SCREEN_GLOW_WIDTH;
      desktopColorAt(u, v, scratch);
      const index = (row * SCREEN_GLOW_WIDTH + column) * 3;
      pixels[index] = scratch.r;
      pixels[index + 1] = scratch.g;
      pixels[index + 2] = scratch.b;
    }
  }
  desktopPixels = pixels;
  return pixels;
}

/**
 * Escreve na textura (RGBA, sRGB em 8 bits, linha 0 embaixo) a mistura entre
 * o branco (0: a emissão fica como no GLB) e a área de trabalho (1), feita em
 * linear. Fora de 0 a 1, fica preso na ponta.
 */
export function fillScreenGlow(data: Uint8Array, amount: number): void {
  const mix = MathUtils.clamp(amount, 0, 1);
  const pixels = desktop();
  for (let pixel = 0; pixel < SCREEN_GLOW_WIDTH * SCREEN_GLOW_HEIGHT; pixel += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const linear = 1 + ((pixels[pixel * 3 + channel] ?? 1) - 1) * mix;
      data[pixel * 4 + channel] = Math.round(linearToSrgb(linear) * 255);
    }
    data[pixel * 4 + 3] = 255;
  }
}

function linearToSrgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

/** A textura da tela e o quanto do desenho ela mostra agora. */
export interface ScreenGlow {
  readonly texture: DataTexture;
  /** Os pixels da textura (RGBA), redesenhados a cada mudança da mistura. */
  readonly data: Uint8Array;
  amount: number;
}

/** Textura nova, branca (a emissão do GLB sem mudança). */
export function createScreenGlow(): ScreenGlow {
  const data = new Uint8Array(SCREEN_GLOW_WIDTH * SCREEN_GLOW_HEIGHT * 4);
  fillScreenGlow(data, 0);
  const texture = new DataTexture(data, SCREEN_GLOW_WIDTH, SCREEN_GLOW_HEIGHT, RGBAFormat);
  texture.name = "screen_glow";
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return { texture, data, amount: 0 };
}

let shared: ScreenGlow | null = null;

/**
 * A textura de todas as telas, criada na primeira vez e reaproveitada: o
 * material `emissive_screen` vem do cache do GLB e é o mesmo em todo monitor.
 */
export function sharedScreenGlow(): ScreenGlow {
  shared ??= createScreenGlow();
  return shared;
}

/** Redesenha a textura com outra mistura; diz se mudou. */
export function setScreenGlowAmount(glow: ScreenGlow, amount: number): boolean {
  const next = MathUtils.clamp(amount, 0, 1);
  if (next === glow.amount) {
    return false;
  }
  fillScreenGlow(glow.data, next);
  glow.texture.needsUpdate = true;
  glow.amount = next;
  return true;
}

/**
 * Coordenadas de textura planas, pela caixa da malha no plano da tela (X e Y
 * no sistema do GLB, frente para +Z): a malha da tela sai do Blender sem UV.
 * Malha que já tem UV fica como está; eixo sem largura vira 0,5.
 */
export function ensurePlanarUv(geometry: BufferGeometry): void {
  if (geometry.hasAttribute("uv")) {
    return;
  }
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const position = geometry.getAttribute("position");
  if (!box || !position) {
    return;
  }
  const width = box.max.x - box.min.x;
  const height = box.max.y - box.min.y;
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    uv[index * 2] = width > 0 ? (position.getX(index) - box.min.x) / width : 0.5;
    uv[index * 2 + 1] = height > 0 ? (position.getY(index) - box.min.y) / height : 0.5;
  }
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
}

interface EmissiveMapMaterial extends Material {
  emissiveMap: Texture | null;
}

function hasEmissiveMap(material: Material): material is EmissiveMapMaterial {
  return "emissiveMap" in material;
}

/**
 * Põe a textura da tela no material (uma vez: trocar o mapa recompila o
 * material) e dá UV à malha. Material sem `emissiveMap` fica como está.
 */
export function attachScreenGlow(
  geometry: BufferGeometry,
  material: Material,
  glow: ScreenGlow,
): void {
  if (!hasEmissiveMap(material)) {
    return;
  }
  ensurePlanarUv(geometry);
  if (material.emissiveMap !== glow.texture) {
    material.emissiveMap = glow.texture;
    material.needsUpdate = true;
  }
}
