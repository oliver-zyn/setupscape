/** O sistema pede menos movimento: as transições da cena viram troca direta. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
