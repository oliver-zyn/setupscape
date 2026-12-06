import {
  CanvasTexture,
  SRGBColorSpace,
  type Material,
  type Mesh,
  type Object3D,
  type Texture,
} from "three";
import { ensurePlanarUv } from "./screen-glow";
import {
  drawWallpaper,
  wallpaperCacheKey,
  wallpaperTextureSize,
  type Paint2D,
  type WallpaperSpec,
} from "./wallpaper";

/**
 * O papel de parede na cena: a textura desenhada pelo `wallpaper` (com cache
 * por tema, proporção, orientação e resolução, e descarte quando ninguém
 * mais usa) e a troca do material da tela do monitor por uma cópia própria
 * com o papel no `emissiveMap`. O material `emissive_screen` do GLB é o
 * mesmo em todo monitor; a cópia deixa cada tela com o seu papel.
 */

/** Um canvas pronto para o desenho: a imagem que vira textura e o contexto dela. */
export interface WallpaperCanvas {
  image: HTMLCanvasElement | OffscreenCanvas;
  context: Paint2D;
}

/** Cria o canvas da textura; `null` sem canvas (no servidor). */
export type WallpaperCanvasFactory = (width: number, height: number) => WallpaperCanvas | null;

export interface WallpaperTextureCache {
  /** A textura do papel (nova ou a do cache), contando mais um uso; `null` sem canvas. */
  acquire(spec: WallpaperSpec, resolution: number): Texture | null;
  /** Um uso a menos; sem nenhum, a textura é descartada. */
  release(spec: WallpaperSpec, resolution: number): void;
  /** Quantas texturas estão vivas. */
  readonly size: number;
}

export function createWallpaperTextureCache(
  makeCanvas: WallpaperCanvasFactory = browserCanvas,
): WallpaperTextureCache {
  const entries = new Map<string, { texture: Texture; users: number }>();
  return {
    acquire(spec, resolution) {
      const key = wallpaperCacheKey(spec, resolution);
      const cached = entries.get(key);
      if (cached) {
        cached.users += 1;
        return cached.texture;
      }
      const { width, height } = wallpaperTextureSize(spec.aspect, resolution);
      const canvas = makeCanvas(width, height);
      if (!canvas) {
        return null;
      }
      drawWallpaper(canvas.context, spec, width, height);
      const texture = new CanvasTexture(canvas.image);
      texture.name = `wallpaper_${spec.theme}`;
      texture.colorSpace = SRGBColorSpace;
      entries.set(key, { texture, users: 1 });
      return texture;
    },
    release(spec, resolution) {
      const key = wallpaperCacheKey(spec, resolution);
      const entry = entries.get(key);
      if (!entry) {
        return;
      }
      entry.users -= 1;
      if (entry.users <= 0) {
        entry.texture.dispose();
        entries.delete(key);
      }
    },
    get size() {
      return entries.size;
    },
  };
}

/** Um canvas do navegador com o contexto 2D completo; `null` no servidor (o desenho do tapete também usa). */
export function browserCanvas(
  width: number,
  height: number,
): { image: HTMLCanvasElement; context: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  return context ? { image: canvas, context } : null;
}

let shared: WallpaperTextureCache | null = null;

/** O cache de todas as telas da página. */
export function sharedWallpaperTextures(): WallpaperTextureCache {
  shared ??= createWallpaperTextureCache();
  return shared;
}

const SCREEN_MATERIAL = "emissive_screen";

/** As cópias do material da tela com papel: a luz as acende em branco e não põe a área de trabalho nelas. */
const wallpaperMaterials = new WeakSet<Material>();

export function isWallpaperMaterial(material: Material): boolean {
  return wallpaperMaterials.has(material);
}

interface EmissiveMapMaterial extends Material {
  emissiveMap: Texture | null;
}

function isScreenMaterial(material: Material): material is EmissiveMapMaterial {
  return material.name === SCREEN_MATERIAL && "emissiveMap" in material;
}

function isMesh(object: Object3D): object is Mesh {
  return (object as Partial<Mesh>).isMesh === true;
}

/**
 * Troca o material da tela das malhas de `root` por uma cópia com o papel no
 * `emissiveMap` (a malha ganha a UV plana, a mesma da área de trabalho) e
 * devolve a função que põe os materiais de volta e descarta as cópias.
 */
export function applyScreenWallpaper(root: Object3D, texture: Texture): () => void {
  const swaps: { mesh: Mesh; original: Material | Material[] }[] = [];
  const copies = new Map<Material, Material>();

  function copyOf(material: Material): Material {
    if (!isScreenMaterial(material)) {
      return material;
    }
    let copy = copies.get(material);
    if (!copy) {
      const clone = material.clone() as EmissiveMapMaterial;
      clone.emissiveMap = texture;
      wallpaperMaterials.add(clone);
      copies.set(material, clone);
      copy = clone;
    }
    return copy;
  }

  root.traverse((object) => {
    if (!isMesh(object)) {
      return;
    }
    const original = object.material;
    const materials = Array.isArray(original) ? original : [original];
    if (!materials.some(isScreenMaterial)) {
      return;
    }
    ensurePlanarUv(object.geometry);
    object.material = Array.isArray(original) ? original.map(copyOf) : copyOf(original);
    swaps.push({ mesh: object, original });
  });

  return () => {
    for (const { mesh, original } of swaps) {
      mesh.material = original;
    }
    for (const copy of copies.values()) {
      copy.dispose();
    }
  };
}
