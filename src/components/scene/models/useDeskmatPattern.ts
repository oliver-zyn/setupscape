"use client";

import { useContext, useLayoutEffect } from "react";
import type { Object3D } from "three";
import type { DeskmatSurface } from "@/lib/scene/assembly-body";
import { applyDeskmatPattern, sharedDeskmatTextures } from "@/lib/scene/deskmat-texture";
import { WallpaperResolutionContext } from "./useScreenWallpaper";

/**
 * Põe o desenho na face de cima do tapete enquanto ele estiver escolhido: a
 * textura vem do cache (na resolução dos papéis de parede da qualidade) e
 * volta para ele ao trocar o desenho, a cor, o tamanho ou a qualidade, ou ao
 * sair da cena. `baseColor` é a cor do tapete quando a cena não diz uma (a
 * do GLB). Liso, nada.
 */
export function useDeskmatPattern(
  root: Object3D,
  surface: DeskmatSurface | undefined,
  baseColor: string,
  invalidate: () => void,
): void {
  const resolution = useContext(WallpaperResolutionContext);
  const theme = surface?.theme;
  const color = surface?.color ?? baseColor;
  const width = surface?.width;
  const depth = surface?.depth;
  useLayoutEffect(() => {
    if (theme === undefined || width === undefined || depth === undefined) {
      return;
    }
    const textures = sharedDeskmatTextures();
    const spec = { theme, color, width, depth };
    const texture = textures.acquire(spec, resolution);
    if (!texture) {
      return;
    }
    const restore = applyDeskmatPattern(root, texture);
    invalidate();
    return () => {
      restore();
      textures.release(spec, resolution);
      invalidate();
    };
  }, [root, theme, color, width, depth, resolution, invalidate]);
}
