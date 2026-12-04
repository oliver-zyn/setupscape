import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, Object3D } from "three";
import { describe, expect, it } from "vitest";
import { applyPanelPose } from "./instance";

/** Painel de 0,615 × 0,3607 com a borda de baixo a 0,105, como o `monitor_27_flat`, em duas malhas. */
function monitor(): { root: Object3D; panel: Group } {
  const root = new Group();
  const panel = new Group();
  panel.name = "monitor_27_flat_body";
  for (const material of [new MeshBasicMaterial(), new MeshBasicMaterial()]) {
    const geometry = new BoxGeometry(0.615, 0.3607, 0.02);
    geometry.translate(0, 0.105 + 0.3607 / 2, 0);
    panel.add(new Mesh(geometry, material));
  }
  root.add(panel);
  return { root, panel };
}

function boxOf(root: Object3D, scaleX: number, scaleY: number): Box3 {
  const holder = new Group();
  holder.scale.set(scaleX, scaleY, 1);
  holder.add(root);
  holder.updateMatrixWorld(true);
  return new Box3().setFromObject(root.getObjectByName("monitor_27_flat_body") as Object3D);
}

describe("applyPanelPose", () => {
  it.each([
    [1, 1],
    [0.89, 0.89],
    [1.16, 1.05],
  ])("em retrato (escala %s × %s), o painel fica de pé com a borda de baixo na mesma folga", (scaleX, scaleY) => {
    const { root } = monitor();
    applyPanelPose(root, "monitor_27_flat", true, scaleX, scaleY);
    const box = boxOf(root, scaleX, scaleY);
    expect(box.max.x - box.min.x).toBeCloseTo(0.3607 * scaleY, 6);
    expect(box.max.y - box.min.y).toBeCloseTo(0.615 * scaleX, 6);
    expect(box.min.y).toBeCloseTo(0.105 * scaleY, 6);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(0, 6);
  });

  it("volta à pose do GLB em paisagem", () => {
    const { root, panel } = monitor();
    applyPanelPose(root, "monitor_27_flat", true, 1, 1);
    applyPanelPose(root, "monitor_27_flat", false, 1, 1);
    expect(panel.position.toArray()).toEqual([0, 0, 0]);
    expect(panel.rotation.z).toBeCloseTo(0, 12);
    expect(panel.scale.toArray()).toEqual([1, 1, 1]);
  });

  it("sem o painel no modelo, não faz nada", () => {
    const root = new Group();
    expect(() => applyPanelPose(root, "outro", true, 1, 1)).not.toThrow();
  });
});

describe("applyPanelPose: o pé e chamadas repetidas", () => {
  /** O `monitor_27_flat` como no GLB: o painel e, ao lado dele, o `part_stand`. */
  function withStand(): { root: Object3D; stand: Mesh } {
    const { root } = monitor();
    const geometry = new BoxGeometry(0.2, 0.105, 0.19);
    geometry.translate(0, 0.105 / 2, 0);
    const stand = new Mesh(geometry, new MeshBasicMaterial());
    stand.name = "part_stand";
    root.add(stand);
    return { root, stand };
  }

  function worldBox(object: Object3D): number[] {
    object.updateMatrixWorld(true);
    const box = new Box3().setFromObject(object);
    return [...box.min.toArray(), ...box.max.toArray()].map((value) => Number(value.toFixed(9)));
  }

  it("em retrato, só o painel gira: o pé fica com a mesma pose e o mesmo volume", () => {
    const { root, stand } = withStand();
    const before = worldBox(stand);
    applyPanelPose(root, "monitor_27_flat", true, 1, 1);
    expect(stand.position.toArray()).toEqual([0, 0, 0]);
    expect(stand.quaternion.toArray()).toEqual([0, 0, 0, 1]);
    expect(stand.scale.toArray()).toEqual([1, 1, 1]);
    expect(worldBox(stand)).toEqual(before);
  });

  it("aplicar retrato duas vezes dá a mesma pose (a nova renderização não gira de novo)", () => {
    const { root } = monitor();
    applyPanelPose(root, "monitor_27_flat", true, 0.89, 0.89);
    const once = boxOf(root, 0.89, 0.89);
    const { root: other } = monitor();
    applyPanelPose(other, "monitor_27_flat", true, 0.89, 0.89);
    applyPanelPose(other, "monitor_27_flat", true, 0.89, 0.89);
    const twice = boxOf(other, 0.89, 0.89);
    expect(twice.min.toArray().map((v) => v.toFixed(9))).toEqual(once.min.toArray().map((v) => v.toFixed(9)));
    expect(twice.max.toArray().map((v) => v.toFixed(9))).toEqual(once.max.toArray().map((v) => v.toFixed(9)));
  });

  it("outra escala em retrato (outra peça do mesmo modelo) refaz a pose a partir do GLB", () => {
    const { root } = monitor();
    applyPanelPose(root, "monitor_27_flat", true, 1, 1);
    applyPanelPose(root, "monitor_27_flat", true, 1.16, 1.05);
    const box = boxOf(root, 1.16, 1.05);
    expect(box.max.x - box.min.x).toBeCloseTo(0.3607 * 1.05, 6);
    expect(box.max.y - box.min.y).toBeCloseTo(0.615 * 1.16, 6);
    expect(box.min.y).toBeCloseTo(0.105 * 1.05, 6);
  });
});
