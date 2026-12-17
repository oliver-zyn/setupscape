import { Color, MathUtils, Vector3, type Material, type Mesh, type Object3D } from "three";
import {
  attachScreenGlow,
  setScreenGlowAmount,
  sharedScreenGlow,
  type ScreenGlow,
} from "./screen-glow";
import { isWallpaperMaterial } from "./screen-wallpaper";

/**
 * Luz da cena: "dia" ou "noite". É preferência de quem olha (fica no
 * navegador), fora do JSON da cena e separada do tema do site.
 */
export type LightingMode = "day" | "night";

export const LIGHTING_MODES = ["day", "night"] as const satisfies readonly LightingMode[];

export const DEFAULT_LIGHTING_MODE: LightingMode = "day";

/** Rótulo do botão de cada estado. */
export const LIGHTING_LABELS: Readonly<Record<LightingMode, string>> = {
  day: "Dia",
  night: "Noite",
};

export function isLightingMode(value: unknown): value is LightingMode {
  return value === "day" || value === "night";
}

/**
 * Materiais que acendem, pelo contrato do STYLE_KIT: `emissive_screen`,
 * `emissive_rgb`, `emissive_led`, `emissive_strip` (a lente da fita de LED,
 * com a cor da cena), `emissive_hex` (as faces do painel hexagonal, com a
 * cor dele), `emissive_bar` (a face de luz da barra do monitor, com a cor
 * dela) e `emissive_accent` (o brilho decorativo dos acessórios: a cúpula da
 * luminária cogumelo e os olhos da figura, na cor do GLB). A janela do
 * quarto também é controlada.
 */
export type GlowKind = "screen" | "rgb" | "led" | "strip" | "hex" | "bar" | "accent" | "window";

export const EMISSIVE_PREFIX = "emissive_";

/**
 * O vidro da janela do `room_basic` ainda não segue o prefixo; aceita os
 * dois nomes para quando ele virar `emissive_window`.
 */
const WINDOW_MATERIAL_NAMES: ReadonlySet<string> = new Set([
  "room_basic_glass",
  `${EMISSIVE_PREFIX}window`,
]);

/** Um `Map`, não um objeto: sufixo como `constructor` não acha nada do protótipo. */
const EMISSIVE_SUFFIXES: ReadonlyMap<string, GlowKind> = new Map([
  ["screen", "screen"],
  ["rgb", "rgb"],
  ["led", "led"],
  ["strip", "strip"],
  ["hex", "hex"],
  ["bar", "bar"],
  ["accent", "accent"],
]);

/**
 * O tipo de brilho de um material pelo nome. Sufixo desconhecido depois de
 * `emissive_` fica de fora: o material mantém o brilho do GLB.
 */
export function glowKindOf(materialName: string): GlowKind | null {
  if (WINDOW_MATERIAL_NAMES.has(materialName)) {
    return "window";
  }
  if (!materialName.startsWith(EMISSIVE_PREFIX)) {
    return null;
  }
  return EMISSIVE_SUFFIXES.get(materialName.slice(EMISSIVE_PREFIX.length)) ?? null;
}

/** Cor em hex (sRGB) e intensidade. */
export interface LightSetting {
  color: string;
  intensity: number;
}

export interface BloomSetting {
  intensity: number;
  threshold: number;
  /** Largura da rampa acima do limiar: o brilho entra aos poucos até `threshold + smoothing`. */
  smoothing: number;
}

/** A oclusão ambiente (N8AO): raio, em metros, e força. */
export interface OcclusionSetting {
  radius: number;
  intensity: number;
}

export interface LightingPreset {
  /** Fundo além das paredes. */
  background: string;
  /** Luz de ambiente: céu e chão difusos. */
  ambient: { sky: string; ground: string; intensity: number };
  /** Luz principal, com sombra. */
  key: LightSetting;
  /** Preenchimento quase horizontal pela frente, sem sombra: clareia as paredes. */
  fill: LightSetting;
  /**
   * Recorte (rim), sem sombra: vem da esquerda e de trás, baixo, e desenha o
   * contorno das peças escuras (a cadeira) contra a parede, sem bater nela.
   */
  rim: LightSetting;
  /** Reflexos dos painéis de luz procedurais (`scene.environmentIntensity`). */
  environmentIntensity: number;
  /**
   * Bloom (quando a qualidade tem compositor): força do halo, limiar de
   * luminância e rampa, em HDR antes do tone mapping. De dia, o limiar fica
   * acima do corpo claro das peças e da janela. À noite, fica acima do que a
   * luz comum produz (o tampo e as peças sob a lâmpada e a tela) e abaixo do
   * que acende: o centro das telas, o RGB e a lâmpada.
   */
  bloom: BloomSetting;
  /**
   * Oclusão ambiente (quando a qualidade tem N8AO), de dia e à noite na
   * escala do quarto: o raio do tamanho dos móveis (os cantos, debaixo da
   * mesa), forte, no clima de diorama. O "Ver por dentro" desce para a
   * escala das peças do PC.
   */
  occlusion: OcclusionSetting;
  /**
   * Quanto da área de trabalho desenhada aparece na tela (`screen-glow`), de
   * 0 (a emissão chapada do GLB) a 1 (o degradê escuro com brilho no meio).
   */
  screenGradient: number;
  /** Cor e `emissiveIntensity` de cada material que acende. */
  emissive: Readonly<Record<GlowKind, LightSetting>>;
  /**
   * Luz pontual perto de cada parte que acende (tela, RGB, luminária), para
   * o brilho tingir a mesa e a parede. A janela e as fitas não têm: o brilho
   * das fitas são os decalques (`stripGlow`).
   */
  glow: Readonly<Record<GlowLightKind, LightSetting>>;
  /**
   * Os decalques de brilho da luz do quarto (parede de fundo, alto da parede,
   * parede da esquerda e chão): cor e força aditiva. Sem luz colorida, 0.
   */
  roomGlow: LightSetting;
  /**
   * Os decalques das fitas de LED (chão e parede sob a mesa, halo atrás do
   * monitor, degradê sob a prateleira). Sem fitas, 0.
   */
  stripGlow: LightSetting;
  /** O halo do painel hexagonal na parede atrás dele. Sem painel, 0. */
  hexGlow: LightSetting;
  /** A poça de luz da barra do monitor no tampo, à frente dele. Sem barra, 0. */
  barGlow: LightSetting;
  /**
   * A luz da barra do monitor: um spot sem sombra da face de luz para o
   * tampo, a 4ª luz do orçamento. Sem barra, 0.
   */
  barLight: LightSetting;
  /**
   * O preenchimento do "Ver por dentro": o mesmo spot da barra, emprestado
   * enquanto o modo está aberto (a barra não aparece nele), vindo do lado do
   * vidro para dentro do gabinete, sem sombra. A intensidade é a irradiância
   * no centro do gabinete, como a das direcionais; a cena acha a força do
   * spot pela distância. Fora do modo, 0.
   */
  interiorFill: LightSetting;
  /**
   * Quanto o "Ver por dentro" está aberto, de 0 (fechado) a 1 (aberto), no
   * passo da troca: o spot passa da barra para o preenchimento no meio dela.
   */
  interiorView: number;
}

/** Os tipos que acendem com uma luz pontual de brilho perto deles (o `accent` nunca: só bloom). */
export type GlowLightKind = Exclude<GlowKind, "window" | "strip" | "hex" | "bar" | "accent">;

/** Sem luz colorida no quarto (ou sem fitas): os decalques de brilho apagados. */
const NO_ROOM_GLOW: LightSetting = { color: "#000000", intensity: 0 };

/** A oclusão na escala do quarto, igual de dia e à noite. */
const ROOM_OCCLUSION: OcclusionSetting = { radius: 0.6, intensity: 5 };

/** Cores padrão de emissão do STYLE_KIT. */
const SCREEN_COLOR = "#b8c4ff";
const RGB_COLOR = "#3d5afe";
const LED_COLOR = "#fff1d6";
/**
 * A emissão do `emissive_accent` nos GLBs (coral da paleta): o site mantém a
 * cor do GLB e só ajusta a intensidade; a cor aqui serve para medir o brilho.
 */
export const ACCENT_GLB_COLOR = "#e8735c";
/**
 * Quanto o brilho decorativo acende: de dia só colore (bem abaixo do limiar
 * do bloom); à noite passa um pouco do limiar, com teto (`ACCENT_MAX_LUMINANCE`).
 */
const ACCENT_INTENSITY = { day: 1, night: 5 } as const;
/** Teto da luminância do brilho decorativo à noite: um fio de bloom, abaixo da tela e do RGB. */
export const ACCENT_MAX_LUMINANCE = 1.6;

/**
 * Dia: sol morno pela frente, preenchimento frio nas paredes, recorte na
 * cadeira, reflexos com fundo cinza e janela clara; o sol fica acima do
 * resto, para as sombras darem volume, mas sem estourar o chão.
 * Noite: ambiente azul e baixo, telas, RGB e luminária em destaque.
 */
export const LIGHTING_PRESETS: Readonly<Record<LightingMode, LightingPreset>> = {
  day: {
    background: "#f4f4f2",
    ambient: { sky: "#eef1ff", ground: "#c9a98a", intensity: 0.45 },
    key: { color: "#ffd6a8", intensity: 1.9 },
    fill: { color: "#d8e0f0", intensity: 2.5 },
    rim: { color: "#e6ecff", intensity: 2.8 },
    environmentIntensity: 0.7,
    bloom: { intensity: 0.15, threshold: 1.6, smoothing: 0.35 },
    occlusion: ROOM_OCCLUSION,
    screenGradient: 0,
    emissive: {
      screen: { color: SCREEN_COLOR, intensity: 0.35 },
      rgb: { color: RGB_COLOR, intensity: 0.6 },
      led: { color: LED_COLOR, intensity: 0.5 },
      strip: { color: LED_COLOR, intensity: 0.5 },
      hex: { color: RGB_COLOR, intensity: 0.6 },
      bar: { color: LED_COLOR, intensity: 0.5 },
      accent: { color: ACCENT_GLB_COLOR, intensity: ACCENT_INTENSITY.day },
      window: { color: "#eaf4ff", intensity: 0.85 },
    },
    glow: {
      screen: { color: SCREEN_COLOR, intensity: 0 },
      rgb: { color: RGB_COLOR, intensity: 0 },
      led: { color: "#ffd59c", intensity: 0.05 },
    },
    roomGlow: NO_ROOM_GLOW,
    stripGlow: NO_ROOM_GLOW,
    hexGlow: NO_ROOM_GLOW,
    barGlow: NO_ROOM_GLOW,
    barLight: NO_ROOM_GLOW,
    interiorFill: NO_ROOM_GLOW,
    interiorView: 0,
  },
  night: {
    background: "#11131b",
    ambient: { sky: "#4a5a92", ground: "#1c1826", intensity: 0.45 },
    key: { color: "#8b9fe0", intensity: 0.4 },
    fill: { color: "#6b58b8", intensity: 0.25 },
    rim: { color: "#8b9fe0", intensity: 0.4 },
    environmentIntensity: 0.12,
    bloom: { intensity: 2.2, threshold: 1.3, smoothing: 0.3 },
    occlusion: ROOM_OCCLUSION,
    screenGradient: 1,
    emissive: {
      screen: { color: SCREEN_COLOR, intensity: 5 },
      rgb: { color: RGB_COLOR, intensity: 12 },
      led: { color: LED_COLOR, intensity: 2.2 },
      strip: { color: LED_COLOR, intensity: 2.2 },
      hex: { color: RGB_COLOR, intensity: 6 },
      bar: { color: LED_COLOR, intensity: 2.2 },
      accent: { color: ACCENT_GLB_COLOR, intensity: ACCENT_INTENSITY.night },
      window: { color: "#22356b", intensity: 0.6 },
    },
    glow: {
      screen: { color: "#a9b6ff", intensity: 0.35 },
      rgb: { color: "#4a5cff", intensity: 0.45 },
      led: { color: "#ffc982", intensity: 0.6 },
    },
    roomGlow: NO_ROOM_GLOW,
    stripGlow: NO_ROOM_GLOW,
    hexGlow: NO_ROOM_GLOW,
    barGlow: NO_ROOM_GLOW,
    barLight: NO_ROOM_GLOW,
    interiorFill: NO_ROOM_GLOW,
    interiorView: 0,
  },
};

/** Duração da troca entre dia e noite. */
export const LIGHTING_TRANSITION_MS = 700;

/** Quanto da troca de luz já passou, de 0 a 1, com início e fim suaves. */
export function lightingTransitionProgress(elapsedMs: number): number {
  return MathUtils.smoothstep(elapsedMs, 0, LIGHTING_TRANSITION_MS);
}

const mixA = new Color();
const mixB = new Color();

/** Cor entre duas outras, misturada no espaço linear; volta em hex sRGB. */
export function mixColor(from: string, to: string, progress: number): string {
  mixA.set(from);
  mixB.set(to);
  return `#${mixA.lerp(mixB, progress).getHexString()}`;
}

function mixSetting(from: LightSetting, to: LightSetting, progress: number): LightSetting {
  return {
    color: mixColor(from.color, to.color, progress),
    intensity: MathUtils.lerp(from.intensity, to.intensity, progress),
  };
}

function mixRecord<K extends string>(
  from: Readonly<Record<K, LightSetting>>,
  to: Readonly<Record<K, LightSetting>>,
  progress: number,
): Record<K, LightSetting> {
  const mixed = {} as Record<K, LightSetting>;
  for (const key of Object.keys(to) as K[]) {
    mixed[key] = mixSetting(from[key], to[key], progress);
  }
  return mixed;
}

/** Estado da luz entre dois outros; `progress` vai de 0 a 1. */
export function mixPresets(
  from: LightingPreset,
  to: LightingPreset,
  progress: number,
): LightingPreset {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  return {
    background: mixColor(from.background, to.background, progress),
    ambient: {
      sky: mixColor(from.ambient.sky, to.ambient.sky, progress),
      ground: mixColor(from.ambient.ground, to.ambient.ground, progress),
      intensity: MathUtils.lerp(from.ambient.intensity, to.ambient.intensity, progress),
    },
    key: mixSetting(from.key, to.key, progress),
    fill: mixSetting(from.fill, to.fill, progress),
    rim: mixSetting(from.rim, to.rim, progress),
    environmentIntensity: MathUtils.lerp(
      from.environmentIntensity,
      to.environmentIntensity,
      progress,
    ),
    bloom: {
      intensity: MathUtils.lerp(from.bloom.intensity, to.bloom.intensity, progress),
      threshold: MathUtils.lerp(from.bloom.threshold, to.bloom.threshold, progress),
      smoothing: MathUtils.lerp(from.bloom.smoothing, to.bloom.smoothing, progress),
    },
    occlusion: {
      radius: MathUtils.lerp(from.occlusion.radius, to.occlusion.radius, progress),
      intensity: MathUtils.lerp(from.occlusion.intensity, to.occlusion.intensity, progress),
    },
    screenGradient: MathUtils.lerp(from.screenGradient, to.screenGradient, progress),
    emissive: mixRecord(from.emissive, to.emissive, progress),
    glow: mixRecord(from.glow, to.glow, progress),
    roomGlow: mixSetting(from.roomGlow, to.roomGlow, progress),
    stripGlow: mixSetting(from.stripGlow, to.stripGlow, progress),
    hexGlow: mixSetting(from.hexGlow, to.hexGlow, progress),
    barGlow: mixSetting(from.barGlow, to.barGlow, progress),
    barLight: mixSetting(from.barLight, to.barLight, progress),
    interiorFill: mixSetting(from.interiorFill, to.interiorFill, progress),
    interiorView: MathUtils.lerp(from.interiorView, to.interiorView, progress),
  };
}

/** Luz colorida do quarto, como a cena guarda (`ambiente`): cor `#rrggbb` e intensidade de 0 a 1. */
export interface RoomLight {
  cor: string;
  intensidade: number;
}

/** Quanto a cor do quarto pesa em cada luz, com a intensidade no máximo (1). */
export interface RoomTint {
  /** Fração da cor no céu da hemisférica; o chão dela leva `groundShare` disso. */
  ambient: number;
  /** Fração da cor no preenchimento e no recorte (as direcionais sem sombra). */
  fill: number;
  rim: number;
  /** Quanto a hemisférica e o preenchimento sobem: à noite, a cor ilumina o quarto. */
  boost: number;
  /** Força dos decalques aditivos, antes do teto de luminância. */
  glow: number;
}

/**
 * Dia: um toque (a cor só tinge a parede). Noite: a cor domina o quarto, sem
 * mexer na luz principal (a das sombras) nem nas luzes de brilho.
 */
export const ROOM_TINT: Readonly<Record<LightingMode, RoomTint>> = {
  day: { ambient: 0.16, fill: 0.1, rim: 0.08, boost: 0, glow: 0.1 },
  night: { ambient: 0.85, fill: 0.8, rim: 0.65, boost: 0.6, glow: 0.6 },
};

/** O chão da hemisférica (o que a luz do quarto rebate de baixo) leva só parte da cor. */
const ROOM_TINT_GROUND_SHARE = 0.6;

/**
 * Teto da luminância (HDR, linear) que os decalques somam no ponto mais
 * forte, com qualquer cor: uma cor clara (branco quente, âmbar) brilha tanto
 * quanto o roxo, e a soma com a parede fica bem abaixo do limiar do bloom.
 */
export const ROOM_GLOW_MAX_LUMINANCE = 0.14;

const luminanceColor = new Color();

/**
 * Luminância de uma cor hex (sRGB) no espaço linear, com os pesos do Rec. 709:
 * a mesma conta do limiar do bloom.
 */
export function linearLuminance(hex: string): number {
  const { r, g, b } = luminanceColor.set(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * O estado de luz com a luz colorida do quarto: a cor entra na hemisférica e
 * nas duas direcionais sem sombra (preenchimento e recorte) e acende os
 * decalques, na medida do `tint` (dia ou noite) vezes a intensidade. Sem luz
 * (ou com intensidade 0), devolve o próprio `preset`: a cena fica como era.
 */
export function withRoomLight(
  preset: LightingPreset,
  tint: RoomTint,
  light: RoomLight | undefined,
): LightingPreset {
  if (!light || !(light.intensidade > 0)) {
    return preset;
  }
  const amount = Math.min(light.intensidade, 1);
  const { cor } = light;
  const boost = 1 + tint.boost * amount;
  const luminance = linearLuminance(cor);
  const glowCap = luminance > 0 ? ROOM_GLOW_MAX_LUMINANCE / luminance : Number.POSITIVE_INFINITY;
  return {
    ...preset,
    ambient: {
      sky: mixColor(preset.ambient.sky, cor, tint.ambient * amount),
      ground: mixColor(preset.ambient.ground, cor, tint.ambient * amount * ROOM_TINT_GROUND_SHARE),
      intensity: preset.ambient.intensity * boost,
    },
    fill: {
      color: mixColor(preset.fill.color, cor, tint.fill * amount),
      intensity: preset.fill.intensity * boost,
    },
    rim: { color: mixColor(preset.rim.color, cor, tint.rim * amount), intensity: preset.rim.intensity },
    roomGlow: { color: cor, intensity: Math.min(tint.glow * amount, glowCap) },
  };
}

/** O estado de luz de um modo com a luz do quarto da cena (ausente, o preset do modo). */
export function roomLightingPreset(mode: LightingMode, light: RoomLight | undefined): LightingPreset {
  return withRoomLight(LIGHTING_PRESETS[mode], ROOM_TINT[mode], light);
}

/** Quanto as fitas de LED acendem em cada modo, antes dos tetos de luminância. */
export interface StripTint {
  /** `emissiveIntensity` da lente (`emissive_strip`). */
  emissive: number;
  /** Teto da luminância (HDR, linear) da lente, com qualquer cor. */
  maxEmissiveLuminance: number;
  /** Força dos decalques das fitas. */
  glow: number;
}

/**
 * Dia: a lente só colore a fita e os decalques quase somem, abaixo do limiar
 * do bloom. Noite: a lente passa um pouco do limiar (um fio de bloom, como
 * o anel das ventoinhas) e os decalques pintam o chão e a parede.
 */
export const STRIP_TINT: Readonly<Record<LightingMode, StripTint>> = {
  day: { emissive: 1.2, maxEmissiveLuminance: 0.8, glow: 0.04 },
  night: { emissive: 10, maxEmissiveLuminance: 1.9, glow: 0.7 },
};

/**
 * Teto da luminância (HDR, linear) de um decalque das fitas no ponto mais
 * forte, com qualquer cor: o chão sob a mesa e a parede atrás do monitor
 * acendem sem chegar ao limiar do bloom.
 */
export const STRIP_GLOW_MAX_LUMINANCE = 0.18;

/**
 * Quantos decalques das fitas um ponto pode somar no máximo: a cena tem no
 * máximo 2 monitores (`SLOTS.monitor.maxItems`), então até 2 halos (peso 1
 * cada) se cruzam entre eles; na parede de fundo, o pé da parede (peso 0,6)
 * fica abaixo de 0,76 m, longe do degradê sob a prateleira (peso 0,6, acima
 * de 1,1 m), então só um dos dois soma com os halos; o chão sob a mesa (peso
 * 1) fica em outro plano. Pior caso: 1 + 1 + 0,6 = 2,6, arredondado para 3.
 */
export const STRIP_GLOW_STACK = 3;

/** Intensidade que leva a cor até no máximo `maxLuminance`. */
function capped(intensity: number, color: string, maxLuminance: number): number {
  const luminance = linearLuminance(color);
  return luminance > 0 ? Math.min(intensity, maxLuminance / luminance) : intensity;
}

/**
 * O estado de luz com as fitas de LED acesas, na cor delas: a lente
 * (`emissive.strip`) e os decalques (`stripGlow`), na medida do `tint`, com
 * os tetos de luminância. Sem fitas (`null`), devolve o próprio `preset`.
 */
export function withLedStrips(preset: LightingPreset, tint: StripTint, color: string | null): LightingPreset {
  if (color === null) {
    return preset;
  }
  return {
    ...preset,
    emissive: {
      ...preset.emissive,
      strip: { color, intensity: capped(tint.emissive, color, tint.maxEmissiveLuminance) },
    },
    stripGlow: { color, intensity: capped(tint.glow, color, STRIP_GLOW_MAX_LUMINANCE) },
  };
}

/** Quanto o RGB do gabinete acende com uma cor escolhida, antes dos tetos de luminância. */
export interface RgbTint {
  /** `emissiveIntensity` dos anéis das ventoinhas e das faixas (`emissive_rgb`). */
  emissive: number;
  /** Teto da luminância (HDR, linear) da emissão, com qualquer cor. */
  maxEmissiveLuminance: number;
  /** Intensidade da luz de brilho do RGB, antes de `RGB_GLOW_MAX_LUMINANCE`. */
  glow: number;
}

/**
 * Com uma cor escolhida, as mesmas forças do azul padrão: de dia o anel só
 * colore, abaixo do limiar do bloom; à noite passa dele (o bloom acende) e a
 * luz de brilho tinge a mesa. Os tetos deixam o azul padrão (luminância de
 * 1,85 à noite) como está e seguram as cores claras (branco, amarelo) na
 * mesma altura dele: o bloom não estoura.
 */
export const RGB_TINT: Readonly<Record<LightingMode, RgbTint>> = {
  day: {
    emissive: LIGHTING_PRESETS.day.emissive.rgb.intensity,
    maxEmissiveLuminance: 0.8,
    glow: LIGHTING_PRESETS.day.glow.rgb.intensity,
  },
  night: {
    emissive: LIGHTING_PRESETS.night.emissive.rgb.intensity,
    maxEmissiveLuminance: 1.9,
    glow: LIGHTING_PRESETS.night.glow.rgb.intensity,
  },
};

/**
 * Qualidade Baixa (sem bloom), com uma cor escolhida: só a cor na malha, de
 * dia e à noite, sem brilho e sem a luz de brilho.
 */
export const RGB_FLAT_TINT: RgbTint = { emissive: 0.6, maxEmissiveLuminance: 0.8, glow: 0 };

/**
 * Teto da luminância (linear) da luz de brilho do RGB, com qualquer cor: um
 * pouco acima da do azul padrão à noite (0,07), para o branco tingir a mesa
 * como o azul tinge.
 */
export const RGB_GLOW_MAX_LUMINANCE = 0.1;

/** O RGB do gabinete com uma cor escolhida (`config.rgb` do PC). */
export interface PcRgbLight {
  color: string;
  /** A qualidade desenha o brilho (bloom e luz de brilho); na Baixa, só a cor na malha. */
  glow: boolean;
}

/**
 * O estado de luz com o RGB do gabinete na cor escolhida: a emissão dos anéis
 * e das faixas (`emissive.rgb`) e a luz de brilho (`glow.rgb`), na medida do
 * `tint`, com os tetos de luminância. Sem cor (`null`), devolve o próprio
 * `preset`: o azul padrão, como antes da escolha.
 */
export function withPcRgb(preset: LightingPreset, tint: RgbTint, color: string | null): LightingPreset {
  if (color === null) {
    return preset;
  }
  return {
    ...preset,
    emissive: {
      ...preset.emissive,
      rgb: { color, intensity: capped(tint.emissive, color, tint.maxEmissiveLuminance) },
    },
    glow: { ...preset.glow, rgb: { color, intensity: capped(tint.glow, color, RGB_GLOW_MAX_LUMINANCE) } },
  };
}

/**
 * Quanto o painel hexagonal acende em cada modo, antes dos tetos: de dia as
 * faces só colorem, abaixo do limiar do bloom, e o halo quase some; à noite
 * as faces passam do limiar (o bloom acende, como na lente das fitas) e o
 * halo pinta a parede atrás do painel. Nenhuma luz pontual: o brilho é a
 * emissão, o bloom e o halo.
 */
export const HEX_TINT: Readonly<Record<LightingMode, StripTint>> = {
  day: { emissive: 1.2, maxEmissiveLuminance: 0.8, glow: 0.05 },
  night: { emissive: 9, maxEmissiveLuminance: 1.9, glow: 0.65 },
};

/**
 * Teto da luminância (HDR, linear) do halo do painel no ponto mais forte,
 * com qualquer cor: a parede atrás dele acende sem chegar ao limiar do bloom,
 * mesmo somada à luz do quarto e às fitas.
 */
export const HEX_GLOW_MAX_LUMINANCE = 0.14;

/**
 * O estado de luz com o painel hexagonal aceso, na cor dele: as faces
 * (`emissive.hex`) e o halo (`hexGlow`), na medida do `tint`, com os tetos de
 * luminância. Sem painel (`null`), devolve o próprio `preset`.
 */
export function withHexPanel(preset: LightingPreset, tint: StripTint, color: string | null): LightingPreset {
  if (color === null) {
    return preset;
  }
  return {
    ...preset,
    emissive: {
      ...preset.emissive,
      hex: { color, intensity: capped(tint.emissive, color, tint.maxEmissiveLuminance) },
    },
    hexGlow: { color, intensity: capped(tint.glow, color, HEX_GLOW_MAX_LUMINANCE) },
  };
}

/** Quanto a barra de luz do monitor acende em cada modo, antes dos tetos de luminância. */
export interface BarTint {
  /** `emissiveIntensity` da face de luz (`emissive_bar`). */
  emissive: number;
  /** Teto da luminância (HDR, linear) da face, com qualquer cor. */
  maxEmissiveLuminance: number;
  /** Força da poça de luz no tampo (o decalque). */
  glow: number;
  /** Intensidade do spot que ilumina o tampo, antes de `BAR_LIGHT_MAX_LUMINANCE`. */
  light: number;
}

/**
 * Dia: a face só colore a barra (abaixo do limiar do bloom), o spot clareia
 * de leve o tampo sob o sol e a poça quase some. Noite: a face passa um
 * pouco do limiar (um fio de bloom, como a lente das fitas), o spot desenha
 * a poça morna na mesa e o decalque a reforça.
 */
export const BAR_TINT: Readonly<Record<LightingMode, BarTint>> = {
  day: { emissive: 1.2, maxEmissiveLuminance: 0.8, glow: 0.04, light: 0.15 },
  night: { emissive: 10, maxEmissiveLuminance: 1.9, glow: 0.5, light: 0.6 },
};

/**
 * Teto da luminância (HDR, linear) da poça de luz no ponto mais forte, com
 * qualquer cor: o tampo acende sem chegar ao limiar do bloom.
 */
export const BAR_GLOW_MAX_LUMINANCE = 0.12;
/**
 * Teto da luminância (linear) do spot da barra, com qualquer cor: a branca
 * quente padrão (luminância perto de 0,9) passa inteira; cores mais claras
 * que ela, não.
 */
export const BAR_LIGHT_MAX_LUMINANCE = 0.55;

/**
 * O estado de luz com a barra do monitor acesa, na cor dela: a face
 * (`emissive.bar`), a poça no tampo (`barGlow`) e o spot (`barLight`), na
 * medida do `tint`, com os tetos de luminância. Sem barra (`null`), devolve o
 * próprio `preset`.
 */
export function withLightBar(preset: LightingPreset, tint: BarTint, color: string | null): LightingPreset {
  if (color === null) {
    return preset;
  }
  return {
    ...preset,
    emissive: {
      ...preset.emissive,
      bar: { color, intensity: capped(tint.emissive, color, tint.maxEmissiveLuminance) },
    },
    barGlow: { color, intensity: capped(tint.glow, color, BAR_GLOW_MAX_LUMINANCE) },
    barLight: { color, intensity: capped(tint.light, color, BAR_LIGHT_MAX_LUMINANCE) },
  };
}

/** Quanto o "Ver por dentro" clareia o interior do gabinete em cada modo. */
export interface InteriorTint {
  /** O preenchimento pelo lado do vidro (`interiorFill`): cor e irradiância no centro do gabinete. */
  fill: LightSetting;
  /** Quanto a hemisférica sobe (multiplica a intensidade dela). */
  ambient: number;
  /** Quanto os reflexos sobem (multiplica o `environmentIntensity`): desenham o contorno das peças pretas. */
  environment: number;
  /**
   * A oclusão na escala das peças: com a do quarto (~0,6 m, mais que o
   * gabinete de ~0,45 m), o interior inteiro escurecia na Alta.
   */
  occlusion: OcclusionSetting;
}

/** A oclusão do "Ver por dentro": o vão entre a placa de vídeo e a placa-mãe, mais leve. */
const INTERIOR_OCCLUSION: OcclusionSetting = { radius: 0.08, intensity: 3 };

/**
 * Dia: uma luz branca e neutra pelo vidro, como a de uma foto de produto,
 * com mais ambiente e reflexos: as peças pretas saem do fundo do gabinete,
 * mesmo na sombra da caixa e da mesa (a luz principal fica como está), e as
 * brancas não estouram. Noite: um preenchimento frio e baixo e mais
 * reflexo, sem mexer no ambiente; a emissão do RGB e o bloom não mudam, e
 * nem com a luz do quarto no máximo a luz comum chega ao limiar dele: as
 * ventoinhas brilham como antes.
 */
export const INTERIOR_TINT: Readonly<Record<LightingMode, InteriorTint>> = {
  day: {
    fill: { color: "#f2f4ff", intensity: 1.8 },
    ambient: 1.5,
    environment: 1.5,
    occlusion: INTERIOR_OCCLUSION,
  },
  night: {
    fill: { color: "#a9b8f0", intensity: 1 },
    ambient: 1,
    environment: 2.5,
    occlusion: INTERIOR_OCCLUSION,
  },
};

/**
 * O estado de luz com o "Ver por dentro" aberto: o preenchimento pelo vidro
 * (`interiorFill`), mais ambiente e mais reflexos e a oclusão na escala das
 * peças, na medida do `tint`. Emissão e bloom ficam como estão. Fechado,
 * devolve o próprio `preset`.
 */
export function withInteriorView(preset: LightingPreset, tint: InteriorTint, open: boolean): LightingPreset {
  if (!open) {
    return preset;
  }
  return {
    ...preset,
    ambient: { ...preset.ambient, intensity: preset.ambient.intensity * tint.ambient },
    environmentIntensity: preset.environmentIntensity * tint.environment,
    occlusion: tint.occlusion,
    interiorFill: tint.fill,
    interiorView: 1,
  };
}

/** Com quem fica o spot (a barra ou o preenchimento do "Ver por dentro") e quanto da força dele. */
export interface SpotHandover {
  fill: boolean;
  share: number;
}

/**
 * A passagem do spot na troca do "Ver por dentro" (`interiorView`): até o
 * meio, a barra, apagando; depois, o preenchimento, acendendo. Uma luz só
 * não faz as duas ao mesmo tempo, e assim nenhuma salta.
 */
export function spotHandover(interiorView: number): SpotHandover {
  return { fill: interiorView > 0.5, share: Math.min(1, Math.abs(2 * interiorView - 1)) };
}

/**
 * O estado de luz da cena num modo: a luz do quarto (`ambiente`), as fitas
 * de LED na cor delas (`null` sem fitas), o RGB do gabinete na cor escolhida
 * (`null` sem escolha), o painel hexagonal na cor dele (`null` sem painel), a
 * barra de luz do monitor na cor dela (`null` sem barra) e o "Ver por
 * dentro" (`interior`). Sem nenhum deles, o preset do modo.
 */
export function sceneLightingPreset(
  mode: LightingMode,
  light: RoomLight | undefined,
  stripColor: string | null,
  rgb: PcRgbLight | null = null,
  hexColor: string | null = null,
  barColor: string | null = null,
  interior = false,
): LightingPreset {
  const lit = withLightBar(
    withHexPanel(
      withLedStrips(roomLightingPreset(mode, light), STRIP_TINT[mode], stripColor),
      HEX_TINT[mode],
      hexColor,
    ),
    BAR_TINT[mode],
    barColor,
  );
  const colored = rgb === null ? lit : withPcRgb(lit, rgb.glow ? RGB_TINT[mode] : RGB_FLAT_TINT, rgb.color);
  return withInteriorView(colored, INTERIOR_TINT[mode], interior);
}

/**
 * Limite de cima da luminância (HDR, linear) de uma superfície branca e fosca
 * só sob as luzes (sem decalque): virada para a hemisférica, a principal, o
 * preenchimento, o recorte, o spot da barra e o preenchimento do "Ver por
 * dentro" de uma vez. O do "Ver por dentro" conta a irradiância do centro do
 * gabinete vezes `interiorFillGain`: 1 serve para a mesa e as paredes (onde
 * ficam os decalques), não mais perto da luz que o centro; no gabinete, a
 * parte mais perto da luz recebe mais (o ganho dela vem da geometria, em
 * `interior-light`).
 */
export function lambertLuminanceBound(preset: LightingPreset, interiorFillGain = 1): number {
  const lambert =
    Math.max(linearLuminance(preset.ambient.sky), linearLuminance(preset.ambient.ground)) *
      preset.ambient.intensity +
    linearLuminance(preset.key.color) * preset.key.intensity +
    linearLuminance(preset.fill.color) * preset.fill.intensity +
    linearLuminance(preset.rim.color) * preset.rim.intensity +
    linearLuminance(preset.barLight.color) * preset.barLight.intensity +
    linearLuminance(preset.interiorFill.color) * preset.interiorFill.intensity * interiorFillGain;
  return lambert / Math.PI;
}

/**
 * Limite de cima da luminância (HDR, linear) de uma superfície branca e fosca
 * sob todas as luzes (`lambertLuminanceBound`, com o preenchimento do "Ver
 * por dentro" como na mesa) e os decalques no ponto mais forte (os do
 * quarto, até `STRIP_GLOW_STACK` das fitas, o halo do painel hexagonal e a
 * poça da barra do monitor). Nenhuma superfície real recebe tudo isso; serve
 * para provar que a luz do quarto, as fitas, o painel, a barra e o "Ver por
 * dentro" não acendem o bloom.
 */
export function lightingLuminanceBound(preset: LightingPreset): number {
  return (
    lambertLuminanceBound(preset) +
    linearLuminance(preset.roomGlow.color) * preset.roomGlow.intensity +
    linearLuminance(preset.stripGlow.color) * preset.stripGlow.intensity * STRIP_GLOW_STACK +
    linearLuminance(preset.hexGlow.color) * preset.hexGlow.intensity +
    linearLuminance(preset.barGlow.color) * preset.barGlow.intensity
  );
}

/** O que o site ajusta num material que acende. */
export interface EmissiveMaterial {
  name: string;
  emissive: Color;
  emissiveIntensity: number;
}

export function isEmissiveMaterial(material: Material): material is Material & EmissiveMaterial {
  const candidate = material as Partial<EmissiveMaterial>;
  return candidate.emissive?.isColor === true && typeof candidate.emissiveIntensity === "number";
}

const settingColor = new Color();

/**
 * Põe a cor e a intensidade de emissão; diz se algo mudou. Com `keepColor`
 * (o `emissive_accent`), só a intensidade: a cor fica a do GLB.
 */
export function applyEmissive(material: EmissiveMaterial, setting: LightSetting, keepColor = false): boolean {
  if (keepColor) {
    if (material.emissiveIntensity === setting.intensity) return false;
    material.emissiveIntensity = setting.intensity;
    return true;
  }
  settingColor.set(setting.color);
  if (
    material.emissive.equals(settingColor) &&
    material.emissiveIntensity === setting.intensity
  ) {
    return false;
  }
  material.emissive.copy(settingColor);
  material.emissiveIntensity = setting.intensity;
  return true;
}

/**
 * Força da emissão da tela com papel de parede de dia e à noite. A emissão é
 * branca (as cores são as do papel) e o ponto mais claro do papel
 * (`WALLPAPER_MAX_LUMINANCE`) fica abaixo do limiar do bloom de dia e mal
 * encosta nele à noite.
 */
export const WALLPAPER_INTENSITY = { day: 0.9, night: 2.2 } as const;

/**
 * A emissão da tela com papel a partir da emissão da tela padrão: na mesma
 * altura da troca entre o dia e a noite, entre as duas forças do papel.
 */
export function wallpaperEmissive(screen: LightSetting): LightSetting {
  const day = LIGHTING_PRESETS.day.emissive.screen.intensity;
  const night = LIGHTING_PRESETS.night.emissive.screen.intensity;
  const progress = MathUtils.clamp((screen.intensity - day) / (night - day), 0, 1);
  return {
    color: "#ffffff",
    intensity: MathUtils.lerp(WALLPAPER_INTENSITY.day, WALLPAPER_INTENSITY.night, progress),
  };
}

/**
 * Centro, no mundo, das malhas de cada tipo que acende; ausente se não há
 * nenhuma. Os vetores são reaproveitados de um quadro para o outro.
 */
export type GlowCenters = Partial<Record<GlowKind, Vector3>>;

const ALL_GLOW_KINDS = [
  "screen",
  "rgb",
  "led",
  "strip",
  "hex",
  "bar",
  "accent",
  "window",
] as const satisfies readonly GlowKind[];

/**
 * Estado reaproveitado entre quadros, para a sincronização não alocar nada:
 * somas e contagens por tipo, um vetor de rascunho, a função de visita, o
 * último estado de luz posto em cada material e a textura das telas.
 */
export interface GlowSyncState {
  readonly centers: GlowCenters;
  readonly totals: Readonly<Record<GlowKind, Vector3>>;
  readonly counts: Record<GlowKind, number>;
  readonly scratch: Vector3;
  /** Material que já recebeu este estado de luz não é ajustado de novo. */
  readonly applied: WeakMap<Material, LightingPreset>;
  /** A área de trabalho das telas (`screenGradient`). */
  readonly screenGlow: ScreenGlow;
  preset: LightingPreset | null;
  readonly visit: (object: Object3D) => void;
}

export function createGlowSyncState(screenGlow: ScreenGlow = sharedScreenGlow()): GlowSyncState {
  const state: GlowSyncState = {
    centers: {},
    totals: {
      screen: new Vector3(),
      rgb: new Vector3(),
      led: new Vector3(),
      strip: new Vector3(),
      hex: new Vector3(),
      bar: new Vector3(),
      accent: new Vector3(),
      window: new Vector3(),
    },
    counts: { screen: 0, rgb: 0, led: 0, strip: 0, hex: 0, bar: 0, accent: 0, window: 0 },
    scratch: new Vector3(),
    applied: new WeakMap(),
    screenGlow,
    preset: null,
    visit: (object) => {
      if (!isMesh(object)) {
        return;
      }
      if (Array.isArray(object.material)) {
        for (const material of object.material) {
          visitMaterial(state, object, material);
        }
      } else {
        visitMaterial(state, object, object.material);
      }
    },
  };
  return state;
}

/**
 * Percorre a parte visível da cena (um `part_*` escondido esconde as malhas
 * filhas), aplica o estado da luz aos materiais que acendem (achados pelo
 * nome) e devolve o centro das malhas de cada tipo, para as luzes de brilho.
 * Material compartilhado entre malhas é ajustado uma vez só, e só quando o
 * estado de luz muda (a cada quadro de uma troca). As telas recebem a textura
 * da área de trabalho, redesenhada quando o `screenGradient` muda. Sem nenhum
 * material desses (GLBs antigos ou caixas), não faz nada. Quem chama a cada
 * quadro passa o mesmo `state`, para não alocar.
 */
export function syncGlowMaterials(
  root: Object3D,
  preset: LightingPreset,
  state: GlowSyncState = createGlowSyncState(),
): GlowCenters {
  for (const kind of ALL_GLOW_KINDS) {
    state.totals[kind].set(0, 0, 0);
    state.counts[kind] = 0;
  }
  state.preset = preset;
  root.traverseVisible(state.visit);
  state.preset = null;
  if (state.counts.screen > 0) {
    setScreenGlowAmount(state.screenGlow, preset.screenGradient);
  }

  for (const kind of ALL_GLOW_KINDS) {
    const count = state.counts[kind];
    if (count > 0) {
      state.centers[kind] = state.totals[kind].divideScalar(count);
    } else {
      delete state.centers[kind];
    }
  }
  return state.centers;
}

function visitMaterial(state: GlowSyncState, mesh: Mesh, material: Material) {
  const preset = state.preset;
  const kind = glowKindOf(material.name);
  if (!preset || !kind || !isEmissiveMaterial(material)) {
    return;
  }
  const wallpaper = isWallpaperMaterial(material);
  if (kind === "screen" && !wallpaper) {
    attachScreenGlow(mesh.geometry, material, state.screenGlow);
  }
  if (state.applied.get(material) !== preset) {
    applyEmissive(material, wallpaper ? wallpaperEmissive(preset.emissive.screen) : preset.emissive[kind], kind === "accent");
    state.applied.set(material, preset);
  }
  state.totals[kind].add(worldCenterOf(mesh, state.scratch));
  state.counts[kind] += 1;
}

function worldCenterOf(mesh: Mesh, target: Vector3): Vector3 {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry;
  if (!geometry.boundingSphere) {
    geometry.computeBoundingSphere();
  }
  const center = geometry.boundingSphere?.center;
  return center ? target.copy(center).applyMatrix4(mesh.matrixWorld) : target.setFromMatrixPosition(mesh.matrixWorld);
}

function isMesh(object: Object3D): object is Mesh {
  return (object as Partial<Mesh>).isMesh === true;
}
