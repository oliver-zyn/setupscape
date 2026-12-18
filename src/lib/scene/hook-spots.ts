import { ROOM, type SlotAnchor } from "./anchors";
import { toNanometer, type TopRect } from "./desks";
import { nearestFree, POSTER_GAP, wallSpot, type WallRect } from "./extra-layout";
import type { SubjectBox } from "./framing-subject";

/**
 * Onde fica o que pende de um prego (`prego`, o apanhador de sonhos), por
 * funções puras: na parede de fundo, pelo mesmo empacotamento dos pôsteres,
 * mas na altura própria; sem lugar lá, na parede da esquerda, longe da
 * janela (docs/MODELOS_3D.md, "Quarto vestido e apoio de pulso").
 */

/** Altura do prego (a origem do modelo): tudo pende abaixo dela. */
export const HOOK_HEIGHT = 1.8;
/** Na parede de fundo, a procura começa à direita do tampo (x = 0,95 na `desk_120`, como na prévia de contexto). */
const HOOK_FROM_TOP_EDGE = 0.35;
/** Até onde, à direita do tampo, o prego ainda vai na parede de fundo. */
const HOOK_REACH = 0.6;
/** Folga até a parede da esquerda, como a dos pôsteres. */
const SIDE_WALL_GAP = 0.05;
/** Na parede da esquerda, o trecho longe da janela (z), com a procura a partir do meio. */
export const LEFT_WALL_HOOK_SPAN = { min: 0.15, max: 0.85 } as const;
/** Giro na parede da esquerda: a frente do modelo (+Z) vira para +X. */
export const LEFT_WALL_ROTATION_Y = Math.PI / 2;

/** A caixa da peça pendurada em volta do prego: largura, a borda de baixo (y < 0) e a de cima. */
export interface HookExtent {
  width: number;
  bottom: number;
  top: number;
}

/**
 * Na parede de fundo, o prego mais perto da direita do tampo, sem cobrir as
 * peças, a prateleira, o painel, os brilhos e os pôsteres (`obstacles`, vistos
 * de frente): o ponto do prego no plano da parede, ou `null`.
 */
export function backWallHook(
  { width, bottom, top }: HookExtent,
  obstacles: readonly WallRect[],
  deskTop: TopRect,
): SlotAnchor | null {
  const range = { min: ROOM.leftWallX + SIDE_WALL_GAP, max: deskTop.maxX + HOOK_REACH };
  const x = wallSpot(width, top - bottom, HOOK_HEIGHT + bottom, deskTop.maxX + HOOK_FROM_TOP_EDGE, range, obstacles);
  return x === null ? null : { position: [x, HOOK_HEIGHT, ROOM.backWallZ], rotationY: 0, surface: "wall" };
}

/**
 * Na parede da esquerda, girado para a frente dela, no trecho longe da
 * janela, sem encostar no que já está junto dela (`near`, caixas no mundo):
 * a partir do meio do trecho, para a frente e depois para trás; `null` sem
 * lugar.
 */
export function leftWallHook({ width, bottom, top }: HookExtent, near: readonly SubjectBox[]): SlotAnchor | null {
  const minY = HOOK_HEIGHT + bottom;
  const maxY = HOOK_HEIGHT + top;
  const blocked = near
    .filter(
      (box) =>
        box.min[0] < ROOM.leftWallX + SIDE_WALL_GAP &&
        box.min[1] < maxY + POSTER_GAP &&
        box.max[1] > minY - POSTER_GAP,
    )
    .map((box) => ({ min: box.min[2] - POSTER_GAP, max: box.max[2] + POSTER_GAP }));
  const span = [LEFT_WALL_HOOK_SPAN];
  const from = (LEFT_WALL_HOOK_SPAN.min + LEFT_WALL_HOOK_SPAN.max) / 2;
  const z = nearestFree(width, from, 1, span, blocked) ?? nearestFree(width, from, -1, span, blocked);
  return z === null
    ? null
    : { position: [ROOM.leftWallX, HOOK_HEIGHT, toNanometer(z)], rotationY: LEFT_WALL_ROTATION_Y, surface: "wall" };
}
