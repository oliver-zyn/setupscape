import type { SceneSnapshot } from "@/components/scene/SceneCapture";
import { CARD_COLORS } from "@/lib/share-card/card-style";
import { sceneFade } from "@/lib/share-card/layout";
import {
  SETUP_IMAGE_MAX_BYTES,
  SETUP_IMAGE_QUALITIES,
  SETUP_IMAGE_SIZE,
  SETUP_IMAGE_TYPE,
} from "@/lib/setups/setup-image";

const DATA_URL_PREFIX = `data:${SETUP_IMAGE_TYPE};base64,`;

/**
 * A cena para a prévia do link: a mesma captura do card (`snapshot`), no
 * tamanho do lugar da cena na imagem do link e com as peças fora da faixa em
 * que ela se funde no fundo, em JPEG na maior qualidade de
 * `SETUP_IMAGE_QUALITIES` que cabe no teto. Síncrona, para o formulário
 * mandar na mesma ação; qualquer falha dá null, e o setup é salvo sem ela.
 */
export function captureSceneImage(snapshot: SceneSnapshot): Blob | null {
  try {
    const { width, height } = SETUP_IMAGE_SIZE;
    const scene = snapshot(width, height, sceneFade("og"));
    // O JPEG não tem transparência: o que for transparente sai na cor do fundo do card.
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = CARD_COLORS.background;
    context.fillRect(0, 0, width, height);
    context.drawImage(scene, 0, 0, width, height);
    for (const quality of SETUP_IMAGE_QUALITIES) {
      const bytes = jpegBytes(canvas.toDataURL(SETUP_IMAGE_TYPE, quality));
      if (bytes === null) return null;
      if (bytes.length <= SETUP_IMAGE_MAX_BYTES) return new Blob([bytes], { type: SETUP_IMAGE_TYPE });
    }
  } catch (error) {
    console.error("Imagem da prévia: não deu para capturar a cena", error);
  }
  return null;
}

/** Os bytes do data URL, se o navegador gerou mesmo um JPEG. */
function jpegBytes(dataUrl: string): Uint8Array<ArrayBuffer> | null {
  if (!dataUrl.startsWith(DATA_URL_PREFIX)) return null;
  const binary = atob(dataUrl.slice(DATA_URL_PREFIX.length));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
