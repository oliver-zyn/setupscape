import { afterEach, describe, expect, it, vi } from "vitest";
import { readDeviceProfile, type BrowserEnvironment } from "./device-profile";
import { chooseQualityLevel } from "./quality";

const UNMASKED_RENDERER_WEBGL = 0x9246;
const RENDERER = 0x1f01;

interface FakeGpu {
  /** Nome pelo `WEBGL_debug_renderer_info`; ausente, a extensão não existe. */
  unmasked?: string;
  /** O que `gl.RENDERER` devolve (navegadores que escondem o nome). */
  masked?: string;
  /** O contexto só sai sem `failIfMajorPerformanceCaveat`. */
  caveat?: boolean;
  /** Sem WebGL nenhum. */
  none?: boolean;
  throws?: boolean;
  /** Ler o nome do renderer lança (contexto perdido no meio). */
  rendererThrows?: boolean;
}

function fakeEnvironment(gpu: FakeGpu, overrides: Partial<BrowserEnvironment> = {}) {
  const loseContext = vi.fn();
  const gl = {
    RENDERER,
    getExtension: (name: string) => {
      if (name === "WEBGL_debug_renderer_info" && gpu.unmasked !== undefined) {
        return { UNMASKED_RENDERER_WEBGL };
      }
      if (name === "WEBGL_lose_context") return { loseContext };
      return null;
    },
    getParameter: (parameter: number) => {
      if (gpu.rendererThrows) throw new Error("contexto perdido");
      return parameter === UNMASKED_RENDERER_WEBGL ? gpu.unmasked : gpu.masked;
    },
  };
  const getContext = vi.fn((_kind: string, attributes?: WebGLContextAttributes) => {
    if (gpu.throws) throw new Error("WebGL bloqueado");
    if (gpu.none) return null;
    if (gpu.caveat && attributes?.failIfMajorPerformanceCaveat) return null;
    return gl;
  });
  const env = {
    navigator: { hardwareConcurrency: 8, deviceMemory: 8 },
    screen: { width: 1920, height: 1080 },
    devicePixelRatio: 1,
    matchMedia: (query: string) => ({ matches: query === "(pointer: coarse)" ? false : false }),
    document: { createElement: () => ({ getContext }) },
    ...overrides,
  } as unknown as BrowserEnvironment;
  return { env, getContext, loseContext };
}

describe("leitura do aparelho", () => {
  it("lê núcleos, memória, ponteiro, tela e o nome do renderer, e solta o contexto", () => {
    const { env, loseContext } = fakeEnvironment({ unmasked: "Apple M2" });
    expect(readDeviceProfile(env)).toEqual({
      cores: 8,
      memoryGb: 8,
      coarsePointer: false,
      screen: { width: 1920, height: 1080, pixelRatio: 1 },
      webgl: true,
      performanceCaveat: false,
      renderer: "Apple M2",
    });
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it("sem a extensão de depuração, usa o RENDERER comum", () => {
    const { env } = fakeEnvironment({ masked: "WebKit WebGL" });
    expect(readDeviceProfile(env).renderer).toBe("WebKit WebGL");
  });

  it("contexto que só sai sem o aviso de desempenho marca o aviso", () => {
    const { env, getContext } = fakeEnvironment({ caveat: true, unmasked: "Google SwiftShader" });
    const profile = readDeviceProfile(env);
    expect(profile).toMatchObject({ webgl: true, performanceCaveat: true, renderer: "Google SwiftShader" });
    expect(getContext).toHaveBeenCalledWith("webgl2", { failIfMajorPerformanceCaveat: true });
    expect(getContext).toHaveBeenCalledWith("webgl2", {});
  });

  it("sem WebGL, ou com o WebGL lançando, diz que não há", () => {
    expect(readDeviceProfile(fakeEnvironment({ none: true }).env)).toMatchObject({
      webgl: false,
      renderer: "",
    });
    expect(readDeviceProfile(fakeEnvironment({ throws: true }).env)).toMatchObject({
      webgl: false,
      renderer: "",
    });
  });

  it("o que o navegador não diz fica de fora; ponteiro grosso vem do matchMedia", () => {
    const { env } = fakeEnvironment(
      { unmasked: "Adreno (TM) 650" },
      {
        navigator: { hardwareConcurrency: 0 },
        devicePixelRatio: Number.NaN,
        matchMedia: (query: string) => ({ matches: query === "(pointer: coarse)" }),
      },
    );
    const profile = readDeviceProfile(env);
    expect(profile.cores).toBeUndefined();
    expect(profile.memoryGb).toBeUndefined();
    expect(profile.coarsePointer).toBe(true);
    expect(profile.screen.pixelRatio).toBe(1);
  });
});

/** Do navegador até o nível: o que o automático escolhe para cada aparelho. */
function levelFor(gpu: FakeGpu, overrides: Partial<BrowserEnvironment> = {}) {
  return chooseQualityLevel(readDeviceProfile(fakeEnvironment(gpu, overrides).env));
}

function media(matching: readonly string[]) {
  return (query: string) => ({ matches: matching.includes(query) });
}

describe("do aparelho ao nível automático", () => {
  it("SwiftShader e llvmpipe vão para o baixo, com ou sem o aviso de desempenho", () => {
    for (const unmasked of [
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
      "llvmpipe (LLVM 15.0.7, 256 bits)",
    ]) {
      expect(levelFor({ unmasked }), unmasked).toBe("low");
      expect(levelFor({ unmasked, caveat: true }), unmasked).toBe("low");
    }
  });

  it("o nome escondido pelo navegador não derruba, mas o aviso de desempenho sim", () => {
    expect(levelFor({ masked: "WebKit WebGL" })).toBe("high");
    expect(levelFor({ masked: "WebKit WebGL", caveat: true })).toBe("low");
  });

  it("ponteiro grosso vai para o médio, mesmo com GPU e memória de sobra", () => {
    expect(
      levelFor(
        { unmasked: "Apple GPU" },
        {
          matchMedia: media(["(pointer: coarse)"]),
          screen: { width: 390, height: 844 } as Screen,
          devicePixelRatio: 3,
        },
      ),
    ).toBe("medium");
  });

  it("sem núcleos, memória, nome do renderer nem densidade, o computador continua no alto", () => {
    expect(
      levelFor(
        { masked: "" },
        {
          navigator: {} as BrowserEnvironment["navigator"],
          devicePixelRatio: undefined as unknown as number,
        },
      ),
    ).toBe("high");
  });

  it("valores estranhos do navegador (texto, negativo, infinito) contam como ausentes", () => {
    const profile = readDeviceProfile(
      fakeEnvironment(
        { unmasked: "Apple M2" },
        {
          navigator: {
            hardwareConcurrency: "8" as unknown as number,
            deviceMemory: Number.POSITIVE_INFINITY,
          },
          devicePixelRatio: -2,
        },
      ).env,
    );
    expect(profile.cores).toBeUndefined();
    expect(profile.memoryGb).toBeUndefined();
    expect(profile.screen.pixelRatio).toBe(1);
    expect(chooseQualityLevel(profile)).toBe("high");
  });

  it("prefers-reduced-motion não muda o nível, em nenhum aparelho", () => {
    const reduced = "(prefers-reduced-motion: reduce)";
    const cases: Array<[FakeGpu, Partial<BrowserEnvironment>]> = [
      [{ unmasked: "Apple M2" }, {}],
      [{ unmasked: "Apple GPU" }, { matchMedia: media(["(pointer: coarse)"]) }],
      [{ unmasked: "Google SwiftShader" }, {}],
    ];
    for (const [gpu, overrides] of cases) {
      const base = overrides.matchMedia ?? media([]);
      const withReducedMotion = (query: string) =>
        query === reduced ? { matches: true } : base(query);
      expect(levelFor(gpu, { ...overrides, matchMedia: withReducedMotion }), gpu.unmasked).toBe(
        levelFor(gpu, overrides),
      );
    }
    expect(levelFor({ unmasked: "Apple M2" }, { matchMedia: media([reduced]) })).toBe("high");
  });
});

describe("nível do aparelho na página", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function freshModule() {
    vi.resetModules();
    return import("./device-profile");
  }

  it("fora do navegador é o médio, sem tocar em WebGL", async () => {
    vi.stubGlobal("window", undefined);
    const { deviceQualityLevel } = await freshModule();
    expect(deviceQualityLevel()).toBe("medium");
  });

  it("no navegador, lê o aparelho uma vez só por página", async () => {
    const { env, getContext } = fakeEnvironment({ unmasked: "Google SwiftShader" });
    vi.stubGlobal("window", env);
    const { deviceQualityLevel } = await freshModule();
    expect(deviceQualityLevel()).toBe("low");
    const probes = getContext.mock.calls.length;
    expect(probes).toBeGreaterThan(0);
    expect(deviceQualityLevel()).toBe("low");
    expect(getContext.mock.calls.length).toBe(probes);
  });

  it("solta o contexto mesmo se ler o renderer lançar", () => {
    const { env, loseContext } = fakeEnvironment({ unmasked: "Apple M2", rendererThrows: true });
    expect(readDeviceProfile(env)).toMatchObject({ webgl: false, renderer: "" });
    expect(loseContext).toHaveBeenCalledOnce();
  });
});
