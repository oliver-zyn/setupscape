import type { QualityLevel } from "@/lib/scene/quality";

/** A media query de quem pede menos movimento ao sistema. */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** O sistema pede menos movimento: as transições da cena viram troca direta. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/** Amortecimento da mola: abaixo de 1 passa um pouco do alvo e volta. */
const SPRING_DAMPING = 0.55;
/**
 * Quanto a oscilação já encolheu no fim (`e^-6`, 0,25%): o corte para 1 no
 * último quadro não aparece.
 */
const SPRING_DECAY = 6;
const SPRING_FREQUENCY = SPRING_DECAY / SPRING_DAMPING;
const SPRING_DAMPED_FREQUENCY = SPRING_FREQUENCY * Math.sqrt(1 - SPRING_DAMPING ** 2);

/**
 * Mola leve de 0 a 1, com `progress` de 0 (início) a 1 (fim da animação):
 * sai parada, passa uns 13% do alvo e assenta. Termina exatamente em 1.
 */
export function springStep(progress: number): number {
  if (progress <= 0) {
    return 0;
  }
  if (progress >= 1) {
    return 1;
  }
  const decay = Math.exp(-SPRING_DECAY * progress);
  const angle = SPRING_DAMPED_FREQUENCY * progress;
  return (
    1 -
    decay * (Math.cos(angle) + (SPRING_DECAY / SPRING_DAMPED_FREQUENCY) * Math.sin(angle))
  );
}

/** Começo e fim suaves, de 0 a 1, sem passar do alvo. */
export function easeInOut(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped * clamped * (3 - 2 * clamped);
}

export interface SceneChangeMotion {
  /**
   * A cena mudou desde a última montagem das peças: foi quem edita. Peça que
   * só terminou de chegar do catálogo (montagem inicial, setup salvo, link)
   * aparece no lugar.
   */
  sceneChanged: boolean;
  reducedMotion: boolean;
  /** No baixo, as peças trocam direto: cada quadro a menos conta no aparelho fraco. */
  quality: QualityLevel;
}

/** Se a mudança das peças anima (entrada, troca, saída e deslize) ou troca direto. */
export function shouldAnimateSceneChange({
  sceneChanged,
  reducedMotion,
  quality,
}: SceneChangeMotion): boolean {
  return sceneChanged && !reducedMotion && quality !== "low";
}
