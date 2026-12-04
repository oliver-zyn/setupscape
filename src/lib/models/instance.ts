import type { Color, Material, Mesh, Object3D } from "three";
import { PAINT_MATERIAL_NAME } from "./contract";

type ColoredMaterial = Material & { color: Color };

interface PaintMaterial {
  material: ColoredMaterial;
  /** Cor do GLB, para voltar a ela quando a cena não pede cor. */
  original: Color;
}

/** Uma cópia do modelo para uma posição da cena, com a própria pintura. */
export interface ModelInstance {
  root: Object3D;
  paints: readonly PaintMaterial[];
}

export interface CreateModelInstanceOptions {
  /** Falso para peças que só recebem sombra, como o quarto. */
  castShadow: boolean;
}

/**
 * Clona a cena do GLB para uma instância. Geometrias e materiais fixos são
 * compartilhados com o original; `paint_main` ganha uma cópia por instância,
 * para duas instâncias não dividirem a cor. Malha transparente (vidro) não
 * projeta nem recebe sombra; as opacas recebem e projetam, se pedido.
 */
export function createModelInstance(
  source: Object3D,
  { castShadow }: CreateModelInstanceOptions,
): ModelInstance {
  const root = source.clone(true);
  const copies = new Map<Material, ColoredMaterial>();
  const paints: PaintMaterial[] = [];

  function paintCopy(material: Material): Material {
    if (material.name !== PAINT_MATERIAL_NAME || !hasColor(material)) {
      return material;
    }
    let copy = copies.get(material);
    if (!copy) {
      copy = material.clone();
      copies.set(material, copy);
      paints.push({ material: copy, original: copy.color.clone() });
    }
    return copy;
  }

  root.traverse((object) => {
    if (!isMesh(object)) {
      return;
    }
    object.material = Array.isArray(object.material)
      ? object.material.map(paintCopy)
      : paintCopy(object.material);
    const opaque = !materialsOf(object).some((material) => material.transparent);
    object.castShadow = castShadow && opaque;
    object.receiveShadow = opaque;
  });

  return { root, paints };
}

/** Pinta o `paint_main` da instância; sem cor, volta à cor do GLB. */
export function applyPaintColor(
  instance: ModelInstance,
  color: string | undefined,
): void {
  for (const { material, original } of instance.paints) {
    if (color) {
      material.color.set(color);
    } else {
      material.color.copy(original);
    }
  }
}

/** Mostra ou esconde os objetos `part_*` pelo nome; nome ausente é ignorado. */
export function applyPartVisibility(
  root: Object3D,
  visibility: Readonly<Record<string, boolean>>,
): void {
  for (const [name, visible] of Object.entries(visibility)) {
    const part = root.getObjectByName(name);
    if (part) {
      part.visible = visible;
    }
  }
}

/** Libera só as cópias de `paint_main`: o resto é do cache do GLB. */
export function disposeModelInstance(instance: ModelInstance): void {
  for (const { material } of instance.paints) {
    material.dispose();
  }
}

function isMesh(object: Object3D): object is Mesh {
  return (object as Partial<Mesh>).isMesh === true;
}

function hasColor(material: Material): material is ColoredMaterial {
  return (material as Partial<ColoredMaterial>).color?.isColor === true;
}

function materialsOf(mesh: Mesh): readonly Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}
