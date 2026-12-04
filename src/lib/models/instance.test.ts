import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from "three";
import { describe, expect, it, vi } from "vitest";
import {
  applyPaintColor,
  applyPartVisibility,
  createModelInstance,
  disposeModelInstance,
} from "./instance";

const GLB_PAINT = "#101114";

/** Cena parecida com a do `pc_case_mid`: corpo, tampa, vidro e interior. */
function caseScene() {
  const geometry = new BoxGeometry();
  const paint = new MeshStandardMaterial({ name: "paint_main", color: GLB_PAINT });
  const interior = new MeshStandardMaterial({ name: "pc_case_mid_interior" });
  const glass = new MeshStandardMaterial({
    name: "pc_case_mid_glass",
    transparent: true,
    opacity: 0.3,
  });

  const body = new Group();
  body.name = "pc_case_mid_body";
  body.add(new Mesh(geometry, paint), new Mesh(geometry, interior));
  const side = new Mesh(geometry, paint);
  side.name = "part_side_panel";
  const glassPanel = new Mesh(geometry, glass);
  glassPanel.name = "part_glass_panel";

  const scene = new Group();
  scene.add(body, side, glassPanel);
  return { scene, geometry, paint, interior };
}

function meshes(root: Object3D): Mesh[] {
  const found: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) {
      found.push(object);
    }
  });
  return found;
}

function materialNamed(root: Object3D, name: string): Material[] {
  return meshes(root)
    .map((mesh) => mesh.material as Material)
    .filter((material) => material.name === name);
}

function paintOf(root: Object3D): MeshStandardMaterial {
  const [paint] = materialNamed(root, "paint_main");
  if (!(paint instanceof MeshStandardMaterial)) {
    throw new Error("modelo sem paint_main");
  }
  return paint;
}

function hex(color: Color): string {
  return `#${color.getHexString()}`;
}

describe("createModelInstance", () => {
  it("clona a cena sem tocar no original", () => {
    const { scene } = caseScene();
    const { root } = createModelInstance(scene, { castShadow: true });
    expect(root).not.toBe(scene);
    expect(meshes(root)).toHaveLength(4);
    expect(scene.getObjectByName("part_side_panel")?.castShadow).toBe(false);
  });

  it("compartilha geometria e materiais fixos com o GLB", () => {
    const { scene, geometry, interior } = caseScene();
    const { root } = createModelInstance(scene, { castShadow: true });
    expect(meshes(root).every((mesh) => mesh.geometry === geometry)).toBe(true);
    expect(materialNamed(root, "pc_case_mid_interior")).toEqual([interior]);
  });

  it("dá a cada instância a própria cópia de paint_main", () => {
    const { scene, paint } = caseScene();
    const first = createModelInstance(scene, { castShadow: true });
    const second = createModelInstance(scene, { castShadow: true });
    const firstPaints = materialNamed(first.root, "paint_main");

    expect(firstPaints).toHaveLength(2);
    expect(new Set(firstPaints).size).toBe(1);
    expect(firstPaints[0]).not.toBe(paint);
    expect(paintOf(second.root)).not.toBe(firstPaints[0]);
    expect(first.paints).toHaveLength(1);
  });

  it("clona paint_main dentro de listas de materiais", () => {
    const paint = new MeshStandardMaterial({ name: "paint_main" });
    const screen = new MeshStandardMaterial({ name: "screen" });
    const scene = new Group().add(new Mesh(new BoxGeometry(), [paint, screen]));
    const { root, paints } = createModelInstance(scene, { castShadow: true });
    const [mesh] = meshes(root);
    const [copy, sharedScreen] = mesh?.material as Material[];

    expect(copy).not.toBe(paint);
    expect(sharedScreen).toBe(screen);
    expect(paints.map((entry) => entry.material)).toEqual([copy]);
  });

  it("ignora paint_main sem cor", () => {
    const paint = new MeshBasicMaterial({ name: "paint_main" });
    Object.assign(paint, { color: undefined });
    const scene = new Group().add(new Mesh(new BoxGeometry(), paint));
    expect(createModelInstance(scene, { castShadow: true }).paints).toEqual([]);
  });

  it("tira as sombras do vidro e deixa as malhas opacas com sombra", () => {
    const { scene } = caseScene();
    const { root } = createModelInstance(scene, { castShadow: true });
    const glass = root.getObjectByName("part_glass_panel");
    const side = root.getObjectByName("part_side_panel");

    expect(glass).toMatchObject({ castShadow: false, receiveShadow: false });
    expect(side).toMatchObject({ castShadow: true, receiveShadow: true });
  });

  it("tira a sombra da malha que tem vidro numa lista de materiais", () => {
    const opaque = new MeshStandardMaterial({ name: "frame" });
    const glass = new MeshStandardMaterial({ name: "glass", transparent: true });
    const scene = new Group().add(new Mesh(new BoxGeometry(), [opaque, glass]));
    const [mesh] = meshes(createModelInstance(scene, { castShadow: true }).root);
    expect(mesh).toMatchObject({ castShadow: false, receiveShadow: false });
  });

  it("só recebe sombra quando castShadow é falso", () => {
    const { scene } = caseScene();
    const { root } = createModelInstance(scene, { castShadow: false });
    const opaque = meshes(root).filter((mesh) => mesh.name !== "part_glass_panel");
    expect(opaque.every((mesh) => !mesh.castShadow && mesh.receiveShadow)).toBe(true);
  });
});

describe("applyPaintColor", () => {
  it("pinta uma instância sem mudar a outra nem o GLB", () => {
    const { scene, paint } = caseScene();
    const first = createModelInstance(scene, { castShadow: true });
    const second = createModelInstance(scene, { castShadow: true });

    applyPaintColor(first, "#ff0000");

    expect(hex(paintOf(first.root).color)).toBe("#ff0000");
    expect(hex(paintOf(second.root).color)).toBe(GLB_PAINT);
    expect(hex(paint.color)).toBe(GLB_PAINT);
  });

  it("volta à cor do GLB sem cor", () => {
    const { scene } = caseScene();
    const instance = createModelInstance(scene, { castShadow: true });
    applyPaintColor(instance, "#00ff00");
    applyPaintColor(instance, undefined);
    expect(hex(paintOf(instance.root).color)).toBe(GLB_PAINT);
  });

  it("trata cor vazia como sem cor", () => {
    const { scene } = caseScene();
    const instance = createModelInstance(scene, { castShadow: true });
    applyPaintColor(instance, "#00ff00");
    applyPaintColor(instance, "");
    expect(hex(paintOf(instance.root).color)).toBe(GLB_PAINT);
  });

  it("mantém cores diferentes em duas instâncias ao mesmo tempo", () => {
    const { scene } = caseScene();
    const first = createModelInstance(scene, { castShadow: true });
    const second = createModelInstance(scene, { castShadow: true });

    applyPaintColor(first, "#ff0000");
    applyPaintColor(second, "#0000ff");
    expect(hex(paintOf(first.root).color)).toBe("#ff0000");
    expect(hex(paintOf(second.root).color)).toBe("#0000ff");

    applyPaintColor(first, undefined);
    expect(hex(paintOf(first.root).color)).toBe(GLB_PAINT);
    expect(hex(paintOf(second.root).color)).toBe("#0000ff");
  });

  it("pinta todas as malhas de paint_main da instância", () => {
    const { scene } = caseScene();
    const instance = createModelInstance(scene, { castShadow: true });
    applyPaintColor(instance, "#123456");
    const paints = materialNamed(instance.root, "paint_main") as MeshStandardMaterial[];
    expect(paints.map((material) => hex(material.color))).toEqual([
      "#123456",
      "#123456",
    ]);
  });

  it("não mexe nos materiais que não são paint_main", () => {
    const { scene, interior } = caseScene();
    const before = hex(interior.color);
    const instance = createModelInstance(scene, { castShadow: true });
    applyPaintColor(instance, "#ff00ff");

    const [glass] = materialNamed(instance.root, "pc_case_mid_glass");
    expect(hex(interior.color)).toBe(before);
    expect(glass).toBeInstanceOf(MeshStandardMaterial);
    expect(hex((glass as MeshStandardMaterial).color)).toBe("#ffffff");
  });

  it("não faz nada em modelo sem paint_main", () => {
    const fixed = new MeshStandardMaterial({ name: "poster", color: "#abcdef" });
    const scene = new Group().add(new Mesh(new BoxGeometry(), fixed));
    const instance = createModelInstance(scene, { castShadow: true });
    expect(() => applyPaintColor(instance, "#ff0000")).not.toThrow();
    expect(hex(fixed.color)).toBe("#abcdef");
  });
});

describe("applyPartVisibility", () => {
  it("mostra e esconde as partes pelo nome", () => {
    const { scene } = caseScene();
    const { root } = createModelInstance(scene, { castShadow: true });

    applyPartVisibility(root, { part_side_panel: false, part_glass_panel: true });
    expect(root.getObjectByName("part_side_panel")?.visible).toBe(false);
    expect(root.getObjectByName("part_glass_panel")?.visible).toBe(true);

    applyPartVisibility(root, { part_side_panel: true });
    expect(root.getObjectByName("part_side_panel")?.visible).toBe(true);
  });

  it("ignora nomes que o modelo não tem", () => {
    const { scene } = caseScene();
    const { root } = createModelInstance(scene, { castShadow: true });
    expect(() => applyPartVisibility(root, { part_stand: false })).not.toThrow();
    expect(meshes(root).every((mesh) => mesh.visible)).toBe(true);
  });
});

describe("disposeModelInstance", () => {
  it("libera só as cópias de paint_main", () => {
    const { scene, paint, interior } = caseScene();
    const instance = createModelInstance(scene, { castShadow: true });
    const [copy] = instance.paints.map((entry) => entry.material);
    const disposed = vi.fn();
    copy?.addEventListener("dispose", disposed);
    paint.addEventListener("dispose", disposed);
    interior.addEventListener("dispose", disposed);

    disposeModelInstance(instance);

    expect(disposed).toHaveBeenCalledTimes(1);
  });

  it("não libera a geometria compartilhada nem a pintura de outra instância", () => {
    const { scene, geometry } = caseScene();
    const first = createModelInstance(scene, { castShadow: true });
    const second = createModelInstance(scene, { castShadow: true });
    const geometryDisposed = vi.fn();
    const secondDisposed = vi.fn();
    geometry.addEventListener("dispose", geometryDisposed);
    paintOf(second.root).addEventListener("dispose", secondDisposed);

    disposeModelInstance(first);

    expect(geometryDisposed).not.toHaveBeenCalled();
    expect(secondDisposed).not.toHaveBeenCalled();
  });
});
