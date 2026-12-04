import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
} from "three";
import { describe, expect, it } from "vitest";
import { sceneSignature } from "./scene-signature";

function sceneWithBox() {
  const root = new Group();
  const item = new Group();
  const box = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial());
  item.add(box);
  root.add(item);
  return { root, item, box };
}

describe("assinatura da cena para as sombras", () => {
  it("a mesma cena dá o mesmo número", () => {
    const { root } = sceneWithBox();
    expect(sceneSignature(root)).toBe(sceneSignature(root));
  });

  it("muda quando uma peça se mexe, gira ou muda de escala, mesmo dentro de um grupo", () => {
    const { root, item, box } = sceneWithBox();
    const before = sceneSignature(root);
    item.position.y = 0.05;
    const moved = sceneSignature(root);
    expect(moved).not.toBe(before);
    box.rotation.y = 0.3;
    const turned = sceneSignature(root);
    expect(turned).not.toBe(moved);
    item.scale.setScalar(0.5);
    expect(sceneSignature(root)).not.toBe(turned);
  });

  it("muda quando uma peça entra, sai ou some", () => {
    const { root, item } = sceneWithBox();
    const before = sceneSignature(root);
    const loaded = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    item.add(loaded);
    const withModel = sceneSignature(root);
    expect(withModel).not.toBe(before);
    loaded.visible = false;
    expect(sceneSignature(root)).toBe(before);
    item.remove(loaded);
    expect(sceneSignature(root)).toBe(before);
    item.visible = false;
    expect(sceneSignature(root)).not.toBe(before);
  });

  it("muda quando uma malha troca de geometria sem se mexer (a caixa genérica)", () => {
    const { root, box } = sceneWithBox();
    const before = sceneSignature(root);
    box.geometry = new BoxGeometry(0.4, 0.1, 0.2);
    expect(sceneSignature(root)).not.toBe(before);
  });

  it("não muda quando a câmera da cena desliza para outra vista", () => {
    const { root } = sceneWithBox();
    const camera = new PerspectiveCamera();
    root.add(camera);
    const before = sceneSignature(root);
    camera.position.set(1, 2, 3);
    camera.lookAt(0, 0, 0);
    expect(sceneSignature(root)).toBe(before);
  });

  it("não muda com a cor, o brilho ou mexidas abaixo de um décimo de milímetro", () => {
    const { root, item, box } = sceneWithBox();
    const before = sceneSignature(root);
    const material = box.material;
    material.color.set("#ff0000");
    material.emissiveIntensity = 3;
    item.position.x = 0.00001;
    expect(sceneSignature(root)).toBe(before);
  });
});

describe("assinatura da cena: o que fica de fora", () => {
  it("mexer, girar ou escalar uma peça escondida não muda", () => {
    const { root, item } = sceneWithBox();
    const hidden = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    hidden.visible = false;
    item.add(hidden);
    const before = sceneSignature(root);
    hidden.position.set(0.4, 0.2, -0.1);
    hidden.rotation.z = 1;
    hidden.scale.setScalar(3);
    expect(sceneSignature(root)).toBe(before);
  });

  it("peça dentro de um grupo escondido também não conta", () => {
    const { root, item, box } = sceneWithBox();
    item.visible = false;
    const before = sceneSignature(root);
    box.position.x = 0.3;
    expect(sceneSignature(root)).toBe(before);
    item.visible = true;
    expect(sceneSignature(root)).not.toBe(before);
  });

  it("nenhuma câmera conta: nem a ortográfica nem a de perspectiva, nem o zoom", () => {
    const { root } = sceneWithBox();
    const perspective = new PerspectiveCamera(50);
    const orthographic = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    root.add(perspective, orthographic);
    const before = sceneSignature(root);
    perspective.position.set(-2, 1.4, 2.5);
    perspective.rotation.set(-0.3, 0.6, 0);
    perspective.zoom = 2;
    perspective.fov = 30;
    orthographic.position.set(0, 3, 0);
    orthographic.scale.setScalar(2);
    expect(sceneSignature(root)).toBe(before);
  });

  it("a câmera entrar ou sair da cena não muda", () => {
    const { root } = sceneWithBox();
    const before = sceneSignature(root);
    const camera = new PerspectiveCamera();
    root.add(camera);
    expect(sceneSignature(root)).toBe(before);
    root.remove(camera);
    expect(sceneSignature(root)).toBe(before);
  });

  it("trocar uma peça por outra no mesmo lugar muda (o modelo carregou)", () => {
    const { root, item, box } = sceneWithBox();
    const before = sceneSignature(root);
    item.remove(box);
    item.add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial()));
    expect(sceneSignature(root)).not.toBe(before);
  });

  it("mexida acima de um décimo de milímetro já conta", () => {
    const { root, item } = sceneWithBox();
    const before = sceneSignature(root);
    item.position.z = 0.0002;
    expect(sceneSignature(root)).not.toBe(before);
  });

  it("voltar a peça para onde estava devolve a mesma assinatura", () => {
    const { root, item } = sceneWithBox();
    const before = sceneSignature(root);
    item.position.set(0.25, 0, 0.1);
    expect(sceneSignature(root)).not.toBe(before);
    item.position.set(0, 0, 0);
    expect(sceneSignature(root)).toBe(before);
  });

  it("devolve sempre um inteiro sem sinal de 32 bits", () => {
    const { root, item } = sceneWithBox();
    for (const x of [0, -5, 1e6, -1e6, 0.123456]) {
      item.position.x = x;
      const signature = sceneSignature(root);
      expect(Number.isInteger(signature)).toBe(true);
      expect(signature).toBeGreaterThanOrEqual(0);
      expect(signature).toBeLessThan(2 ** 32);
    }
  });
});
