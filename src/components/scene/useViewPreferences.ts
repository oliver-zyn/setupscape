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
 * Um valor do navegador que vai para o HTML do servidor: lá e na hidratação vale `serverValue`, e o do navegador
 * chega logo depois, sem erro de hidratação.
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

/** A dica da câmera ainda aparece: a pessoa nunca mexeu na câmera neste navegador (no servidor, não). */
export function useCameraHintShown(): boolean {
  return !useBrowserValue((state) => state.cameraHintSeen, true);
}

/** Este navegador já salvou um setup (no servidor, sim: a galeria só abre sozinha depois de conferir). */
export function useSetupSavedHere(): boolean {
  return useBrowserValue((state) => state.setupSaved, true);
}

export interface QualityChoice {
  preference: QualityPreference;
  /** O nível que o automático escolhe neste aparelho. */
  deviceLevel: QualityLevel;
  level: QualityLevel;
  /** Os efeitos falharam e a cena caiu para a Baixa. */
  effectsFailed: boolean;
}

/** A qualidade para a interface fora do canvas; só lê: quem aplica o nível é a cena (`useSceneQuality`). */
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
 * Na qualidade Baixa nada anima: zera os tokens de movimento no <html> (`disableMotion`) depois da hidratação e
 * antes de a cena carregar. Diz se o movimento está desligado.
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
