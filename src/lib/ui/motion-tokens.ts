/**
 * Os tokens de movimento do `globals.css` (`--dur-*`, `--ease-*`) lidos em
 * TS, para o que anda fora do CSS (a câmera da cena) andar junto com os
 * painéis. Com menos movimento, o CSS zera as durações e a leitura dá zero.
 */

/** Curva de 0 a 1 do tempo para o progresso. */
export type Easing = (progress: number) => number;

/** Duração CSS (`320ms`, `0.32s`, `0ms`) em milissegundos; null se não for uma. */
export function parseDurationMs(value: string): number | null {
  const match = /^\s*(\d*\.?\d+)(ms|s)\s*$/.exec(value);
  if (!match) {
    return null;
  }
  const amount = Number(match[1]);
  return match[2] === "s" ? amount * 1000 : amount;
}

/** `cubic-bezier(x1, y1, x2, y2)` do CSS como curva; null se não for uma. */
export function parseCubicBezier(value: string): Easing | null {
  const match = /^\s*cubic-bezier\(([^)]*)\)\s*$/.exec(value);
  const numbers = match?.[1]?.split(",").map((part) => Number(part.trim()));
  if (!numbers || numbers.length !== 4 || numbers.some((number) => !Number.isFinite(number))) {
    return null;
  }
  const [x1, y1, x2, y2] = numbers as [number, number, number, number];
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) {
    return null;
  }
  return cubicBezier(x1, y1, x2, y2);
}

/** Erro aceito no tempo da curva: bem abaixo de um pixel ou de um quadro. */
const EPSILON = 1e-6;
const NEWTON_STEPS = 8;
const BISECTION_STEPS = 40;

/**
 * A curva de Bézier cúbica do CSS, de (0, 0) a (1, 1): acha o parâmetro da
 * curva cujo x é o tempo (Newton e, se ele não convergir, bisseção) e devolve
 * o y dele. Começa em 0 e termina em 1 exatos.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing {
  const coordinate = (a: number, b: number, t: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  const slope = (a: number, b: number, t: number) =>
    3 * (1 - t) * (1 - t) * a + 6 * (1 - t) * t * (b - a) + 3 * t * t * (1 - b);

  function parameterFor(x: number): number {
    let t = x;
    for (let step = 0; step < NEWTON_STEPS; step += 1) {
      const error = coordinate(x1, x2, t) - x;
      if (Math.abs(error) < EPSILON) {
        return t;
      }
      const derivative = slope(x1, x2, t);
      if (Math.abs(derivative) < EPSILON) {
        break;
      }
      t -= error / derivative;
    }
    let low = 0;
    let high = 1;
    t = x;
    for (let step = 0; step < BISECTION_STEPS; step += 1) {
      const value = coordinate(x1, x2, t);
      if (Math.abs(value - x) < EPSILON) {
        break;
      }
      if (value < x) {
        low = t;
      } else {
        high = t;
      }
      t = (low + high) / 2;
    }
    return t;
  }

  return (progress) => {
    if (progress <= 0) {
      return 0;
    }
    if (progress >= 1) {
      return 1;
    }
    return coordinate(y1, y2, parameterFor(progress));
  };
}

/** Uma transição: quanto dura e com que curva. */
export interface MotionTiming {
  durationMs: number;
  ease: Easing;
}

/** O que a leitura usa do estilo calculado (`getComputedStyle`). */
export interface StyleSource {
  getPropertyValue(name: string): string;
}

/**
 * A duração e a curva de dois tokens; null quando a duração é zero (menos
 * movimento) ou algum token falta ou não se lê: a troca é direta.
 */
export function readMotionTiming(
  style: StyleSource,
  durationToken: string,
  easeToken: string,
): MotionTiming | null {
  const durationMs = parseDurationMs(style.getPropertyValue(durationToken));
  const ease = parseCubicBezier(style.getPropertyValue(easeToken));
  if (!durationMs || !ease) {
    return null;
  }
  return { durationMs, ease };
}
