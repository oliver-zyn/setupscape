import { MathUtils, Vector3 } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import type { InteriorSubject } from "./interior-camera";

/** De onde sai e para onde aponta o preenchimento do "Ver por dentro". */
export interface InteriorFillAim {
  source: Vec3;
  target: Vec3;
}

/*
 * O preenchimento do "Ver por dentro" vem do lado do vidro do gabinete (a -X
 * dele, que o espelhamento leva para +X), como a câmera (`interior-camera`),
 * mas mais da frente e de cima: as peças ganham volume e o reflexo não volta
 * direto para o olho. Aponta para o centro do gabinete, de perto, para quase
 * nada fora dele receber a luz.
 */

/** Quanto a luz vem da frente do gabinete e de cima, em radianos. */
const FILL_YAW = MathUtils.degToRad(40);
const FILL_PITCH = MathUtils.degToRad(35);
/** Distância até o centro, em vezes o maior lado do gabinete (altura ou profundidade). */
const FILL_DISTANCE = 1.4;
/** Do centro para a luz, no sistema do gabinete (vidro na -X, frente na +Z), unitário. */
const FILL_DIRECTION: Vec3 = [
  -Math.cos(FILL_YAW) * Math.cos(FILL_PITCH),
  Math.sin(FILL_PITCH),
  Math.sin(FILL_YAW) * Math.cos(FILL_PITCH),
];

const UP = new Vector3(0, 1, 0);

/** Um vetor do sistema do gabinete no mundo: espelhado e girado (sem a posição). */
function rotated(item: InteriorSubject, [x, y, z]: Vec3): Vector3 {
  return new Vector3(item.mirrorX ? -x : x, y, z).applyAxisAngle(UP, item.rotationY);
}

/** O preenchimento do "Ver por dentro" para o gabinete montado. */
export function interiorFillAim(item: InteriorSubject): InteriorFillAim {
  const [, height, depth] = item.size;
  const target = rotated(item, [0, height / 2, 0]).add(new Vector3(...item.position));
  const direction = rotated(item, FILL_DIRECTION);
  const source = target.clone().addScaledVector(direction, Math.max(height, depth) * FILL_DISTANCE);
  return { source: [source.x, source.y, source.z], target: [target.x, target.y, target.z] };
}

/**
 * Quanto a parte do gabinete mais perto do preenchimento recebe a mais que o
 * centro (a irradiância do estado de luz): a luz cai com o quadrado da
 * distância, e o canto da caixa do lado da luz fica bem mais perto dela. As
 * peças ficam dentro da caixa, então nada do gabinete recebe mais que isso.
 * Giro e espelhamento não mudam distâncias: a conta é no sistema dele.
 */
export function interiorFillPeakGain(item: InteriorSubject): number {
  const [width, height, depth] = item.size;
  const half = [width / 2, height / 2, depth / 2];
  const distance = Math.max(height, depth) * FILL_DISTANCE;
  const source = FILL_DIRECTION.map((component) => component * distance);
  const nearest = Math.hypot(
    ...source.map((component, axis) => component - MathUtils.clamp(component, -half[axis]!, half[axis]!)),
  );
  return (distance / nearest) ** 2;
}
