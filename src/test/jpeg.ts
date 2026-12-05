// Só para testes: monta os bytes de um JPEG pelos marcadores, sem imagem de verdade.
import { SETUP_IMAGE_SIZE } from "@/lib/setups/setup-image";

interface JpegOptions {
  width?: number;
  height?: number;
  /** Marcador do quadro: C0 baseline, C2 progressivo, C3 sem perdas... */
  frame?: number;
  /** Bytes de dados depois do SOS, para chegar a um tamanho. */
  scanBytes?: number;
}

function segment(marker: number, payload: number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

/** SOI, APP0 (JFIF), DQT, o quadro, DHT, SOS, dados e EOI. */
export function fakeJpeg({
  width = SETUP_IMAGE_SIZE.width,
  height = SETUP_IMAGE_SIZE.height,
  frame = 0xc0,
  scanBytes = 64,
}: JpegOptions = {}): Uint8Array<ArrayBuffer> {
  const jfif = [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const table = [0, ...Array.from({ length: 64 }, () => 1)];
  const sof = [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 0, 3, 0x11, 0];
  const huffman = [0, ...Array.from({ length: 16 }, (_, index) => (index === 0 ? 1 : 0)), 0];
  const scan = [3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0];
  const data = Array.from({ length: scanBytes }, (_, index) => index % 0xfe);
  return new Uint8Array([
    0xff,
    0xd8,
    ...segment(0xe0, jfif),
    ...segment(0xdb, table),
    ...segment(frame, sof),
    ...segment(0xc4, huffman),
    ...segment(0xda, scan),
    ...data,
    0xff,
    0xd9,
  ]);
}
