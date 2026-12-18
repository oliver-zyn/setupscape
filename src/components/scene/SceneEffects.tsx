"use client";

import { Bloom, EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import {
  BlendFunction,
  ToneMappingMode,
  type BloomEffect,
  type EffectComposer as EffectComposerImpl,
} from "postprocessing";
import { createContext, use, type RefObject } from "react";
import {
  DEFAULT_LIGHTING_MODE,
  LIGHTING_PRESETS,
  type BloomSetting,
  type OcclusionSetting,
} from "@/lib/scene/lighting";
import type { ComposerSettings } from "@/lib/scene/quality";

/** O compositor de pós-processamento, quando há: a captura do card desenha por ele. */
export type ComposerRef = RefObject<EffectComposerImpl | null>;

/** O bloom, quando há: a luz ajusta a força e o limiar a cada quadro (dia ou noite). */
type BloomRef = RefObject<BloomEffect | null>;

/** O passe do N8AO (o pacote não traz tipos): só o que a luz ajusta a cada quadro. */
export interface OcclusionPass {
  configuration: { aoRadius: number; intensity: number };
}

/** A oclusão ambiente, quando há (só na Alta): a luz ajusta o raio e a força (o "Ver por dentro"). */
type OcclusionRef = RefObject<OcclusionPass | null>;

export const SceneComposerContext = createContext<ComposerRef | null>(null);

/** O compositor ativo da cena, ou null se a cena desenha direto. */
export function useSceneComposer(): ComposerRef | null {
  return use(SceneComposerContext);
}

/** Põe a força, o limiar e a rampa do estado de luz no bloom, quando ele existe. */
export function applyBloom(bloom: BloomEffect | null, setting: BloomSetting): void {
  if (bloom) {
    bloom.intensity = setting.intensity;
    bloom.luminanceMaterial.threshold = setting.threshold;
    bloom.luminanceMaterial.smoothing = setting.smoothing;
  }
}

/** Põe o raio e a força do estado de luz na oclusão; o N8AO só recomeça o acúmulo quando o valor muda. */
export function applyOcclusion(pass: OcclusionPass | null, setting: OcclusionSetting): void {
  if (pass) {
    pass.configuration.aoRadius = setting.radius;
    pass.configuration.intensity = setting.intensity;
  }
}

/** Sombra de canto escura e morna, no clima de diorama. */
const AO_COLOR = "#16111c";
/** Quão rápido a oclusão some com a distância, em fração do raio. */
const AO_FALLOFF = 0.6;
/** Raio e força com que a oclusão nasce; o quadro da luz põe os do estado dela. */
const AO_START = LIGHTING_PRESETS[DEFAULT_LIGHTING_MODE].occlusion;
/** Raio do halo, de 0 a 1: suave, sem espalhar pela cena. */
const BLOOM_RADIUS = 0.7;

interface SceneEffectsProps {
  /** Nulo deixa a cena sem pós-processamento: o canvas desenha e faz o tone mapping. */
  settings: ComposerSettings | null;
  composerRef: ComposerRef;
  bloomRef: BloomRef;
  occlusionRef: OcclusionRef;
}

/**
 * Oclusão ambiente (N8AO em meia resolução, só no alto), bloom e o tone mapping neutro no fim (o compositor desliga
 * o do renderer). O bloom soma em HDR e só pega o que passa do limiar; força, limiar e oclusão vêm do estado da luz.
 */
export function SceneEffects({ settings, composerRef, bloomRef, occlusionRef }: SceneEffectsProps) {
  if (!settings) {
    return null;
  }
  return (
    <EffectComposer ref={composerRef} multisampling={settings.multisampling}>
      {settings.ambientOcclusion && (
        <N8AO
          ref={occlusionRef}
          halfRes
          quality="medium"
          aoRadius={AO_START.radius}
          distanceFalloff={AO_FALLOFF}
          intensity={AO_START.intensity}
          color={AO_COLOR}
        />
      )}
      <Bloom
        ref={bloomRef}
        mipmapBlur
        levels={settings.bloomLevels}
        radius={BLOOM_RADIUS}
        blendFunction={BlendFunction.ADD}
      />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
