import type { EditorPreset } from "@/lib/presets/schema";
import type { SceneStoreApi } from "./scene-store";

/** O que a região de status anuncia depois de aplicar um setup pronto. */
export function presetAppliedMessage(nome: string): string {
  return `${nome} aplicado.`;
}

/** Aplica um setup pronto, com a luz dele, e devolve o anúncio; cena inválida lança `SceneEditError` sem mudar nada. */
export function applyPreset(store: SceneStoreApi, preset: EditorPreset): string {
  store.getState().replaceScene({ ...preset.cena, luz: preset.luz });
  return presetAppliedMessage(preset.nome);
}
