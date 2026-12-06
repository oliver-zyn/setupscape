"use client";

import { createContext, useContext, useLayoutEffect } from "react";
import type { Object3D } from "three";
import type { ScreenWallpaper } from "@/lib/scene/assembly-body";
import { QUALITY_SETTINGS } from "@/lib/scene/quality";
import { applyScreenWallpaper, sharedWallpaperTextures } from "@/lib/scene/screen-wallpaper";

/** Resolução da textura dos papéis de parede no nível de qualidade da cena. */
export const WallpaperResolutionContext = createContext<number>(
  QUALITY_SETTINGS.high.wallpaperResolution,
);

/**
 * Põe o papel na tela do modelo enquanto ele estiver escolhido: a textura
 * vem do cache (dividida entre telas iguais) e volta para ele ao trocar o
 * papel, a orientação ou a qualidade, ou ao sair da cena. Sem papel, nada.
 */
export function useScreenWallpaper(
  root: Object3D,
  wallpaper: ScreenWallpaper | undefined,
  portrait: boolean,
  invalidate: () => void,
): void {
  const resolution = useContext(WallpaperResolutionContext);
  const theme = wallpaper?.theme;
  const aspect = wallpaper?.aspect;
  useLayoutEffect(() => {
    if (theme === undefined || aspect === undefined) {
      return;
    }
    const textures = sharedWallpaperTextures();
    const spec = { theme, aspect, portrait };
    const texture = textures.acquire(spec, resolution);
    if (!texture) {
      return;
    }
    const restore = applyScreenWallpaper(root, texture);
    invalidate();
    return () => {
      restore();
      textures.release(spec, resolution);
      invalidate();
    };
  }, [root, theme, aspect, portrait, resolution, invalidate]);
}
