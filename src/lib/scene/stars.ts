import { ROOM, type Vec3 } from "./anchors";
import type { LightingMode } from "./lighting";
import type { QualitySettings } from "./quality";

/**
 * As estrelas do projetor (T89), geradas em código: algumas centenas de
 * pontos no alto da parede de fundo e da parede da esquerda (o quarto não
 * tem teto visível), sempre os mesmos (semente fixa). Só à noite, só na
 * qualidade Alta e só com um projetor desenhado. Não são luzes: um único
 * `THREE.Points` aditivo, sem sombra.
 */

/** Quantos pontos: o bastante para encher o alto das paredes sem pesar. */
export const STAR_COUNT = 280;
/** Semente do gerador: as estrelas ficam no mesmo lugar em toda cena e todo aparelho. */
export const STAR_SEED = 0x2f6e2b1;

/** Faixa de altura das estrelas: do alto dos objetos da parede até quase o teto. */
export const STAR_BAND = { minY: 1.95, maxY: ROOM.wallHeight - 0.05 } as const;
/** Trecho da parede de fundo (x) e da da esquerda (z) com estrelas: o que a câmera vê. */
const BACK_WALL_SPAN = { min: ROOM.leftWallX + 0.02, max: ROOM.leftWallX + 3.6 } as const;
const LEFT_WALL_SPAN = { min: ROOM.backWallZ + 0.02, max: ROOM.backWallZ + 2.6 } as const;
/** Afastamento das paredes: na frente do brilho delas (3 mm), sem briga de profundidade. */
const WALL_GAP = 0.005;
/** Tamanho de cada ponto (fator do shader): de miúda a média. */
const STAR_SIZE = { min: 0.6, max: 1.6 } as const;

/** Cor base das estrelas, um branco frio, e quanto da luz do quarto entra nela. */
const STAR_WHITE = "#f4f1ff";
const ROOM_LIGHT_SHARE = 0.3;

export interface StarField {
  /** x, y, z de cada ponto, no sistema do site. */
  positions: Float32Array;
  /** Tamanho relativo de cada ponto. */
  sizes: Float32Array;
  /** Fase da cintilação, de 0 a 1: cada estrela pisca no seu tempo. */
  phases: Float32Array;
}

/**
 * Os pontos das estrelas, determinísticos: a mesma `seed` dá os mesmos
 * números. A parede de fundo leva a parte proporcional à largura dela.
 */
export function starField(count: number = STAR_COUNT, seed: number = STAR_SEED): StarField {
  const random = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const backWidth = BACK_WALL_SPAN.max - BACK_WALL_SPAN.min;
  const backShare = backWidth / (backWidth + LEFT_WALL_SPAN.max - LEFT_WALL_SPAN.min);
  for (let index = 0; index < count; index += 1) {
    const onBack = random() < backShare;
    const along = random();
    const y = lerp(STAR_BAND.minY, STAR_BAND.maxY, random());
    const point: Vec3 = onBack
      ? [lerp(BACK_WALL_SPAN.min, BACK_WALL_SPAN.max, along), y, ROOM.backWallZ + WALL_GAP]
      : [ROOM.leftWallX + WALL_GAP, y, lerp(LEFT_WALL_SPAN.min, LEFT_WALL_SPAN.max, along)];
    positions.set(point, index * 3);
    // Mais estrelas miúdas que grandes, como num céu de verdade.
    sizes[index] = lerp(STAR_SIZE.min, STAR_SIZE.max, random() ** 2);
    phases[index] = random();
  }
  return { positions, sizes, phases };
}

/** A cena acende as estrelas: projetor desenhado, à noite, numa qualidade que as permite. */
export function showsStars(
  quality: Pick<QualitySettings, "stars">,
  lighting: LightingMode,
  projectorDrawn: boolean,
): boolean {
  return quality.stars && lighting === "night" && projectorDrawn;
}

/** A cor das estrelas: o branco frio, puxando para a luz do quarto quando a cena tem uma. */
export function starColor(roomLight: string | undefined): string {
  return roomLight === undefined ? STAR_WHITE : mixHex(STAR_WHITE, roomLight, ROOM_LIGHT_SHARE);
}

/**
 * A cintilação, que o shader das estrelas calcula por ponto: brilho
 * `base + depth * sin(tempo * (speed + phase * speedByPhase) + phase * 2π)`.
 * Entre 30% e 100%: nenhuma estrela apaga de todo. Devagar: uma volta leva
 * de 8 a 13 segundos, conforme a fase.
 */
export const TWINKLE = { base: 0.65, depth: 0.35, speed: 0.5, speedByPhase: 0.3 } as const;

/** O tempo que vai para a cintilação: parado no zero com `prefers-reduced-motion`. */
export function twinkleTime(elapsedSeconds: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : elapsedSeconds;
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** Gerador pseudoaleatório pequeno e rápido (mulberry32), de 0 a 1. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function mixHex(from: string, to: string, amount: number): string {
  const channel = (hex: string, index: number) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const mixed = [0, 1, 2].map((index) =>
    Math.round(lerp(channel(from, index), channel(to, index), amount))
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${mixed.join("")}`;
}
