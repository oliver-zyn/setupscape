import { Vector2, type Camera, type Object3D, type PerspectiveCamera } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import { applyPose, poseForView, type CameraView } from "./camera";
import { framedPose, NO_FRAME_INSETS, type FrameInsets } from "./framing";

/**
 * `userData` dos objetos que só existem para editar (os discos dos
 * encaixes vazios): a captura os esconde e mostra de novo depois.
 */
export const HIDDEN_IN_SNAPSHOT = { hiddenInSnapshot: true } as const;

/** Objeto com `userData.snapshotVisible` (`applySnapshotVisibility`): na captura, essa visibilidade, não a da tela. */
function snapshotVisibility(object: Object3D): boolean | null {
  const visible: unknown = object.userData.snapshotVisible;
  return typeof visible === "boolean" ? visible : null;
}

/** O que a captura usa do `WebGLRenderer` (os testes passam um falso). */
export interface SnapshotRenderer {
  domElement: HTMLCanvasElement;
  getPixelRatio(): number;
  getSize(target: Vector2): Vector2;
  setPixelRatio(value: number): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  render(scene: Object3D, camera: Camera): void;
}

/** O que a captura usa do compositor de pós-processamento, quando há. */
export interface SnapshotComposer {
  setSize(width: number, height: number, updateStyle?: boolean): void;
  render(): void;
}

export interface SnapshotTarget {
  gl: SnapshotRenderer;
  scene: Object3D;
  camera: Camera;
  /**
   * Com pós-processamento, a cena é desenhada por ele, para o card sair com
   * a mesma luz, oclusão e tom da tela; sem ele, direto pelo renderer.
   */
  composer?: SnapshotComposer | null;
}

/** O que a captura enquadra (`framedPose`): sem isso, a vista como na tela. */
export interface SnapshotFraming {
  /** Os pontos das peças principais (`framingSubject`). */
  subject: readonly Vec3[];
  /** Faixas da imagem, em pixels, em que as peças não entram. */
  insets?: FrameInsets;
}

/**
 * Desenha a cena na vista dada em `width × height` pixels, já enquadrada para
 * esse formato (com `framing`, as peças principais inteiras na área útil; sem
 * ele, a vista centrada, sem o deslocamento que a tela usa para fugir dos
 * painéis), e entrega o canvas a `read` na mesma tarefa: com
 * `frameloop="demand"` e sem `preserveDrawingBuffer`, o quadro só pode ser
 * lido antes de o navegador mostrá-lo. Depois volta tamanho, densidade e
 * câmera (inclusive o deslocamento) como estavam e redesenha, para a tela não
 * piscar. Objetos marcados com `HIDDEN_IN_SNAPSHOT` (e o que está dentro
 * deles) ficam fora do quadro capturado; os com `snapshotVisible` ficam
 * como ela diz (a lateral do gabinete no "Ver por dentro"). O plano de
 * corte da frente da câmera também volta. Se algo lança, o erro original sobe
 * mesmo que o redesenho de volta também falhe.
 */
export function drawSnapshot<T>(
  { gl, scene, camera, composer = null }: SnapshotTarget,
  view: CameraView,
  width: number,
  height: number,
  read: (canvas: HTMLCanvasElement) => T,
  framing?: SnapshotFraming,
): T {
  if (!isPerspective(camera)) throw new Error("A cena ainda não tem a câmera fixa.");
  const pose = framing
    ? framedPose(view, framing.subject, width, height, framing.insets ?? NO_FRAME_INSETS)
    : poseForView(view, width / height);
  const pixelRatio = gl.getPixelRatio();
  const size = gl.getSize(new Vector2());
  const draw = () => {
    if (composer) {
      composer.render();
    } else {
      gl.render(scene, camera);
    }
  };
  const saved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    fov: camera.fov,
    near: camera.near,
    aspect: camera.aspect,
    view: camera.view?.enabled ? { ...camera.view } : null,
  };
  const hidden: Object3D[] = [];
  scene.traverseVisible((object) => {
    if (object.userData.hiddenInSnapshot === true) hidden.push(object);
  });
  const flipped: Object3D[] = [];
  scene.traverse((object) => {
    const visible = snapshotVisibility(object);
    if (visible !== null && visible !== object.visible) flipped.push(object);
  });
  try {
    for (const object of flipped) object.visible = !object.visible;
    for (const object of hidden) object.visible = false;
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    composer?.setSize(width, height, false);
    camera.aspect = width / height;
    applyPose(camera, pose);
    draw();
    return read(gl.domElement);
  } finally {
    for (const object of hidden) object.visible = true;
    for (const object of flipped) object.visible = !object.visible;
    gl.setSize(size.x, size.y, false);
    gl.setPixelRatio(pixelRatio);
    composer?.setSize(size.x, size.y, false);
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.near = saved.near;
    if (saved.view) {
      const { fullWidth, fullHeight, offsetX, offsetY, width: viewWidth, height: viewHeight } = saved.view;
      camera.setViewOffset(fullWidth, fullHeight, offsetX, offsetY, viewWidth, viewHeight);
    } else {
      // O enquadramento do card pode ter deslocado a imagem; a tela não tinha deslocamento.
      camera.clearViewOffset();
    }
    camera.aspect = saved.aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    try {
      draw();
    } catch (error) {
      // O próximo quadro pedido pela cena redesenha; o erro que importa é o de cima.
      console.error("Captura da cena: não deu para redesenhar a tela", error);
    }
  }
}

function isPerspective(camera: Camera): camera is PerspectiveCamera {
  return (camera as Partial<PerspectiveCamera>).isPerspectiveCamera === true;
}
