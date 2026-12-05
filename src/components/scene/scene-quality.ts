"use client";

import { useEffect } from "react";
import { deviceQualityLevel } from "@/lib/scene/device-profile";
import {
  QUALITY_SETTINGS,
  resolveQualityLevel,
  type QualityLevel,
  type QualityPreference,
  type QualitySettings,
} from "@/lib/scene/quality";
import { useViewStore } from "@/store/view-store";

export interface SceneQuality {
  /** O que a pessoa escolheu no seletor. */
  preference: QualityPreference;
  /** O nível que o automático escolhe para este aparelho. */
  deviceLevel: QualityLevel;
  /** O nível que vale agora. */
  level: QualityLevel;
  settings: QualitySettings;
  /** Os efeitos falharam e a cena caiu para o baixo. */
  effectsFailed: boolean;
}

/**
 * A qualidade da cena: a preferência guardada, o nível do aparelho e a queda
 * para o baixo depois de uma falha. No baixo, tira também o vidro fosco do
 * site inteiro (`disableGlass` no `<html>`), enquanto a cena está na página.
 */
export function useSceneQuality(): SceneQuality {
  const preference = useViewStore((state) => state.quality);
  const effectsFailed = useViewStore((state) => state.effectsFailed);
  const deviceLevel = deviceQualityLevel();
  const level = resolveQualityLevel(preference, deviceLevel, effectsFailed);
  const settings = QUALITY_SETTINGS[level];

  useEffect(() => {
    if (settings.glass) {
      return;
    }
    return disableGlass(document.documentElement.style);
  }, [settings.glass]);

  return { preference, deviceLevel, level, settings, effectsFailed };
}

type InlineStyle = Pick<CSSStyleDeclaration, "setProperty" | "removeProperty">;

/** Os dois vidros do site: o dos painéis e o mais denso, do seletor e da gaveta. */
const GLASS_COLORS = ["--color-glass", "--color-glass-strong"] as const;

/**
 * Tira o vidro fosco do site como o `globals.css` faz sem `backdrop-filter`:
 * sem desfoque e os dois vidros na superfície lisa (translúcido sem desfoque,
 * o texto dos painéis perderia contraste sobre a cena). Devolve a função que
 * desfaz.
 */
export function disableGlass(style: InlineStyle): () => void {
  style.setProperty("--glass-filter", "none");
  for (const name of GLASS_COLORS) {
    style.setProperty(name, "var(--color-raised)");
  }
  return () => {
    style.removeProperty("--glass-filter");
    for (const name of GLASS_COLORS) {
      style.removeProperty(name);
    }
  };
}

/**
 * Os tokens de movimento que o `globals.css` zera com menos movimento: as
 * durações (o pulso do carregamento junto) e os deslocamentos.
 */
const MOTION_TOKENS = {
  "--dur-fast": "0ms",
  "--dur-base": "0ms",
  "--dur-panel": "0ms",
  "--dur-accent": "0ms",
  "--dur-pulse": "0ms",
  "--shift": "0px",
  "--motion-fast": "0ms",
  "--motion-base": "0ms",
} as const;

/**
 * Tira o movimento do site como o `globals.css` faz com menos movimento:
 * painéis, gaveta e seletor aparecem e somem sem transição, a troca de cor
 * da zona é imediata e o pulso do carregamento fica parado. A câmera, que lê
 * a duração dos painéis do <html>, recentra direto. Devolve a função que desfaz.
 */
export function disableMotion(style: InlineStyle): () => void {
  for (const [name, value] of Object.entries(MOTION_TOKENS)) {
    style.setProperty(name, value);
  }
  return () => {
    for (const name of Object.keys(MOTION_TOKENS)) {
      style.removeProperty(name);
    }
  };
}

/**
 * Depois de uma falha da cena ao montar, cai para o baixo (sem compositor).
 * Diz se mudou algo: se a cena já estava no baixo, não há para onde cair.
 */
export function fallBackToLowQuality(): boolean {
  const { quality, effectsFailed, markEffectsFailed } = useViewStore.getState();
  if (resolveQualityLevel(quality, deviceQualityLevel(), effectsFailed) === "low") {
    return false;
  }
  markEffectsFailed();
  return true;
}
