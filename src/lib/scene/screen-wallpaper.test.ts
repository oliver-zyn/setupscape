import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Texture,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { createGlowSyncState, LIGHTING_PRESETS, syncGlowMaterials, wallpaperEmissive } from "./lighting";
import { createScreenGlow } from "./screen-glow";
import {
  applyScreenWallpaper,
  createWallpaperTextureCache,
  isWallpaperMaterial,
  type WallpaperCanvasFactory,
} from "./screen-wallpaper";
import type { Paint2D, WallpaperSpec } from "./wallpaper";

/** Canvas falso: um contexto que aceita tudo e uma "imagem" com o tamanho pedido. */
function fakeCanvases() {
  const made: { width: number; height: number }[] = [];
  const factory: WallpaperCanvasFactory = (width, height) => {
    made.push({ width, height });
    const noop = () => undefined;
    const context = new Proxy(
      {},
      {
        get: (_, key) =>
          key === "createLinearGradient" || key === "createRadialGradient"
            ? () => ({ addColorStop: noop })
            : noop,
        set: () => true,
      },
    ) as Paint2D;
    return { image: { width, height } as unknown as HTMLCanvasElement, context };
  };
  return { factory, made };
}

const FOREST: WallpaperSpec = { theme: "floresta", aspect: 16 / 9, portrait: false };

describe("cache das texturas dos papéis", () => {
  it("telas iguais dividem a textura; ela só é descartada quando ninguém mais usa", () => {
    const { factory, made } = fakeCanvases();
    const cache = createWallpaperTextureCache(factory);
    const first = cache.acquire(FOREST, 1024);
    const second = cache.acquire({ ...FOREST }, 1024);
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(made).toEqual([{ width: 1024, height: 576 }]);
    const dispose = vi.fn();
    first?.addEventListener("dispose", dispose);
    cache.release(FOREST, 1024);
    expect(dispose).not.toHaveBeenCalled();
    cache.release(FOREST, 1024);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(cache.size).toBe(0);
    cache.release(FOREST, 1024);
    expect(cache.size).toBe(0);
  });

  it("retrato, outro tema e outra resolução são texturas à parte", () => {
    const { factory, made } = fakeCanvases();
    const cache = createWallpaperTextureCache(factory);
    cache.acquire(FOREST, 1024);
    cache.acquire({ ...FOREST, portrait: true }, 1024);
    cache.acquire({ ...FOREST, theme: "jogo" }, 1024);
    cache.acquire(FOREST, 384);
    expect(cache.size).toBe(4);
    expect(made.at(-1)).toEqual({ width: 384, height: 216 });
  });

  it("sem canvas (no servidor), não há textura", () => {
    const cache = createWallpaperTextureCache(() => null);
    expect(cache.acquire(FOREST, 1024)).toBeNull();
    expect(cache.size).toBe(0);
  });
});

function screenModel() {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array([-0.3, 0, 0, 0.3, 0, 0, 0.3, 0.34, 0, -0.3, 0.34, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const screen = new MeshStandardMaterial({ name: "emissive_screen" });
  const paint = new MeshStandardMaterial({ name: "paint_main" });
  const root = new Group();
  const panel = new Mesh(geometry, [paint, screen]);
  const stand = new Mesh(new BufferGeometry(), paint);
  root.add(panel, stand);
  return { root, panel, stand, screen, paint };
}

describe("papel na tela do monitor", () => {
  it("só a tela ganha uma cópia própria com o papel; desfazer põe o material do GLB de volta", () => {
    const { root, panel, stand, screen, paint } = screenModel();
    const texture = { isTexture: true } as unknown as Texture;
    const restore = applyScreenWallpaper(root, texture);
    const [panelPaint, copy] = panel.material as MeshStandardMaterial[];
    expect(panelPaint).toBe(paint);
    expect(copy).not.toBe(screen);
    expect(copy?.name).toBe("emissive_screen");
    expect(copy?.emissiveMap).toBe(texture);
    expect(isWallpaperMaterial(copy!)).toBe(true);
    expect(screen.emissiveMap).toBeNull();
    expect(stand.material).toBe(paint);
    expect(panel.geometry.hasAttribute("uv")).toBe(true);

    const dispose = vi.fn();
    copy?.addEventListener("dispose", dispose);
    restore();
    expect(panel.material).toEqual([paint, screen]);
    expect((panel.material as MeshStandardMaterial[])[1]).toBe(screen);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("a luz acende a cópia em branco, sem a área de trabalho; a tela padrão segue como antes", () => {
    const withPaper = screenModel();
    const plain = screenModel();
    const texture = { isTexture: true } as unknown as Texture;
    applyScreenWallpaper(withPaper.root, texture);
    const scene = new Group();
    scene.add(withPaper.root, plain.root);
    const glow = createScreenGlow();
    const state = createGlowSyncState(glow);

    const centers = syncGlowMaterials(scene, LIGHTING_PRESETS.night, state);
    const copy = (withPaper.panel.material as MeshStandardMaterial[])[1]!;
    expect(copy.emissiveMap).toBe(texture);
    expect(copy.emissive.equals(new Color("#ffffff"))).toBe(true);
    expect(copy.emissiveIntensity).toBe(wallpaperEmissive(LIGHTING_PRESETS.night.emissive.screen).intensity);
    expect(plain.screen.emissiveMap).toBe(glow.texture);
    expect(plain.screen.emissiveIntensity).toBe(LIGHTING_PRESETS.night.emissive.screen.intensity);
    expect(centers.screen).toBeDefined();

    syncGlowMaterials(scene, LIGHTING_PRESETS.day, state);
    expect(copy.emissiveIntensity).toBe(wallpaperEmissive(LIGHTING_PRESETS.day.emissive.screen).intensity);
  });
});
