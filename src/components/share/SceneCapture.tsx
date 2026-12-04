"use client";

import { useThree, type RootState } from "@react-three/fiber";
import { useEffect } from "react";
import { Vector2, type Camera, type PerspectiveCamera } from "three";
import { applyPose, CAMERA_VIEWS, poseForView, type CameraViewId } from "@/components/scene/camera";

/**
 * Desenha a cena na vista escolhida num canvas novo de `width × height`
 * pixels, já enquadrada para esse formato (como a câmera faz numa tela com
 * esse formato). Lança se não houver como desenhar.
 */
export type SceneSnapshot = (width: number, height: number) => HTMLCanvasElement;

interface SceneCaptureProps {
  view: CameraViewId;
  /** Recebe a função de captura quando o canvas existe e null quando ele sai. */
  onReady: (snapshot: SceneSnapshot | null) => void;
}

/** Fica dentro do canvas 3D só para oferecer a captura do card de imagem. */
export function SceneCapture({ view, onReady }: SceneCaptureProps) {
  const get = useThree((state) => state.get);

  useEffect(() => {
    onReady((width, height) => snapshot(get(), view, width, height));
    return () => onReady(null);
  }, [get, view, onReady]);

  return null;
}

/**
 * Com `frameloop="demand"` e sem `preserveDrawingBuffer`, o quadro só pode
 * ser lido na mesma tarefa em que foi desenhado: aumenta o canvas para o
 * tamanho do card, desenha, copia e volta tudo como estava, antes de o
 * navegador mostrar o próximo quadro (a tela não pisca).
 */
function snapshot(
  { gl, scene, camera }: RootState,
  view: CameraViewId,
  width: number,
  height: number,
): HTMLCanvasElement {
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
    return copyOf(gl.domElement);
  } finally {
    gl.setSize(size.x, size.y, false);
    gl.setPixelRatio(pixelRatio);
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.aspect = saved.aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    gl.render(scene, camera);
  }
}

function isPerspective(camera: Camera): camera is PerspectiveCamera {
  return (camera as Partial<PerspectiveCamera>).isPerspectiveCamera === true;
}

function copyOf(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  const context = copy.getContext("2d");
  if (!context) throw new Error("O navegador não deu um canvas 2D para copiar a cena.");
  context.drawImage(source, 0, 0);
  return copy;
}
