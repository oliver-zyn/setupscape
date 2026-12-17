/*
 * Como a mão da pessoa vira movimento da câmera livre (`free-camera.ts`):
 * só números, sem o three. Arrastar gira como quem pega a cena (para a
 * direita, a cena vai para a direita); a roda e a pinça aproximam; as setas
 * giram e `+`/`-` aproximam e afastam.
 */

/** Até onde o ponteiro anda (px) num clique: além disso é arrasto, que gira e não seleciona. */
export const DRAG_THRESHOLD_PX = 5;

/** Os canvases em que o gesto de agora (do primeiro toque ao último) já girou ou aproximou a câmera. */
const movedByGesture = new WeakSet<object>();

/** Marca que o gesto no canvas mexeu na câmera; `false` no começo de um gesto novo. */
export function markGestureMove(canvas: object, moved: boolean): void {
  if (moved) movedByGesture.add(canvas);
  else movedByGesture.delete(canvas);
}

/**
 * O clique no fim do gesto não escolhe nada: o gesto mexeu na câmera (mesmo
 * que o ponteiro tenha voltado para perto de onde desceu) ou o ponteiro
 * andou além do limite do clique (`delta`, o do R3F).
 */
export function clickEndsGesture(canvas: object, delta: number): boolean {
  return delta > DRAG_THRESHOLD_PX || movedByGesture.has(canvas);
}

/** Quanto 1 px de arrasto gira, em radianos (azimute e elevação). */
export const DRAG_RADIANS = { yaw: 0.008, pitch: 0.006 } as const;

/** Passos do teclado: as setas giram (radianos), + e - aproximam e afastam (fator da distância). */
export const KEY_STEP = { yaw: 0.12, pitch: 0.1, zoom: 0.9 } as const;

/** O giro em radianos: no azimute e na elevação. */
export interface CameraTurn {
  yaw: number;
  pitch: number;
}

/**
 * O giro de um arrasto de `dx`, `dy` px: para a direita, a cena vai junto
 * (a câmera anda para a esquerda em volta do pivô); para baixo, a câmera sobe.
 */
export function dragTurn(dx: number, dy: number): CameraTurn {
  return { yaw: -dx * DRAG_RADIANS.yaw, pitch: dy * DRAG_RADIANS.pitch };
}

/** O que uma tecla faz com a câmera: girar, aproximar (fator < 1) ou afastar; `null` se nada. */
export type CameraKeyMove = { turn: CameraTurn } | { zoom: number };

/**
 * As setas giram como o arrasto na mesma direção (a esquerda traz a cena
 * para a esquerda), para cima e para baixo sobem e descem a câmera; `+` (ou
 * `=`, a mesma tecla sem Shift) aproxima e `-` afasta.
 */
export function cameraKeyMove(key: string): CameraKeyMove | null {
  switch (key) {
    case "ArrowLeft":
      return { turn: { yaw: KEY_STEP.yaw, pitch: 0 } };
    case "ArrowRight":
      return { turn: { yaw: -KEY_STEP.yaw, pitch: 0 } };
    case "ArrowUp":
      return { turn: { yaw: 0, pitch: KEY_STEP.pitch } };
    case "ArrowDown":
      return { turn: { yaw: 0, pitch: -KEY_STEP.pitch } };
    case "+":
    case "=":
      return { zoom: KEY_STEP.zoom };
    case "-":
      return { zoom: 1 / KEY_STEP.zoom };
    default:
      return null;
  }
}

/** Altura de uma linha e de uma página da roda (`deltaMode` 1 e 2), em px. */
const WHEEL_LINE_PX = 16;
const WHEEL_PAGE_PX = 400;
/** Um evento da roda anda no máximo isto (px): um salto grande não atravessa o zoom de uma vez. */
const WHEEL_MAX_PX = 200;
/** Fator por px da roda e da pinça do touchpad (que chega como roda com Ctrl, em passos menores). */
const WHEEL_RATE = 0.0015;
const TRACKPAD_PINCH_RATE = 0.01;

/** O fator da distância de um evento da roda: > 1 afasta (roda para baixo), < 1 aproxima. */
export function wheelZoom(deltaY: number, deltaMode = 0, pinch = false): number {
  const unit = deltaMode === 1 ? WHEEL_LINE_PX : deltaMode === 2 ? WHEEL_PAGE_PX : 1;
  const pixels = Math.max(-WHEEL_MAX_PX, Math.min(WHEEL_MAX_PX, deltaY * unit));
  return Math.exp(pixels * (pinch ? TRACKPAD_PINCH_RATE : WHEEL_RATE));
}

/** O fator da distância da pinça: os dedos se afastando aproximam. */
export function pinchZoom(previousSpread: number, spread: number): number {
  return spread > 0 && previousSpread > 0 ? previousSpread / spread : 1;
}
