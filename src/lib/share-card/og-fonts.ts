// Só servidor: lê as fontes do disco com node:fs.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { CARD_TYPEFACES, parseCardFont } from "./card-style";
import { readFontMetrics, textWidth, type FontMetrics } from "./font-metrics";
import type { MeasureText } from "./text";

/** Pasta das fontes, a partir da raiz do projeto (o Next roda com ela como diretório atual). */
export const OG_FONTS_DIR = "src/app/fonts";

/** Uma fonte como o `ImageResponse` recebe. */
export interface OgFont {
  name: string;
  data: ArrayBuffer;
  /** Cada instância é uma família só; o peso dela já está no desenho das letras. */
  weight: 400;
  style: "normal";
}

export interface OgFonts {
  fonts: OgFont[];
  /** Mede o texto nas mesmas instâncias que a imagem desenha (sem kerning: erra para mais). */
  measure: MeasureText;
}

/** No globalThis para o `next dev` não ler de novo a cada recarga. */
const FONTS_KEY = Symbol.for("setupscape.ogFonts");

/**
 * As instâncias estáticas da Archivo (`CARD_TYPE`), lidas uma vez por
 * processo. Cada uma vira uma família própria no `ImageResponse`
 * (`ogFamily`), porque ele não aplica largura nem peso de fonte variável.
 */
export function loadOgFonts(): Promise<OgFonts> {
  const holder = globalThis as typeof globalThis & { [FONTS_KEY]?: Promise<OgFonts> };
  holder[FONTS_KEY] ??= readOgFonts().catch((error: unknown) => {
    holder[FONTS_KEY] = undefined;
    throw error;
  });
  return holder[FONTS_KEY];
}

async function readOgFonts(): Promise<OgFonts> {
  // O build não segue este caminho: as fontes entram por `outputFileTracingIncludes`.
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), OG_FONTS_DIR);
  const loaded = await Promise.all(
    CARD_TYPEFACES.map(async (face) => {
      const file = await readFile(path.join(dir, face.ogFile));
      const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
      return { face, data, metrics: readFontMetrics(new Uint8Array(data)) };
    }),
  );
  const metricsByFile = new Map<string, FontMetrics>(
    loaded.map(({ face, metrics }) => [face.ogFile, metrics]),
  );
  return {
    fonts: loaded.map(({ face, data }) => ({
      name: face.ogFamily,
      data,
      weight: 400,
      style: "normal",
    })),
    measure: (text, font) => {
      const parsed = parseCardFont(font);
      const metrics = parsed && metricsByFile.get(parsed.face.ogFile);
      if (!parsed || !metrics) throw new Error(`fonte sem instância estática: ${font}`);
      return textWidth(metrics, text, parsed.size);
    },
  };
}
