/**
 * Medidas de uma fonte TrueType lidas direto das tabelas (`cmap`, `hmtx`,
 * `hhea`, `head`), sem dependência: a imagem do link mede o texto com as
 * mesmas fontes estáticas que desenha, e os testes conferem nomes do
 * catálogo com elas.
 */
export interface FontMetrics {
  unitsPerEm: number;
  /** Code points da tabela `cmap` (subtabelas de formato 4 e 12). */
  codePoints: ReadonlySet<number>;
  /** Avanço do glifo do code point, em unidades da fonte; undefined se a fonte não o tem. */
  advance(codePoint: number): number | undefined;
}

/** Lê as medidas de um arquivo .ttf (ou .otf com `hmtx`). Lança se faltar tabela. */
export function readFontMetrics(data: Uint8Array): FontMetrics {
  const font = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tables = tableOffsets(data, font);
  const unitsPerEm = font.getUint16(table(tables, "head") + 18);
  const metricsCount = font.getUint16(table(tables, "hhea") + 34);
  const hmtx = table(tables, "hmtx");
  const glyphs = cmapGlyphs(font, table(tables, "cmap"));
  return {
    unitsPerEm,
    codePoints: new Set(glyphs.keys()),
    advance(codePoint) {
      const glyph = glyphs.get(codePoint);
      return glyph === undefined
        ? undefined
        : font.getUint16(hmtx + Math.min(glyph, metricsCount - 1) * 4);
    },
  };
}

/**
 * Largura do texto em pixels no tamanho dado: a soma dos avanços, sem
 * kerning (que na Archivo só aperta). Caractere que a fonte não tem conta
 * como o "M", para errar para mais.
 */
export function textWidth(metrics: FontMetrics, text: string, size: number): number {
  const fallback = metrics.advance(M_CODE_POINT) ?? metrics.unitsPerEm;
  let units = 0;
  for (const char of text) units += metrics.advance(char.codePointAt(0) ?? 0) ?? fallback;
  return (units / metrics.unitsPerEm) * size;
}

const M_CODE_POINT = 0x4d;

function tableOffsets(data: Uint8Array, font: DataView): Map<string, number> {
  const count = font.getUint16(4);
  const offsets = new Map<string, number>();
  for (let index = 0; index < count; index += 1) {
    const record = 12 + index * 16;
    const tag = String.fromCharCode(...data.subarray(record, record + 4));
    offsets.set(tag, font.getUint32(record + 8));
  }
  return offsets;
}

function table(tables: Map<string, number>, tag: string): number {
  const offset = tables.get(tag);
  if (offset === undefined) throw new Error(`fonte sem a tabela ${tag}`);
  return offset;
}

/** Code point → glifo, das subtabelas de formato 4 e 12 da `cmap`. */
function cmapGlyphs(font: DataView, cmap: number): Map<number, number> {
  const glyphs = new Map<number, number>();
  const subtables = font.getUint16(cmap + 2);
  for (let index = 0; index < subtables; index += 1) {
    const start = cmap + font.getUint32(cmap + 4 + index * 8 + 4);
    const format = font.getUint16(start);
    if (format === 4) readFormat4(font, start, glyphs);
    else if (format === 12) readFormat12(font, start, glyphs);
  }
  return glyphs;
}

function readFormat4(font: DataView, start: number, glyphs: Map<number, number>): void {
  const segments = font.getUint16(start + 6) / 2;
  const ends = start + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  for (let segment = 0; segment < segments; segment += 1) {
    const end = font.getUint16(ends + segment * 2);
    const first = font.getUint16(starts + segment * 2);
    const delta = font.getInt16(deltas + segment * 2);
    const rangeOffsetAt = rangeOffsets + segment * 2;
    const rangeOffset = font.getUint16(rangeOffsetAt);
    for (let codePoint = first; codePoint <= end && codePoint < 0xffff; codePoint += 1) {
      const raw =
        rangeOffset === 0
          ? codePoint
          : font.getUint16(rangeOffsetAt + rangeOffset + (codePoint - first) * 2);
      const glyph = rangeOffset !== 0 && raw === 0 ? 0 : (raw + delta) & 0xffff;
      if (glyph !== 0 && !glyphs.has(codePoint)) glyphs.set(codePoint, glyph);
    }
  }
}

function readFormat12(font: DataView, start: number, glyphs: Map<number, number>): void {
  const groups = font.getUint32(start + 12);
  for (let group = 0; group < groups; group += 1) {
    const first = font.getUint32(start + 16 + group * 12);
    const last = font.getUint32(start + 20 + group * 12);
    const glyph = font.getUint32(start + 24 + group * 12);
    for (let codePoint = first; codePoint <= last; codePoint += 1) {
      if (!glyphs.has(codePoint)) glyphs.set(codePoint, glyph + codePoint - first);
    }
  }
}
