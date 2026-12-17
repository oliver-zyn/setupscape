"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { deviceQualityLevel } from "@/lib/scene/device-profile";
import { DEFAULT_LIGHTING_MODE, type LightingMode } from "@/lib/scene/lighting-mode";
import {
  DEFAULT_QUALITY_PREFERENCE,
  resolveQualityLevel,
  type QualityLevel,
  type QualityPreference,
} from "@/lib/scene/quality";
import { useViewStore, type ViewState } from "@/store/view-store";
import { disableMotion } from "./scene-quality";

/** O que `deviceQualityLevel` dá no servidor, onde não há aparelho para medir. */
const SERVER_DEVICE_LEVEL: QualityLevel = "medium";

/**
 * Um valor do navegador (preferência guardada, aparelho) que vai para o HTML
 * do servidor. O servidor não sabe o que o navegador guardou: lá e na
 * hidratação vale `serverValue`, e o valor do navegador chega logo depois,
 * sem erro de hidratação. Atualiza com o store das preferências.
 */
function useBrowserValue<T>(read: (state: ViewState) => T, serverValue: T): T {
  return useSyncExternalStore(
    useViewStore.subscribe,
    () => read(useViewStore.getState()),
    () => serverValue,
  );
}

/** Dia ou noite, para os controles que estão no HTML do servidor (painel, cabeçalho). */
export function useLightingPreference(): LightingMode {
  return useBrowserValue((state) => state.lighting, DEFAULT_LIGHTING_MODE);
}

/**
 * A dica da câmera ("Arraste para girar") ainda aparece: a pessoa nunca
 * mexeu na câmera neste navegador. No servidor e na hidratação, não (sem
 * piscar para quem já viu).
 */
export function useCameraHintShown(): boolean {
  return !useBrowserValue((state) => state.cameraHintSeen, true);
}

export interface QualityChoice {
  /** O que a pessoa escolheu. */
  preference: QualityPreference;
  /** O nível que o automático escolhe neste aparelho. */
  deviceLevel: QualityLevel;
  /** O nível que vale agora. */
  level: QualityLevel;
  /** Os efeitos falharam e a cena caiu para a Baixa. */
  effectsFailed: boolean;
}

/**
 * A qualidade da cena para a interface fora do canvas (o painel da cena, a
 * casca). Só lê: quem aplica o nível (e tira o vidro na Baixa) é a cena, com
 * `useSceneQuality`.
 */
export function useQualityChoice(): QualityChoice {
  const preference = useBrowserValue((state) => state.quality, DEFAULT_QUALITY_PREFERENCE);
  const effectsFailed = useBrowserValue((state) => state.effectsFailed, false);
  const deviceLevel = useBrowserValue(deviceQualityLevel, SERVER_DEVICE_LEVEL);
  return {
    preference,
    deviceLevel,
    level: resolveQualityLevel(preference, deviceLevel, effectsFailed),
    effectsFailed,
  };
}

/**
 * Na qualidade Baixa nada anima: a casca chama este hook, que zera os tokens
 * de movimento no <html> pelo mesmo caminho do vidro (`disableMotion`, como
 * `disableGlass`), já depois da hidratação, antes de a cena carregar (o pulso
 * do carregamento também para). Diz se o movimento está desligado.
 */
export function useQualityMotion(): boolean {
  const direct = useQualityChoice().level === "low";

  useLayoutEffect(() => {
    if (!direct) {
      return;
    }
    return disableMotion(document.documentElement.style);
  }, [direct]);

  return direct;
}
