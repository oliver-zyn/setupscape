"use client";

import { Bloom, EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import {
  BlendFunction,
  ToneMappingMode,
  type BloomEffect,
  type EffectComposer as EffectComposerImpl,
} from "postprocessing";
import { createContext, use, type RefObject } from "react";
import type { BloomSetting } from "@/lib/scene/lighting";
import type { ComposerSettings } from "@/lib/scene/quality";

/** O compositor de pós-processamento, quando há: a captura do card desenha por ele. */
export type ComposerRef = RefObject<EffectComposerImpl | null>;

/** O bloom, quando há: a luz ajusta a força e o limiar a cada quadro (dia ou noite). */
export type BloomRef = RefObject<BloomEffect | null>;

export const SceneComposerContext = createContext<ComposerRef | null>(null);

/** O compositor ativo da cena, ou null se a cena desenha direto. */
export function useSceneComposer(): ComposerRef | null {
  return use(SceneComposerContext);
}

/** Põe a força e o limiar do estado de luz no bloom, quando ele existe. */
export function applyBloom(bloom: BloomEffect | null, setting: BloomSetting): void {
  if (bloom) {
    bloom.intensity = setting.intensity;
    bloom.luminanceMaterial.threshold = setting.threshold;
  }
}

/** Sombra de canto escura e morna, no clima de diorama. */
const AO_COLOR = "#16111c";
/** Raio do halo, de 0 a 1: suave, sem espalhar pela cena. */
const BLOOM_RADIUS = 0.7;
/** Transição do limiar: o brilho entra aos poucos, sem borda dura. */
const BLOOM_SMOOTHING = 0.35;

interface SceneEffectsProps {
  /** Nulo deixa a cena sem pós-processamento: o canvas desenha e faz o tone mapping. */
  settings: ComposerSettings | null;
  composerRef: ComposerRef;
  bloomRef: BloomRef;
}

/**
 * Oclusão ambiente (N8AO em meia resolução, só no alto), bloom e o tone
 * mapping neutro no fim: o compositor desliga o do renderer. O bloom soma
 * (HDR) e só pega o que passa do limiar: a força e o limiar vêm do estado da
 * luz (`SceneLighting`), alto de dia (quase nada brilha) e baixo à noite (as
 * telas, o RGB e a lâmpada).
 */
export function SceneEffects({ settings, composerRef, bloomRef }: SceneEffectsProps) {
  if (!settings) {
    return null;
  }
  return (
    <EffectComposer ref={composerRef} multisampling={settings.multisampling}>
      {settings.ambientOcclusion && (
        <N8AO
          halfRes
          quality="medium"
          aoRadius={0.6}
          distanceFalloff={0.6}
          intensity={5}
          color={AO_COLOR}
        />
      )}
      <Bloom
        ref={bloomRef}
        mipmapBlur
        levels={settings.bloomLevels}
        radius={BLOOM_RADIUS}
        luminanceSmoothing={BLOOM_SMOOTHING}
        blendFunction={BlendFunction.ADD}
      />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
