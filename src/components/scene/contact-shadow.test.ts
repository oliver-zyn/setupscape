import {
  BoxGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  Scene,
  WebGLRenderTarget,
  type Object3D,
} from "three";
import { describe, expect, it, vi } from "vitest";
import {
  ContactShadow,
  renderContactShadows,
  type ContactShadowOptions,
  type ContactShadowRenderer,
} from "./contact-shadow";
import { sceneSignature } from "@/lib/scene/scene-signature";

const OPTIONS: ContactShadowOptions = {
  position: [0, 0.75, 0],
  scale: [1.2, 0.6],
  resolution: 64,
  far: 0.35,
  blur: 1.6,
  opacity: 0.5,
  color: "#1b1824",
};

interface DrawCall {
  target: WebGLRenderTarget | null;
  root: Object3D;
  override: unknown;
  autoClear: boolean;
  /** Quais sombras estavam à mostra no desenho. */
  shadowsVisible: boolean[];
}

/** Renderer falso: anota cada desenho, com o alvo e o estado da cena. */
function recordingRenderer(shadows: () => readonly ContactShadow[]) {
  const calls: DrawCall[] = [];
  let target: WebGLRenderTarget | null = null;
  const gl: ContactShadowRenderer = {
    autoClear: false,
    getRenderTarget: () => target,
    setRenderTarget: (next: WebGLRenderTarget | null) => {
      target = next;
    },
    render: (root: Object3D) => {
      calls.push({
        target,
        root,
        override: (root as Scene).overrideMaterial,
        autoClear: gl.autoClear,
        shadowsVisible: shadows().map((shadow) => shadow.object.visible),
      });
    },
  };
  return { gl, calls };
}

interface Disposable {
  addEventListener(type: "dispose", listener: () => void): void;
}

/**
 * Escuta o evento `dispose` da geometria e dos materiais do grupo da sombra.
 * A textura do plano é a do alvo de desenho: sai com ele.
 */
function disposeSpies(shadow: ContactShadow) {
  const resources = new Set<Disposable>();
  shadow.object.traverse((object) => {
    const mesh = object as Partial<Mesh>;
    if (mesh.geometry) resources.add(mesh.geometry);
    if (mesh.material && !Array.isArray(mesh.material)) resources.add(mesh.material);
  });
  const disposed = new Set<Disposable>();
  for (const resource of resources) {
    resource.addEventListener("dispose", () => disposed.add(resource));
  }
  return { resources, disposed };
}

describe("sombra de contato", () => {
  it("desenha a profundidade e borra duas vezes, nos próprios alvos", () => {
    const scene = new Scene();
    const shadow = new ContactShadow(OPTIONS);
    scene.add(shadow.object);
    const { gl, calls } = recordingRenderer(() => [shadow]);

    renderContactShadows(gl, scene, [shadow]);

    // Profundidade da cena e, em cada desfoque, horizontal e vertical.
    expect(calls).toHaveLength(5);
    expect(calls[0]?.root).toBe(scene);
    expect(calls[0]?.override).toBeDefined();
    expect(calls[0]?.target).toBeInstanceOf(WebGLRenderTarget);
    expect(calls.slice(1).every((call) => call.root !== scene)).toBe(true);
    expect(calls.every((call) => call.autoClear)).toBe(true);
  });

  it("esconde todas as sombras enquanto desenha, para uma não marcar na outra", () => {
    const scene = new Scene();
    const floor = new ContactShadow(OPTIONS);
    const desk = new ContactShadow({ ...OPTIONS, position: [0, 0.002, 0] });
    scene.add(floor.object, desk.object);
    const { gl, calls } = recordingRenderer(() => [floor, desk]);

    renderContactShadows(gl, scene, [floor, desk]);

    expect(calls).toHaveLength(10);
    expect(calls.every((call) => call.shadowsVisible.every((visible) => !visible))).toBe(true);
    expect(floor.object.visible && desk.object.visible).toBe(true);
  });

  it("devolve o renderer e a cena como estavam, mesmo se o desenho lançar", () => {
    const scene = new Scene();
    const background = new Color("#f4f4f2");
    scene.background = background;
    const shadow = new ContactShadow(OPTIONS);
    const previousTarget = new WebGLRenderTarget(8, 8);
    const { gl } = recordingRenderer(() => [shadow]);
    gl.setRenderTarget(previousTarget);
    gl.render = () => {
      throw new Error("contexto perdido");
    };

    expect(() => renderContactShadows(gl, scene, [shadow])).toThrow("contexto perdido");
    expect(scene.background).toBe(background);
    expect(scene.overrideMaterial).toBeNull();
    expect(gl.getRenderTarget()).toBe(previousTarget);
    expect(gl.autoClear).toBe(false);
    expect(shadow.object.visible).toBe(true);
  });

  it("dispose libera os alvos de desenho, a geometria e os materiais", () => {
    const shadow = new ContactShadow(OPTIONS);
    const scene = new Scene();
    scene.add(shadow.object, new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    const { gl, calls } = recordingRenderer(() => [shadow]);
    renderContactShadows(gl, scene, [shadow]);
    const targets = new Set(calls.map((call) => call.target).filter((target) => target !== null));
    expect(targets.size).toBe(2);

    const { resources, disposed } = disposeSpies(shadow);
    const disposedTargets = new Set<unknown>();
    for (const target of targets) {
      target.addEventListener("dispose", () => disposedTargets.add(target));
    }
    const depthMaterial = calls[0]?.override as Disposable;
    const depthDispose = vi.fn();
    depthMaterial.addEventListener("dispose", depthDispose);

    shadow.dispose();

    expect(disposedTargets.size).toBe(2);
    // Geometria, material do plano e o desfoque que ficou no plano do desfoque.
    expect(resources.size).toBe(3);
    expect(disposed.size).toBe(resources.size);
    expect(depthDispose).toHaveBeenCalledOnce();
  });

  it("trocar de qualidade várias vezes não deixa alvos vivos", () => {
    const alive = new Set<WebGLRenderTarget>();
    for (let round = 0; round < 5; round++) {
      const shadow = new ContactShadow({ ...OPTIONS, resolution: round % 2 ? 128 : 256 });
      const scene = new Scene();
      scene.add(shadow.object);
      const { gl, calls } = recordingRenderer(() => [shadow]);
      renderContactShadows(gl, scene, [shadow]);
      for (const call of calls) {
        const target = call.target;
        if (target && !alive.has(target)) {
          alive.add(target);
          target.addEventListener("dispose", () => alive.delete(target));
        }
      }
      shadow.dispose();
    }
    expect(alive.size).toBe(0);
  });
});

describe("sombra de contato entre trocas de qualidade", () => {
  /** Tudo o que um desenho mandou para a GPU: alvos, geometrias e materiais usados. */
  function drawAndCollect(shadow: ContactShadow, scene: Scene) {
    const { gl } = recordingRenderer(() => [shadow]);
    const used = new Set<Disposable>();
    const record = gl.render.bind(gl);
    gl.render = (root: Object3D, camera) => {
      const target = gl.getRenderTarget();
      if (target) used.add(target);
      const material = root === scene ? scene.overrideMaterial : (root as Mesh).material;
      if (material && !Array.isArray(material)) used.add(material);
      const geometry = (root as Partial<Mesh>).geometry;
      if (geometry) used.add(geometry);
      record(root, camera);
    };
    renderContactShadows(gl, scene, [shadow]);
    for (const resource of disposeSpies(shadow).resources) used.add(resource);
    return used;
  }

  it("5 trocas seguidas liberam alvos, geometria e os quatro materiais de cada sombra", () => {
    const alive = new Set<Disposable>();
    let perShadow = 0;
    for (let round = 0; round < 5; round++) {
      const scene = new Scene();
      const shadow = new ContactShadow({ ...OPTIONS, resolution: [256, 128, 64][round % 3] ?? 64 });
      scene.add(shadow.object, new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
      const used = drawAndCollect(shadow, scene);
      perShadow = used.size;
      for (const resource of used) {
        alive.add(resource);
        resource.addEventListener("dispose", () => alive.delete(resource));
      }
      shadow.dispose();
      expect(alive.size, `troca ${round + 1}`).toBe(0);
    }
    // 2 alvos, 1 geometria, material do plano, profundidade e os 2 desfoques.
    expect(perShadow).toBe(7);
  });

  it("desenhar as sombras não muda a assinatura da cena (não redesenha em laço)", () => {
    const scene = new Scene();
    const floor = new ContactShadow(OPTIONS);
    const desk = new ContactShadow({ ...OPTIONS, position: [0, 0.754, 0] });
    scene.add(floor.object, desk.object, new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    const before = sceneSignature(scene);
    const { gl } = recordingRenderer(() => [floor, desk]);
    renderContactShadows(gl, scene, [floor, desk]);
    expect(sceneSignature(scene)).toBe(before);
    renderContactShadows(gl, scene, [floor, desk]);
    expect(sceneSignature(scene)).toBe(before);
  });

  it("devolve o material de substituição que a cena já tinha", () => {
    const scene = new Scene();
    const previous = new MeshStandardMaterial();
    scene.overrideMaterial = previous;
    const shadow = new ContactShadow(OPTIONS);
    scene.add(shadow.object);
    const { gl, calls } = recordingRenderer(() => [shadow]);
    renderContactShadows(gl, scene, [shadow]);
    expect(calls[0]?.override).not.toBe(previous);
    expect(scene.overrideMaterial).toBe(previous);
  });

  it("sem sombras (nível baixo), não desenha nada nem mexe no renderer", () => {
    const scene = new Scene();
    const background = new Color("#101014");
    scene.background = background;
    const { gl, calls } = recordingRenderer(() => []);
    renderContactShadows(gl, scene, []);
    expect(calls).toHaveLength(0);
    expect(gl.autoClear).toBe(false);
    expect(scene.background).toBe(background);
  });
});
