import { Vector2, type Camera, type Object3D, type PerspectiveCamera } from "three";
import { applyPose, CAMERA_VIEWS, poseForView, type CameraViewId } from "./camera";

/** O que a captura usa do `WebGLRenderer` (os testes passam um falso). */
export interface SnapshotRenderer {
  domElement: HTMLCanvasElement;
  getPixelRatio(): number;
  getSize(target: Vector2): Vector2;
  setPixelRatio(value: number): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  render(scene: Object3D, camera: Camera): void;
}

export interface SnapshotTarget {
  gl: SnapshotRenderer;
  scene: Object3D;
  camera: Camera;
}

/**
 * Desenha a cena na vista dada em `width × height` pixels, já enquadrada para
 * esse formato, e entrega o canvas a `read` na mesma tarefa: com
 * `frameloop="demand"` e sem `preserveDrawingBuffer`, o quadro só pode ser
 * lido antes de o navegador mostrá-lo. Depois volta tamanho, densidade e
 * câmera como estavam e redesenha, para a tela não piscar. Se algo lança, o
 * erro original sobe mesmo que o redesenho de volta também falhe.
 */
export function drawSnapshot<T>(
  { gl, scene, camera }: SnapshotTarget,
  view: CameraViewId,
  width: number,
  height: number,
  read: (canvas: HTMLCanvasElement) => T,
): T {
  if (!isPerspective(camera)) throw new Error("A cena ainda não tem a câmera fixa.");
  const pixelRatio = gl.getPixelRatio();
  const size = gl.getSize(new Vector2());
  const saved = {
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    fov: camera.fov,
    aspect: camera.aspect,
  };
  try {
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    camera.aspect = width / height;
    applyPose(camera, poseForView(CAMERA_VIEWS[view], camera.aspect));
    gl.render(scene, camera);
    return read(gl.domElement);
  } finally {
    gl.setSize(size.x, size.y, false);
    gl.setPixelRatio(pixelRatio);
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.aspect = saved.aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    try {
      gl.render(scene, camera);
    } catch (error) {
      // O próximo quadro pedido pela cena redesenha; o erro que importa é o de cima.
      console.error("Captura da cena: não deu para redesenhar a tela", error);
    }
  }
}

function isPerspective(camera: Camera): camera is PerspectiveCamera {
  return (camera as Partial<PerspectiveCamera>).isPerspectiveCamera === true;
}
