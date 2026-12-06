import {
  BufferAttribute,
  CanvasTexture,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
  type Texture,
} from "three";
import {
  deskmatCacheKey,
  deskmatTextureSize,
  drawDeskmatPattern,
  type DeskmatPatternSpec,
  type PatternPaint2D,
} from "./deskmat-pattern";
import { browserCanvas } from "./screen-wallpaper";

/**
 * O desenho do tapete na cena: a textura desenhada pelo `deskmat-pattern`
 * (com cache por tema, cor, medidas e resolução, e descarte quando ninguém
 * mais usa) e a troca do `paint_main` do tapete por uma cópia branca com o
 * desenho no `map`. O GLB não tem UV: a face de cima ganha a UV plana em x e
 * z; as laterais e a face de baixo caem no canto, na borda da cor do tapete.
 * Não é emissivo.
 */

export interface PatternCanvas {
  image: HTMLCanvasElement | OffscreenCanvas;
  context: PatternPaint2D;
}

/** Cria o canvas da textura; `null` sem canvas (no servidor). */
export type PatternCanvasFactory = (width: number, height: number) => PatternCanvas | null;

export interface DeskmatTextureCache {
  /** A textura do desenho (nova ou a do cache), contando mais um uso; `null` sem canvas. */
  acquire(spec: DeskmatPatternSpec, resolution: number): Texture | null;
  /** Um uso a menos; sem nenhum, a textura é descartada. */
  release(spec: DeskmatPatternSpec, resolution: number): void;
  /** Quantas texturas estão vivas. */
  readonly size: number;
}

/** Nitidez do desenho visto de lado (a câmera olha o tampo bem inclinada). */
const ANISOTROPY = 4;

export function createDeskmatTextureCache(
  makeCanvas: PatternCanvasFactory = browserCanvas,
): DeskmatTextureCache {
  const entries = new Map<string, { texture: Texture; users: number }>();
  return {
    acquire(spec, resolution) {
      const key = deskmatCacheKey(spec, resolution);
      const cached = entries.get(key);
      if (cached) {
        cached.users += 1;
        return cached.texture;
      }
      const { width, height } = deskmatTextureSize(spec.width, spec.depth, resolution);
      const canvas = makeCanvas(width, height);
      if (!canvas) {
        return null;
      }
      drawDeskmatPattern(canvas.context, spec, width, height);
      const texture = new CanvasTexture(canvas.image);
      texture.name = `deskmat_${spec.theme}`;
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = ANISOTROPY;
      entries.set(key, { texture, users: 1 });
      return texture;
    },
    release(spec, resolution) {
      const key = deskmatCacheKey(spec, resolution);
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

let shared: DeskmatTextureCache | null = null;

/** O cache de todos os tapetes da página. */
export function sharedDeskmatTextures(): DeskmatTextureCache {
  shared ??= createDeskmatTextureCache();
  return shared;
}

/** Normal com y acima disso é da face de cima. */
const TOP_NORMAL_Y = 0.5;

/**
 * UV plana da face de cima, pela caixa da malha em x e z (u da esquerda para
 * a direita, v = 1 na borda de trás, o alto da imagem). Vértice que não olha
 * para cima (laterais, face de baixo) vai para o canto (0, 0), na borda da
 * cor do tapete. Malha que já tem UV fica como está.
 */
export function ensureTopPlanarUv(geometry: BufferGeometry): void {
  if (geometry.hasAttribute("uv")) {
    return;
  }
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  if (!box || !position) {
    return;
  }
  const width = box.max.x - box.min.x;
  const depth = box.max.z - box.min.z;
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const onTop = !normal || normal.getY(index) > TOP_NORMAL_Y;
    if (!onTop) continue;
    uv[index * 2] = width > 0 ? (position.getX(index) - box.min.x) / width : 0.5;
    uv[index * 2 + 1] = depth > 0 ? 1 - (position.getZ(index) - box.min.z) / depth : 0.5;
  }
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
}

const PAINT_MATERIAL = "paint_main";

interface MappedMaterial extends Material {
  map: Texture | null;
  color: { set(color: string): unknown };
}

function isPaintMaterial(material: Material): material is MappedMaterial {
  return material.name === PAINT_MATERIAL && "map" in material && "color" in material;
}

function isMesh(object: Object3D): object is Mesh {
  return (object as Partial<Mesh>).isMesh === true;
}

/**
 * Troca o `paint_main` das malhas de `root` por uma cópia branca com o
 * desenho no `map` (a textura já tem a cor do tapete) e devolve a função que
 * põe os materiais de volta e descarta as cópias.
 */
export function applyDeskmatPattern(root: Object3D, texture: Texture): () => void {
  const swaps: { mesh: Mesh; original: Material | Material[] }[] = [];
  const copies = new Map<Material, Material>();

  function copyOf(material: Material): Material {
    if (!isPaintMaterial(material)) {
      return material;
    }
    let copy = copies.get(material);
    if (!copy) {
      const clone = material.clone() as MappedMaterial;
      clone.color.set("#ffffff");
      clone.map = texture;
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
    if (!materials.some(isPaintMaterial)) {
      return;
    }
    ensureTopPlanarUv(object.geometry);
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
