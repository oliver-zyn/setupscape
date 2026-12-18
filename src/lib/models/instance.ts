import {
  Box3,
  Matrix4,
  MeshStandardMaterial,
  type Color,
  type Material,
  type Mesh,
  type Object3D,
  type Quaternion,
  type Vector3,
} from "three";
import { EMISSIVE_PREFIX } from "@/lib/scene/lighting";
import { PAINT_MATERIAL_NAME, type ModelCategory } from "./contract";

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
  /** Cópias clareadas dos materiais fixos escuros (`fixedLuminanceFloor`). */
  lifted: readonly Material[];
}

export interface CreateModelInstanceOptions {
  /** Falso para peças que só recebem sombra, como o quarto. */
  castShadow: boolean;
  /**
   * Luminância linear mínima dos materiais fixos opacos (nem `paint_main`,
   * que é a cor escolhida, nem `emissive_*`). Sem ela, ficam como no GLB.
   */
  fixedLuminanceFloor?: number;
}

/**
 * Piso de luminância dos materiais fixos, por categoria (`FIXED_LUMINANCE_FLOOR`).
 * Só a cadeira: o miolo do assento e do encosto, a malha, o estofado e as
 * rodas saem do GLB quase pretos (#0b0c0f e #1e1f24) e, de dia, viravam uma
 * silhueta. Com o piso, ficam num grafite (~#2a2c32), no mesmo tom.
 */
export const FIXED_LUMINANCE_FLOOR: Readonly<Partial<Record<ModelCategory, number>>> = {
  chair: 0.025,
};

/**
 * Clona a cena do GLB para uma instância. Geometrias e materiais fixos são
 * compartilhados com o original; `paint_main` ganha uma cópia por instância,
 * para duas instâncias não dividirem a cor, e o material fixo mais escuro que
 * `fixedLuminanceFloor` ganha uma cópia clareada. Malha transparente (vidro)
 * não projeta nem recebe sombra; as opacas recebem e projetam, se pedido.
 */
export function createModelInstance(
  source: Object3D,
  { castShadow, fixedLuminanceFloor = 0 }: CreateModelInstanceOptions,
): ModelInstance {
  const root = source.clone(true);
  const copies = new Map<Material, Material>();
  const paints: PaintMaterial[] = [];
  const lifted: Material[] = [];

  function instanceMaterial(material: Material): Material {
    let copy = copies.get(material);
    if (!copy) {
      copy = copyFor(material);
      copies.set(material, copy);
    }
    return copy;
  }

  function copyFor(material: Material): Material {
    if (!hasColor(material)) {
      return material;
    }
    if (material.name === PAINT_MATERIAL_NAME) {
      const paint = material.clone();
      paints.push({ material: paint, original: paint.color.clone() });
      return paint;
    }
    if (isLiftable(material, fixedLuminanceFloor)) {
      const fixed = material.clone();
      liftToLuminance(fixed.color, fixedLuminanceFloor);
      lifted.push(fixed);
      return fixed;
    }
    return material;
  }

  root.traverse((object) => {
    if (!isMesh(object)) {
      return;
    }
    object.material = Array.isArray(object.material)
      ? object.material.map(instanceMaterial)
      : instanceMaterial(object.material);
    const opaque = !materialsOf(object).some((material) => material.transparent);
    object.castShadow = castShadow && opaque;
    object.receiveShadow = opaque;
  });

  return { root, paints, lifted };
}

/** Material fixo, opaco, sem brilho próprio e mais escuro que o piso. */
function isLiftable(material: ColoredMaterial, floor: number): boolean {
  return (
    floor > 0 &&
    !material.transparent &&
    !material.name.startsWith(EMISSIVE_PREFIX) &&
    luminanceOf(material.color) < floor
  );
}

/** Luminância de uma cor linear (Rec. 709). */
function luminanceOf({ r, g, b }: Color): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Clareia a cor (linear) até a luminância `floor`, multiplicando os três
 * canais juntos para manter o tom; preto vira cinza. Cor já acima fica igual.
 * Com piso até 0,0722, nenhum canal passa de 1.
 */
export function liftToLuminance(color: Color, floor: number): void {
  const luminance = luminanceOf(color);
  if (luminance >= floor) {
    return;
  }
  if (luminance <= 0) {
    color.r = floor;
    color.g = floor;
    color.b = floor;
    return;
  }
  color.multiplyScalar(floor / luminance);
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

/**
 * Marca nos nós pelo nome a visibilidade que a captura da cena usa
 * (`userData.snapshotVisible`, lida por `drawSnapshot`): a lateral do
 * gabinete, que o "Ver por dentro" tira da tela mas o card mostra. Os nós
 * fora do mapa perdem a marca.
 */
export function applySnapshotVisibility(root: Object3D, visibility: Readonly<Record<string, boolean>>): void {
  root.traverse((node) => {
    const visible = visibility[node.name];
    if (visible === undefined) {
      delete node.userData.snapshotVisible;
    } else {
      node.userData.snapshotVisible = visible;
    }
  });
}

/**
 * Pose de um nó do GLB pelo nome: as juntas do braço do monitor. Só dados
 * (sem three.js), para a montagem da cena calcular e guardar.
 */
export interface JointPose {
  node: string;
  /** Translação no pai; sem ela, a do GLB. */
  position?: readonly [number, number, number];
  /** Giro em radianos em X, Y e Z, na ordem `order` do three.js. */
  rotation: readonly [number, number, number];
  order: "XYZ" | "YXZ";
}

/**
 * Posa os nós pelo nome (`JointPose`); nome ausente é ignorado. Cada pose
 * substitui a anterior do nó: a translação só muda quando vem na pose.
 */
export function applyJointPoses(root: Object3D, joints: readonly JointPose[]): void {
  for (const { node, position, rotation, order } of joints) {
    const object = root.getObjectByName(node);
    if (!object) {
      continue;
    }
    if (position) {
      object.position.set(...position);
    }
    object.rotation.set(rotation[0], rotation[1], rotation[2], order);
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

/** O material que acende com o RGB do PC (`emissive_rgb`, docs/MODELOS_3D.md). */
export const RGB_MATERIAL_NAME = "emissive_rgb";

/**
 * O RGB apagado de uma peça: plástico escuro fosco, sem brilho. O nome não
 * começa com `emissive_`, então a luz da cena não o acende.
 */
export const RGB_OFF_MATERIAL = new MeshStandardMaterial({ name: "rgb_off", color: 0x1a1b20, roughness: 0.6 });

const rgbMaterials = new WeakMap<Mesh, Material>();

/**
 * Apaga (ou volta a acender) o RGB da instância: as malhas do
 * `emissive_rgb` trocam de material pelo `RGB_OFF_MATERIAL`, compartilhado,
 * e voltam ao delas.
 */
export function applyRgbOff(root: Object3D, off: boolean): void {
  root.traverse((object) => {
    if (!isMesh(object) || Array.isArray(object.material)) {
      return;
    }
    const original = rgbMaterials.get(object);
    if (off && !original && object.material.name === RGB_MATERIAL_NAME) {
      rgbMaterials.set(object, object.material);
      object.material = RGB_OFF_MATERIAL;
    } else if (!off && original) {
      object.material = original;
      rgbMaterials.delete(object);
    }
  });
}

/** Ajuste de um nó pelo nome: a altura e o estiramento vertical (a descida dos cabos PCIe). */
export interface NodeAdjust {
  node: string;
  y?: number;
  scaleY?: number;
}

const restNodes = new WeakMap<Object3D, { y: number; scaleY: number }>();

/**
 * Ajusta os nós pelo nome (`NodeAdjust`); nome ausente é ignorado. O que o
 * ajuste não diz volta ao do GLB, guardado no primeiro ajuste.
 */
export function applyNodeAdjusts(root: Object3D, adjusts: readonly NodeAdjust[]): void {
  for (const { node, y, scaleY } of adjusts) {
    const object = root.getObjectByName(node);
    if (!object) {
      continue;
    }
    const rest = restNodes.get(object) ?? { y: object.position.y, scaleY: object.scale.y };
    restNodes.set(object, rest);
    object.position.y = y ?? rest.y;
    object.scale.y = scaleY ?? rest.scaleY;
  }
}

/** Libera só as cópias da instância (pintura e clareadas): o resto é do cache do GLB. */
export function disposeModelInstance(instance: ModelInstance): void {
  for (const { material } of instance.paints) {
    material.dispose();
  }
  for (const material of instance.lifted) {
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
