import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Texture,
} from "three";
import { describe, expect, it } from "vitest";
import type { DeskmatPatternSpec, PatternPaint2D } from "./deskmat-pattern";
import { applyDeskmatPattern, createDeskmatTextureCache, ensureTopPlanarUv } from "./deskmat-texture";

/** Um canvas falso: o desenho cai num contexto que só conta as chamadas. */
function fakeCanvasFactory() {
  const sizes: [number, number][] = [];
  const factory = (width: number, height: number) => {
    sizes.push([width, height]);
    const context = new Proxy(
      {},
      { get: () => () => ({ addColorStop: () => undefined }), set: () => true },
    ) as unknown as PatternPaint2D;
    return { image: { width, height } as unknown as HTMLCanvasElement, context };
  };
  return { factory, sizes };
}

const SPEC: DeskmatPatternSpec = { theme: "lua_estrelas", color: "#1e1f24", width: 0.9, depth: 0.4 };

describe("cache das texturas do desk mat", () => {
  it("divide a textura entre tapetes iguais e descarta quando ninguém mais usa", () => {
    const { factory, sizes } = fakeCanvasFactory();
    const cache = createDeskmatTextureCache(factory);
    const first = cache.acquire(SPEC, 768);
    const second = cache.acquire({ ...SPEC }, 768);
    expect(second).toBe(first);
    expect(sizes).toEqual([[768, 341]]);
    let disposed = 0;
    first?.addEventListener("dispose", () => {
      disposed += 1;
    });
    cache.release(SPEC, 768);
    expect(disposed).toBe(0);
    cache.release(SPEC, 768);
    expect(disposed).toBe(1);
    expect(cache.size).toBe(0);
  });

  it("outra cor, outro tamanho ou outra qualidade é outra textura", () => {
    const { factory } = fakeCanvasFactory();
    const cache = createDeskmatTextureCache(factory);
    cache.acquire(SPEC, 768);
    cache.acquire({ ...SPEC, color: "#8a8d93" }, 768);
    cache.acquire({ ...SPEC, width: 0.25, depth: 0.21 }, 768);
    cache.acquire(SPEC, 384);
    expect(cache.size).toBe(4);
  });

  it("sem canvas (no servidor), nada", () => {
    const cache = createDeskmatTextureCache(() => null);
    expect(cache.acquire(SPEC, 768)).toBeNull();
    expect(cache.size).toBe(0);
  });
});

function uvOf(geometry: BufferGeometry): [number, number][] {
  const uv = geometry.getAttribute("uv");
  return Array.from({ length: uv.count }, (_, index) => [uv.getX(index), uv.getY(index)]);
}

describe("UV da face de cima", () => {
  it("a face de cima vai de 0 a 1 em x e z (v = 1 na borda de trás); o resto cai no canto", () => {
    const geometry = new BoxGeometry(0.9, 0.003, 0.4);
    geometry.deleteAttribute("uv");
    ensureTopPlanarUv(geometry);
    const normal = geometry.getAttribute("normal");
    const position = geometry.getAttribute("position");
    uvOf(geometry).forEach(([u, v], index) => {
      if (normal.getY(index) > 0.5) {
        expect(u).toBeCloseTo((position.getX(index) + 0.45) / 0.9);
        expect(v).toBeCloseTo(1 - (position.getZ(index) + 0.2) / 0.4);
      } else {
        expect([u, v]).toEqual([0, 0]);
      }
    });
  });

  it("malha que já tem UV fica como está", () => {
    const geometry = new BoxGeometry(1, 1, 1);
    const before = uvOf(geometry);
    ensureTopPlanarUv(geometry);
    expect(uvOf(geometry)).toEqual(before);
  });
});

describe("desenho no material do tapete", () => {
  it("troca o paint_main por uma cópia branca com o desenho e devolve tudo ao sair", () => {
    const paint = new MeshStandardMaterial({ color: "#1e1f24" });
    paint.name = "paint_main";
    const other = new MeshStandardMaterial();
    other.name = "plastic_dark";
    const geometry = new BoxGeometry(0.9, 0.003, 0.4);
    geometry.deleteAttribute("uv");
    const mat = new Mesh(geometry, paint);
    const trim = new Mesh(new BoxGeometry(), other);
    const root = new Group().add(mat, trim);
    const texture = { isTexture: true } as unknown as Texture;

    const restore = applyDeskmatPattern(root, texture);
    const copy = mat.material as MeshStandardMaterial;
    expect(copy).not.toBe(paint);
    expect(copy.map).toBe(texture);
    expect(copy.color.getHexString()).toBe("ffffff");
    expect(copy.emissiveMap).toBeNull();
    expect(paint.map).toBeNull();
    expect(trim.material).toBe(other);
    expect(geometry.hasAttribute("uv")).toBe(true);

    let disposed = false;
    copy.addEventListener("dispose", () => {
      disposed = true;
    });
    restore();
    expect(mat.material).toBe(paint);
    expect(disposed).toBe(true);
  });
});
