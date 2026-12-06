import type { LightingMode } from "@/lib/scene/lighting";
import { PRESET_LIGHTING, type ResolvedPreset } from "@/lib/presets/schema";
import type { SceneStoreApi } from "./scene-store";

/** O que a região de status anuncia depois de aplicar um modelo. */
export function presetAppliedMessage(nome: string): string {
  return `Modelo ${nome} aplicado.`;
}

/**
 * Um clique em "Começar de um modelo": a cena inteira do modelo entra no
 * store (validada, com as peças no cache), a vista vai para o dia ou a noite
 * do modelo e volta o texto do anúncio. Cena inválida lança `SceneEditError`
 * antes de mexer na vista.
 */
export function applyPreset(
  store: SceneStoreApi,
  setLighting: (mode: LightingMode) => void,
  preset: ResolvedPreset,
): string {
  store.getState().replaceScene(preset.cena, preset.produtos);
  setLighting(PRESET_LIGHTING[preset.luz]);
  return presetAppliedMessage(preset.nome);
}
