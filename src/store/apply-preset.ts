import type { EditorPreset } from "@/lib/presets/schema";
import type { SceneStoreApi } from "./scene-store";

/** O que a região de status anuncia depois de aplicar um setup pronto. */
export function presetAppliedMessage(nome: string): string {
  return `${nome} aplicado.`;
}

/**
 * Um clique num setup pronto: a cena inteira dele entra no store
 * (validada), com a luz dele (dia ou noite) gravada na cena, e volta o texto
 * do anúncio. Cena inválida lança `SceneEditError` sem mudar nada.
 */
export function applyPreset(store: SceneStoreApi, preset: EditorPreset): string {
  store.getState().replaceScene({ ...preset.cena, luz: preset.luz });
  return presetAppliedMessage(preset.nome);
}
