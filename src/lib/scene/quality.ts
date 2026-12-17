/**
 * Nível de qualidade da cena 3D. É preferência de quem olha (fica no
 * navegador), fora do JSON da cena; o automático escolhe pelo aparelho.
 */
export type QualityLevel = "high" | "medium" | "low";

/** O que a pessoa escolhe: um nível fixo ou o automático. */
export type QualityPreference = "auto" | QualityLevel;

export const QUALITY_PREFERENCES = [
  "auto",
  "high",
  "medium",
  "low",
] as const satisfies readonly QualityPreference[];

export const DEFAULT_QUALITY_PREFERENCE: QualityPreference = "auto";

export const QUALITY_PREFERENCE_LABELS: Readonly<Record<QualityPreference, string>> = {
  auto: "Automática",
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

export function isQualityPreference(value: unknown): value is QualityPreference {
  return (QUALITY_PREFERENCES as readonly unknown[]).includes(value);
}

/** O pós-processamento: oclusão ambiente, bloom e o tone mapping no fim. */
export interface ComposerSettings {
  /** Amostras de MSAA do compositor (o canvas fica sem antisserrilhado próprio). */
  multisampling: number;
  /** Oclusão ambiente N8AO em meia resolução. */
  ambientOcclusion: boolean;
  /** Níveis do desfoque em mipmap do bloom: menos, halo mais curto e mais barato. */
  bloomLevels: number;
}

/** Resolução, em pixels, das sombras de contato do chão e do tampo. */
export interface ContactShadowResolution {
  floor: number;
  desk: number;
}

/** O que cada nível liga. */
export interface QualitySettings {
  /** Nulo desenha direto no canvas, com o antisserrilhado e o tone mapping dele. */
  composer: ComposerSettings | null;
  /** Lado do mapa de sombra da luz principal; 0 desliga a sombra. */
  shadowMapSize: number;
  /** Nulo desliga as sombras de contato. */
  contactShadows: ContactShadowResolution | null;
  /** Densidade de pixels do canvas: mínima e máxima. */
  dpr: [number, number];
  /** Vidro fosco (`backdrop-filter`) nos painéis do site. */
  glass: boolean;
  /** Decalques aditivos de brilho (a luz colorida do quarto); a Baixa fica só com a tinta das luzes. */
  glowDecals: boolean;
  /** Estrelas do projetor na parede, à noite (pontos num shader, aditivos): só a Alta. */
  stars: boolean;
  /** Largura, em pixels, da textura do papel de parede numa tela 16:9 (`wallpaperTextureSize`). */
  wallpaperResolution: number;
  /**
   * De longe, o interior do PC pelo vidro com as peças de verdade (baixadas
   * sob demanda); sem ele, o interior simplificado do gabinete. O modo "Ver
   * por dentro" mostra as peças em qualquer nível.
   */
  interiorDetail: boolean;
}

/**
 * Alto: tudo. Médio: sem a oclusão ambiente (o passe mais caro), com bloom
 * mais curto, MSAA 2x, sombras pela metade e sem as estrelas do projetor.
 * Baixo: sem compositor (nem bloom), sem sombras, sem decalques de brilho,
 * sem estrelas, densidade até 1,5 e sem o desfoque do vidro.
 */
export const QUALITY_SETTINGS: Readonly<Record<QualityLevel, QualitySettings>> = {
  high: {
    composer: { multisampling: 4, ambientOcclusion: true, bloomLevels: 7 },
    shadowMapSize: 1024,
    contactShadows: { floor: 512, desk: 256 },
    dpr: [1, 2],
    glass: true,
    glowDecals: true,
    stars: true,
    wallpaperResolution: 1024,
    interiorDetail: true,
  },
  medium: {
    composer: { multisampling: 2, ambientOcclusion: false, bloomLevels: 5 },
    shadowMapSize: 512,
    contactShadows: { floor: 256, desk: 128 },
    dpr: [1, 1.75],
    glass: true,
    glowDecals: true,
    stars: false,
    wallpaperResolution: 768,
    interiorDetail: true,
  },
  low: {
    composer: null,
    shadowMapSize: 0,
    contactShadows: null,
    dpr: [1, 1.5],
    glass: false,
    glowDecals: false,
    stars: false,
    wallpaperResolution: 384,
    interiorDetail: false,
  },
};

/** O que o automático lê do aparelho. */
export interface DeviceProfile {
  /** `navigator.hardwareConcurrency`; ausente quando o navegador não diz. */
  cores?: number;
  /** `navigator.deviceMemory`, em GB (só Chromium; vem arredondado e até 8). */
  memoryGb?: number;
  /** `pointer: coarse`: celular ou tablet. */
  coarsePointer: boolean;
  /** Tela em pixels CSS e a densidade de pixels. */
  screen: { width: number; height: number; pixelRatio: number };
  /** O navegador deu um contexto WebGL. */
  webgl: boolean;
  /**
   * O contexto só sai sem `failIfMajorPerformanceCaveat`: o navegador avisa
   * que desenha em software ou numa GPU bloqueada.
   */
  performanceCaveat: boolean;
  /** Nome do renderer (`WEBGL_debug_renderer_info`); vazio se o navegador esconde. */
  renderer: string;
}

/** Renderers que desenham na CPU: SwiftShader, llvmpipe, softpipe, WARP. */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render driver/i;

export function isSoftwareRenderer(renderer: string): boolean {
  return SOFTWARE_RENDERER.test(renderer);
}

/** Pixels físicos acima de uma tela 4K pedem o médio. */
const MAX_HIGH_QUALITY_PIXELS = 3840 * 2160;

/**
 * Escolhe o nível pelo aparelho:
 * - baixo: sem WebGL, renderer em software (ou o aviso de desempenho do
 *   navegador), até 2 núcleos ou até 2 GB de memória;
 * - médio: ponteiro grosso (celular, tablet), até 4 núcleos, menos de 8 GB
 *   ou mais pixels físicos que uma tela 4K (com a densidade até 2, como no
 *   alto);
 * - alto: o resto.
 * Informação que o navegador não dá não pesa. `prefers-reduced-motion` não
 * entra: menos movimento não é menos GPU.
 */
export function chooseQualityLevel(profile: DeviceProfile): QualityLevel {
  const { cores, memoryGb } = profile;
  if (
    !profile.webgl ||
    profile.performanceCaveat ||
    isSoftwareRenderer(profile.renderer) ||
    (cores !== undefined && cores <= 2) ||
    (memoryGb !== undefined && memoryGb <= 2)
  ) {
    return "low";
  }
  const density = Math.min(profile.screen.pixelRatio, QUALITY_SETTINGS.high.dpr[1]);
  const physicalPixels = profile.screen.width * profile.screen.height * density * density;
  if (
    profile.coarsePointer ||
    (cores !== undefined && cores <= 4) ||
    (memoryGb !== undefined && memoryGb < 8) ||
    physicalPixels > MAX_HIGH_QUALITY_PIXELS
  ) {
    return "medium";
  }
  return "high";
}

/**
 * O nível que vale: o escolhido ou, no automático, o do aparelho. Depois de
 * uma falha dos efeitos, o baixo, até a pessoa escolher de novo.
 */
export function resolveQualityLevel(
  preference: QualityPreference,
  deviceLevel: QualityLevel,
  effectsFailed: boolean,
): QualityLevel {
  if (effectsFailed) {
    return "low";
  }
  return preference === "auto" ? deviceLevel : preference;
}
