"use client";

import { EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode, type EffectComposer as EffectComposerImpl } from "postprocessing";
import { createContext, use, type RefObject } from "react";

/** O compositor de pós-processamento, quando há: a captura do card desenha por ele. */
export type ComposerRef = RefObject<EffectComposerImpl | null>;

export const SceneComposerContext = createContext<ComposerRef | null>(null);

/** O compositor ativo da cena, ou null se a cena desenha direto. */
export function useSceneComposer(): ComposerRef | null {
  return use(SceneComposerContext);
}

/** Antiserrilhado do compositor: o do canvas não vale com pós-processamento. */
const MULTISAMPLING = 4;
/** Sombra de canto escura e morna, no clima de diorama. */
const AO_COLOR = "#16111c";

interface SceneEffectsProps {
  /** Falso deixa a cena sem pós-processamento: o canvas desenha e faz o tone mapping. */
  ambientOcclusion: boolean;
  composerRef: ComposerRef;
}

/**
 * Oclusão ambiente (N8AO em meia resolução) com o tone mapping neutro no
 * fim: o compositor desliga o do renderer. Sem a oclusão, nada monta e o
 * canvas volta ao tone mapping próprio.
 */
export function SceneEffects({ ambientOcclusion, composerRef }: SceneEffectsProps) {
  if (!ambientOcclusion) {
    return null;
  }
  return (
    <EffectComposer ref={composerRef} multisampling={MULTISAMPLING}>
      <N8AO
        halfRes
        quality="medium"
        aoRadius={0.6}
        distanceFalloff={0.6}
        intensity={5}
        color={AO_COLOR}
      />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
