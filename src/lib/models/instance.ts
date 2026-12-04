import { Box3, Matrix4, type Color, type Material, type Mesh, type Object3D, type Quaternion, type Vector3 } from "three";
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

/** A pose do painel no GLB, guardada antes do primeiro retrato. */
interface NodePose {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
}

const landscapePoses = new WeakMap<Object3D, NodePose>();

/**
 * Monitor em retrato: a malha do painel (`<id>_body`) gira 90° em volta do
 * eixo da tela (Z), no centro dela, e sobe até a borda de baixo ficar na
 * mesma folga de paisagem sobre o pé, que não muda. O grupo escala depois
 * do giro (`scaleX`, `scaleY`): o painel compensa a troca de eixos para sair
 * com a largura da paisagem na vertical. Em paisagem, volta à pose do GLB
 * (no contrato, sem transformação: a malha já está no lugar).
 */
export function applyPanelPose(
  root: Object3D,
  modelId: string,
  portrait: boolean,
  scaleX: number,
  scaleY: number,
): void {
  const panel = root.getObjectByName(`${modelId}_body`);
  if (!panel) {
    return;
  }
  const saved = landscapePoses.get(panel);
  if (!portrait) {
    if (saved) {
      panel.position.copy(saved.position);
      panel.quaternion.copy(saved.quaternion);
      panel.scale.copy(saved.scale);
    }
    return;
  }
  const landscape = saved ?? {
    position: panel.position.clone(),
    quaternion: panel.quaternion.clone(),
    scale: panel.scale.clone(),
  };
  landscapePoses.set(panel, landscape);
  const box = localBox(panel);
  if (box.isEmpty()) {
    return;
  }
  const width = box.max.x - box.min.x;
  const centerX = (box.min.x + box.max.x) / 2;
  const centerY = (box.min.y + box.max.y) / 2;
  const stretch = scaleX / scaleY;
  panel.rotation.set(0, 0, Math.PI / 2);
  panel.scale.set(stretch, 1 / stretch, 1);
  panel.position.set(
    centerX + centerY / stretch,
    box.min.y + (stretch * width) / 2 - stretch * centerX,
    landscape.position.z,
  );
}

/**
 * A caixa das malhas do nó no sistema dele, sem a pose do próprio nó: com
 * mais de um material, o GLTFLoader faz do nó um grupo com uma malha por
 * material.
 */
function localBox(node: Object3D): Box3 {
  const box = new Box3();
  node.traverse((object) => {
    if (!isMesh(object)) {
      return;
    }
    const { geometry } = object;
    if (!geometry.boundingBox) {
      geometry.computeBoundingBox();
    }
    if (!geometry.boundingBox) {
      return;
    }
    const toNode = new Matrix4();
    for (let current: Object3D | null = object; current && current !== node; current = current.parent) {
      current.updateMatrix();
      toNode.premultiply(current.matrix);
    }
    box.union(geometry.boundingBox.clone().applyMatrix4(toNode));
  });
  return box;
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
