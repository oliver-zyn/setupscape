import type { LightingMode } from "./lighting";
import type { Scene, SceneLight } from "./schema";

/** A luz da cena (`LightingMode`) de cada valor do campo `luz`. */
export const SCENE_LIGHTING: Readonly<Record<SceneLight, LightingMode>> = {
  dia: "day",
  noite: "night",
};

/** O valor do campo `luz` para cada luz da cena. */
export const LIGHT_OF_LIGHTING: Readonly<Record<LightingMode, SceneLight>> = {
  day: "dia",
  night: "noite",
};

/**
 * A luz em que a cena abre: a gravada no setup; sem o campo (setups de
 * antes dele), a preferência de quem olha, como sempre foi.
 */
export function sceneLighting(scene: Pick<Scene, "luz">, preference: LightingMode): LightingMode {
  return scene.luz === undefined ? preference : SCENE_LIGHTING[scene.luz];
}
