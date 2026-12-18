import type { LightingMode } from "./lighting";
import type { Scene, SceneLight } from "./schema";

export const SCENE_LIGHTING: Readonly<Record<SceneLight, LightingMode>> = {
  dia: "day",
  noite: "night",
};

export const LIGHT_OF_LIGHTING: Readonly<Record<LightingMode, SceneLight>> = {
  day: "dia",
  night: "noite",
};

/** A luz em que a cena abre: a gravada no setup; sem o campo (setups antigos), a preferência de quem olha. */
export function sceneLighting(scene: Pick<Scene, "luz">, preference: LightingMode): LightingMode {
  return scene.luz === undefined ? preference : SCENE_LIGHTING[scene.luz];
}
