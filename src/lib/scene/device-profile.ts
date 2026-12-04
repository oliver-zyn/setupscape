import { chooseQualityLevel, type DeviceProfile, type QualityLevel } from "./quality";

/** O pedaço do `window` que a leitura usa (os testes passam um falso). */
export interface BrowserEnvironment {
  navigator: Pick<Navigator, "hardwareConcurrency"> & { deviceMemory?: number };
  screen: Pick<Screen, "width" | "height">;
  devicePixelRatio: number;
  matchMedia(query: string): Pick<MediaQueryList, "matches">;
  document: Pick<Document, "createElement">;
}

type ProbeContext = WebGLRenderingContext | WebGL2RenderingContext;

/** Abre um contexto WebGL descartável; null se o navegador recusar. */
function openProbeContext(
  document: BrowserEnvironment["document"],
  attributes: WebGLContextAttributes,
): ProbeContext | null {
  const canvas = document.createElement("canvas");
  return canvas.getContext("webgl2", attributes) ?? canvas.getContext("webgl", attributes);
}

/** Nome do renderer, pelo `WEBGL_debug_renderer_info` quando há. */
function rendererName(gl: ProbeContext): string {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return typeof name === "string" ? name : "";
}

/** Solta o contexto na hora: o navegador limita quantos ficam abertos. */
function release(gl: ProbeContext): void {
  try {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    // Sem soltar, o navegador recolhe o contexto sozinho depois.
  }
}

interface WebglProbe {
  webgl: boolean;
  performanceCaveat: boolean;
  renderer: string;
}

/**
 * Testa o WebGL com um canvas fora da página: primeiro pedindo para falhar
 * se o desempenho for ruim (software), depois sem pedir.
 */
function probeWebgl(document: BrowserEnvironment["document"]): WebglProbe {
  let gl: ProbeContext | null = null;
  try {
    const fast = openProbeContext(document, { failIfMajorPerformanceCaveat: true });
    gl = fast ?? openProbeContext(document, {});
    if (!gl) {
      return { webgl: false, performanceCaveat: false, renderer: "" };
    }
    return { webgl: true, performanceCaveat: fast === null, renderer: rendererName(gl) };
  } catch {
    return { webgl: false, performanceCaveat: false, renderer: "" };
  } finally {
    if (gl) release(gl);
  }
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Lê do navegador o que o automático usa para escolher o nível. */
export function readDeviceProfile(env: BrowserEnvironment): DeviceProfile {
  return {
    cores: positiveNumber(env.navigator.hardwareConcurrency),
    memoryGb: positiveNumber(env.navigator.deviceMemory),
    coarsePointer: env.matchMedia("(pointer: coarse)").matches,
    screen: {
      width: env.screen.width,
      height: env.screen.height,
      pixelRatio: positiveNumber(env.devicePixelRatio) ?? 1,
    },
    ...probeWebgl(env.document),
  };
}

let detected: QualityLevel | undefined;

/**
 * O nível que o automático escolhe para este aparelho, lido uma vez por
 * página. Fora do navegador, o médio (a cena só existe no cliente).
 */
export function deviceQualityLevel(): QualityLevel {
  if (typeof window === "undefined") {
    return "medium";
  }
  detected ??= chooseQualityLevel(readDeviceProfile(window));
  return detected;
}
