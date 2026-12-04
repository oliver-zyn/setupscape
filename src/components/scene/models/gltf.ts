import { useGLTF } from "@react-three/drei";
import type { ModelEntry } from "@/lib/models/manifest";
import { modelUrl } from "@/lib/models/params";

/**
 * Decodificador Draco servido pelo próprio site (cópia de
 * `three/examples/jsm/libs/draco/gltf/`), sem CDN.
 */
export const DRACO_DECODER_PATH = "/draco/";

/** Carrega o GLB com Draco local; suspende até ele chegar. */
export function useModelGltf(url: string) {
  return useGLTF(url, DRACO_DECODER_PATH);
}

/**
 * Começa a baixar os GLBs dos modelos dados, que vão para o mesmo cache do
 * `useModelGltf`. Só o que está na cena: nunca o manifesto inteiro.
 */
export function preloadModels(models: readonly (ModelEntry | null)[]): void {
  for (const model of models) {
    if (model) {
      useGLTF.preload(modelUrl(model), DRACO_DECODER_PATH);
    }
  }
}

/**
 * Tira o GLB do cache, com o erro junto: a próxima montagem baixa de novo.
 * Sem isso, uma falha de rede passageira ficaria guardada para sempre.
 */
export function clearModelGltf(url: string): void {
  useGLTF.clear(url);
}
