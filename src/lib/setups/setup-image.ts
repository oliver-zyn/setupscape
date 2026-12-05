/**
 * A imagem da cena para a prévia do link (`opengraph-image.tsx`): o servidor
 * não tem WebGL, então o navegador captura a cena ao salvar e manda junto,
 * em JPEG, no tamanho exato do lugar da cena na imagem do link. O servidor
 * nunca confia no que chega: confere os bytes (`validateSetupImage`) antes
 * de guardar e de novo antes de usar. Sem imagem, a prévia sai só com texto.
 */

/** Campo do formulário de salvar com o JPEG. */
export const SETUP_IMAGE_FIELD = "imagem";

export const SETUP_IMAGE_TYPE = "image/jpeg";

/** O lugar da cena na imagem do link (1200 × 630): a esquerda inteira. */
export const SETUP_IMAGE_SIZE = { width: 720, height: 630 } as const;

/** Teto em bytes; o navegador tenta qualidades menores até caber. */
export const SETUP_IMAGE_MAX_BYTES = 300 * 1024;

/** Qualidades do JPEG, da preferida à menor aceitável. */
export const SETUP_IMAGE_QUALITIES: readonly number[] = [0.8, 0.65, 0.5];

export type SetupImageProblem = "empty" | "too_large" | "not_jpeg" | "wrong_size";

export type SetupImageCheck = { ok: true } | { ok: false; problem: SetupImageProblem };

/**
 * Confere a imagem pelos bytes, sem decodificar: tamanho até o teto, começo
 * (SOI) e fim (EOI) de JPEG e, no primeiro quadro (SOF baseline, estendido ou
 * progressivo), exatamente `SETUP_IMAGE_SIZE`. Quadro sem perdas ou
 * aritmético, marcador truncado ou sem quadro antes da imagem: `not_jpeg`.
 */
export function validateSetupImage(bytes: Uint8Array): SetupImageCheck {
  if (bytes.length === 0) return { ok: false, problem: "empty" };
  if (bytes.length > SETUP_IMAGE_MAX_BYTES) return { ok: false, problem: "too_large" };
  const size = readJpegSize(bytes);
  if (size === null) return { ok: false, problem: "not_jpeg" };
  const expected = size.width === SETUP_IMAGE_SIZE.width && size.height === SETUP_IMAGE_SIZE.height;
  return expected ? { ok: true } : { ok: false, problem: "wrong_size" };
}

/** Marcadores de quadro aceitos: baseline (C0), estendido (C1) e progressivo (C2). */
const ACCEPTED_FRAMES: ReadonlySet<number> = new Set([0xc0, 0xc1, 0xc2]);
/** Outros SOF (sem perdas, hierárquico, aritmético): não são o que o navegador gera. */
const OTHER_FRAMES: ReadonlySet<number> = new Set([
  0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);
const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;

/**
 * Largura e altura do primeiro quadro de um JPEG, andando pelos segmentos
 * desde o SOI; null se os bytes não são um JPEG que dê para ler assim.
 */
export function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  const length = bytes.length;
  if (length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  if (bytes[length - 2] !== 0xff || bytes[length - 1] !== EOI) return null;
  let at = 2;
  while (at + 4 <= length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1] ?? 0;
    // Bytes 0xFF de preenchimento antes de um marcador.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // Marcadores sem segmento (TEM, RSTn) não aparecem antes do quadro num JPEG válido.
    if (marker === SOS || marker === EOI || marker === SOI || marker === 0x01) return null;
    if (marker >= 0xd0 && marker <= 0xd7) return null;
    const segment = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    if (segment < 2 || at + 2 + segment > length) return null;
    if (OTHER_FRAMES.has(marker)) return null;
    if (ACCEPTED_FRAMES.has(marker)) {
      if (segment < 8) return null;
      const height = ((bytes[at + 5] ?? 0) << 8) | (bytes[at + 6] ?? 0);
      const width = ((bytes[at + 7] ?? 0) << 8) | (bytes[at + 8] ?? 0);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    at += 2 + segment;
  }
  return null;
}

/**
 * Onde as imagens ficam: hoje um arquivo por slug em DATA_DIR (veja
 * `file-image-store.ts`); depois, o armazenamento de arquivos do servidor,
 * com a mesma interface. Quem chama já validou os bytes e o slug.
 */
export interface SetupImageStore {
  /** Guarda (ou troca) a imagem do setup. */
  save(slug: string, image: Uint8Array): Promise<void>;
  /** A imagem guardada, ou null se não há. */
  get(slug: string): Promise<Uint8Array | null>;
  /** Apaga a imagem; sem imagem, não faz nada. */
  delete(slug: string): Promise<void>;
  /** Slugs que têm imagem guardada (para a limpeza). */
  listSlugs(): Promise<string[]>;
}

/**
 * A imagem do campo do formulário, já conferida por `validateSetupImage`;
 * null se não veio, se não é arquivo ou se não passa (o motivo vai para
 * `onReject`). Arquivo maior que o teto nem é lido.
 */
export async function readSetupImageField(
  value: unknown,
  onReject: (problem: SetupImageProblem | "not_file") => void = () => {},
): Promise<Uint8Array | null> {
  if (value === null || value === undefined || value === "") return null;
  if (!(value instanceof Blob)) {
    onReject("not_file");
    return null;
  }
  if (value.size > SETUP_IMAGE_MAX_BYTES) {
    onReject("too_large");
    return null;
  }
  const bytes = new Uint8Array(await value.arrayBuffer());
  const check = validateSetupImage(bytes);
  if (!check.ok) {
    onReject(check.problem);
    return null;
  }
  return bytes;
}
