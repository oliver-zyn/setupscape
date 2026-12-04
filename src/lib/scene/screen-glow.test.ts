import { BufferAttribute, BufferGeometry, Color, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { describe, expect, it } from "vitest";
import {
  attachScreenGlow,
  createScreenGlow,
  desktopColorAt,
  ensurePlanarUv,
  fillScreenGlow,
  SCREEN_GLOW_HEIGHT,
  SCREEN_GLOW_WIDTH,
  setScreenGlowAmount,
  sharedScreenGlow,
} from "./screen-glow";

const PIXELS = SCREEN_GLOW_WIDTH * SCREEN_GLOW_HEIGHT;

function luminance({ r, g, b }: Color): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Pixel (RGBA) da textura na coluna e na linha dadas (linha 0 embaixo). */
function pixelAt(data: Uint8Array, column: number, row: number): number[] {
  const index = (row * SCREEN_GLOW_WIDTH + column) * 4;
  return Array.from(data.subarray(index, index + 4));
}

describe("área de trabalho da tela", () => {
  it("é fria em todo ponto: o azul domina o vermelho", () => {
    for (const [u, v] of [[0, 0], [1, 1], [0.5, 0.62], [0.1, 0.9], [0.9, 0.2]] as const) {
      const color = desktopColorAt(u, v);
      expect(color.b, `${u},${v}`).toBeGreaterThan(color.r);
    }
  });

  it("tem um brilho no meio, mais claro que as bordas, e é mais escura embaixo", () => {
    const center = luminance(desktopColorAt(0.5, 0.62));
    expect(center).toBeGreaterThan(luminance(desktopColorAt(0, 0.62)) * 3);
    expect(center).toBeGreaterThan(luminance(desktopColorAt(0.5, 0)) * 3);
    expect(luminance(desktopColorAt(0.05, 0.05))).toBeLessThan(luminance(desktopColorAt(0.05, 0.95)));
    // Escura: os cantos de baixo ficam em menos de 1% da emissão.
    expect(luminance(desktopColorAt(0, 0))).toBeLessThan(0.01);
  });
});

describe("textura da tela", () => {
  it("na mistura 0 é toda branca: a emissão do GLB não muda (o dia)", () => {
    const data = new Uint8Array(PIXELS * 4);
    fillScreenGlow(data, 0);
    expect(data.every((value) => value === 255)).toBe(true);
  });

  it("na mistura 1 desenha o degradê, opaco, com o centro mais claro que o canto", () => {
    const data = new Uint8Array(PIXELS * 4);
    fillScreenGlow(data, 1);
    const center = pixelAt(data, SCREEN_GLOW_WIDTH / 2, Math.round(SCREEN_GLOW_HEIGHT * 0.62));
    const corner = pixelAt(data, 0, 0);
    expect(center[2]!).toBeGreaterThan(corner[2]! + 100);
    expect(corner[0]!).toBeLessThan(30);
    expect(corner[3]).toBe(255);
    expect(center[3]).toBe(255);
    // Nada fica branco chapado: nenhum pixel é branco puro.
    for (let pixel = 0; pixel < PIXELS; pixel += 1) {
      expect(data[pixel * 4]! + data[pixel * 4 + 1]! + data[pixel * 4 + 2]!).toBeLessThan(765);
    }
  });

  it("a mistura vai do branco ao desenho sem saltos e fica presa entre 0 e 1", () => {
    const half = new Uint8Array(PIXELS * 4);
    const full = new Uint8Array(PIXELS * 4);
    fillScreenGlow(half, 0.5);
    fillScreenGlow(full, 1);
    expect(half[0]!).toBeGreaterThan(full[0]!);
    expect(half[0]!).toBeLessThan(255);
    const above = new Uint8Array(PIXELS * 4);
    fillScreenGlow(above, 7);
    expect(above).toEqual(full);
  });

  it("é criada branca, em sRGB, e só é redesenhada quando a mistura muda", () => {
    const glow = createScreenGlow();
    expect(glow.texture.colorSpace).toBe(SRGBColorSpace);
    expect(glow.texture.image.width).toBe(SCREEN_GLOW_WIDTH);
    expect(glow.amount).toBe(0);
    expect(glow.data.every((value) => value === 255)).toBe(true);

    const version = glow.texture.version;
    expect(setScreenGlowAmount(glow, 0)).toBe(false);
    expect(glow.texture.version).toBe(version);
    expect(setScreenGlowAmount(glow, 1)).toBe(true);
    expect(glow.texture.version).toBeGreaterThan(version);
    expect(glow.data[0]!).toBeLessThan(255);
    expect(setScreenGlowAmount(glow, 1.5)).toBe(false);
  });

  it("a textura compartilhada é criada uma vez", () => {
    expect(sharedScreenGlow()).toBe(sharedScreenGlow());
  });
});

describe("UV e material da tela", () => {
  it("dá UV planas pela caixa da malha, de 0 a 1 em X e Y", () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-0.3, 0.12, 0.017, 0.3, 0.12, 0.017, 0.3, 0.46, 0.015, 0, 0.29, 0.017]), 3),
    );
    ensurePlanarUv(geometry);
    const uv = geometry.getAttribute("uv");
    expect(Array.from(uv.array).map((value) => Number(value.toFixed(3)))).toEqual([0, 0, 1, 0, 1, 1, 0.5, 0.5]);
  });

  it("não mexe em malha que já tem UV e não gera NaN em eixo sem largura", () => {
    const plane = new PlaneGeometry(1, 1);
    const original = plane.getAttribute("uv");
    ensurePlanarUv(plane);
    expect(plane.getAttribute("uv")).toBe(original);

    const flat = new BufferGeometry();
    flat.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0]), 3));
    ensurePlanarUv(flat);
    expect(Array.from(flat.getAttribute("uv").array)).toEqual([0, 0.5, 1, 0.5]);
  });

  it("põe a textura uma vez no material e recompila só nessa vez", () => {
    const glow = createScreenGlow();
    const material = new MeshStandardMaterial();
    const geometry = new PlaneGeometry(1, 1);
    attachScreenGlow(geometry, material, glow);
    expect(material.emissiveMap).toBe(glow.texture);
    const version = material.version;
    attachScreenGlow(geometry, material, glow);
    expect(material.version).toBe(version);
  });

  it("material sem emissiveMap fica como está", () => {
    const material = new MeshBasicMaterial();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0]), 3));
    attachScreenGlow(geometry, material, createScreenGlow());
    expect("emissiveMap" in material).toBe(false);
    expect(geometry.hasAttribute("uv")).toBe(false);
  });
});
