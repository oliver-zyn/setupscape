import { describe, expect, it, vi } from "vitest";
import { fakeJpeg } from "@/test/jpeg";
import {
  SETUP_IMAGE_MAX_BYTES,
  SETUP_IMAGE_QUALITIES,
  SETUP_IMAGE_SIZE,
  readJpegSize,
  readSetupImageField,
  validateSetupImage,
} from "./setup-image";

describe("readJpegSize", () => {
  it("lê largura e altura do quadro baseline e do progressivo", () => {
    expect(readJpegSize(fakeJpeg({ width: 720, height: 630 }))).toEqual({ width: 720, height: 630 });
    expect(readJpegSize(fakeJpeg({ width: 300, height: 200, frame: 0xc2 }))).toEqual({ width: 300, height: 200 });
  });

  it("pula bytes de preenchimento antes de um marcador", () => {
    const jpeg = fakeJpeg();
    const padded = new Uint8Array([0xff, 0xd8, 0xff, 0xff, ...jpeg.slice(2)]);
    expect(readJpegSize(padded)).toEqual(SETUP_IMAGE_SIZE);
  });

  it("recusa o que não é JPEG ou não dá para ler", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    const jpeg = fakeJpeg();
    expect(readJpegSize(png)).toBeNull();
    expect(readJpegSize(new Uint8Array())).toBeNull();
    expect(readJpegSize(jpeg.slice(0, -2)), "sem o EOI").toBeNull();
    expect(readJpegSize(jpeg.slice(0, 40)), "cortado no meio").toBeNull();
    expect(readJpegSize(fakeJpeg({ frame: 0xc3 })), "sem perdas").toBeNull();
    expect(readJpegSize(fakeJpeg({ frame: 0xc9 })), "aritmético").toBeNull();
    expect(readJpegSize(fakeJpeg({ width: 0 })), "largura zero").toBeNull();
  });

  it("recusa segmento com tamanho que passa do arquivo ou menor que 2", () => {
    const jpeg = fakeJpeg();
    const huge = jpeg.slice();
    huge[5] = 0xff;
    huge[4] = 0xff;
    expect(readJpegSize(huge)).toBeNull();
    const tiny = jpeg.slice();
    tiny[4] = 0;
    tiny[5] = 1;
    expect(readJpegSize(tiny)).toBeNull();
  });

  it("recusa a imagem que começa sem quadro (SOS antes do SOF)", () => {
    const sosFirst = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 4, 0, 0, 0xff, 0xd9]);
    expect(readJpegSize(sosFirst)).toBeNull();
  });
});

describe("validateSetupImage", () => {
  it("aceita o JPEG no tamanho do lugar da cena e no teto de bytes", () => {
    expect(validateSetupImage(fakeJpeg())).toEqual({ ok: true });
    const limit = fakeJpeg({ scanBytes: 0 });
    const filler = SETUP_IMAGE_MAX_BYTES - limit.length;
    expect(validateSetupImage(fakeJpeg({ scanBytes: filler })).ok).toBe(true);
  });

  it("diz o motivo da recusa", () => {
    expect(validateSetupImage(new Uint8Array())).toEqual({ ok: false, problem: "empty" });
    const over = SETUP_IMAGE_MAX_BYTES - fakeJpeg({ scanBytes: 0 }).length + 1;
    expect(validateSetupImage(fakeJpeg({ scanBytes: over }))).toEqual({ ok: false, problem: "too_large" });
    expect(validateSetupImage(new TextEncoder().encode("<svg></svg>"))).toEqual({
      ok: false,
      problem: "not_jpeg",
    });
    expect(validateSetupImage(fakeJpeg({ width: 721 }))).toEqual({ ok: false, problem: "wrong_size" });
    expect(validateSetupImage(fakeJpeg({ height: 6300 }))).toEqual({ ok: false, problem: "wrong_size" });
  });

  it("as qualidades vão da maior para a menor", () => {
    expect([...SETUP_IMAGE_QUALITIES].sort((a, b) => b - a)).toEqual(SETUP_IMAGE_QUALITIES);
    expect(SETUP_IMAGE_QUALITIES.every((quality) => quality > 0 && quality <= 1)).toBe(true);
  });
});

describe("readSetupImageField", () => {
  it("devolve os bytes do arquivo que passa", async () => {
    const jpeg = fakeJpeg();
    const field = new File([jpeg], "cena.jpg", { type: "image/jpeg" });
    expect(await readSetupImageField(field)).toEqual(jpeg);
  });

  it("sem campo, null sem reclamar", async () => {
    const reject = vi.fn();
    expect(await readSetupImageField(null, reject)).toBeNull();
    expect(await readSetupImageField(undefined, reject)).toBeNull();
    expect(await readSetupImageField("", reject)).toBeNull();
    expect(reject).not.toHaveBeenCalled();
  });

  it("texto no lugar do arquivo, arquivo grande demais ou inválido: null e o motivo", async () => {
    const reject = vi.fn();
    expect(await readSetupImageField("data:image/jpeg;base64,AAAA", reject)).toBeNull();
    const big = new Blob([new Uint8Array(SETUP_IMAGE_MAX_BYTES + 1)]);
    const arrayBuffer = vi.spyOn(big, "arrayBuffer");
    expect(await readSetupImageField(big, reject)).toBeNull();
    expect(arrayBuffer, "o grande nem é lido").not.toHaveBeenCalled();
    expect(await readSetupImageField(new Blob([fakeJpeg({ width: 10 })]), reject)).toBeNull();
    expect(reject.mock.calls).toEqual([["not_file"], ["too_large"], ["wrong_size"]]);
  });
});
