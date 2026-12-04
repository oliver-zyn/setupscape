import type { BufferGeometry, Camera, Object3D } from "three";

/** Precisão do que conta como mexer: décimo de milímetro e de milirradiano. */
const QUANTUM = 10_000;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * Assinatura da parte visível da cena: quais objetos aparecem e a posição,
 * a rotação, a escala e a geometria de cada um. Muda quando uma peça entra,
 * sai, se mexe, troca de geometria ou um GLB termina de carregar; não muda com a câmera (que fica na cena,
 * como a `PerspectiveCamera` do drei), a intensidade da luz ou a cor. As
 * sombras (mapa e de contato) só precisam ser desenhadas de novo quando ela
 * muda. Duas cenas diferentes podem, em tese, dar o mesmo número; na prática
 * isso só atrasaria uma sombra até a próxima mudança.
 */
export function sceneSignature(root: Object3D): number {
  let hash = FNV_OFFSET;
  const mix = (value: number) => {
    hash = Math.imul(hash ^ (Math.round(value * QUANTUM) | 0), FNV_PRIME);
  };
  root.traverseVisible((object) => {
    if ((object as Partial<Camera>).isCamera) {
      return;
    }
    mix(object.id / QUANTUM);
    // A caixa genérica troca a geometria sem mexer no transform.
    mix(((object as { geometry?: BufferGeometry }).geometry?.id ?? -1) / QUANTUM);
    const { position, quaternion, scale } = object;
    mix(position.x);
    mix(position.y);
    mix(position.z);
    mix(quaternion.x);
    mix(quaternion.y);
    mix(quaternion.z);
    mix(quaternion.w);
    mix(scale.x);
    mix(scale.y);
    mix(scale.z);
  });
  return hash >>> 0;
}
