import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshLambertMaterial,
  MeshNormalMaterial,
  MeshPhongMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { LIGHT_COLORS } from "@/lib/panel/colors";
import {
  applyEmissive,
  createGlowSyncState,
  DEFAULT_LIGHTING_MODE,
  glowKindOf,
  INTERIOR_TINT,
  isEmissiveMaterial,
  isLightingMode,
  LIGHTING_PRESETS,
  LIGHTING_TRANSITION_MS,
  lightingLuminanceBound,
  lightingTransitionProgress,
  linearLuminance,
  mixColor,
  mixPresets,
  RGB_FLAT_TINT,
  RGB_GLOW_MAX_LUMINANCE,
  RGB_TINT,
  ROOM_GLOW_MAX_LUMINANCE,
  ROOM_TINT,
  roomLightingPreset,
  sceneLightingPreset,
  spotHandover,
  STRIP_GLOW_MAX_LUMINANCE,
  STRIP_GLOW_STACK,
  STRIP_TINT,
  syncGlowMaterials,
  withInteriorView,
  withPcRgb,
  withRoomLight,
  type LightingMode,
  type LightingPreset,
} from "./lighting";
import { createScreenGlow, desktopColorAt } from "./screen-glow";

const { day, night } = LIGHTING_PRESETS;

function namedMaterial(name: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ emissive: "#ffffff" });
  material.name = name;
  return material;
}

function meshAt(material: MeshStandardMaterial | MeshStandardMaterial[], x: number, y: number, z: number) {
  const mesh = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Anota cada escrita em `emissiveIntensity`, para ver quantas vezes o material foi ajustado. */
function recordIntensityWrites(material: MeshStandardMaterial): number[] {
  let value = material.emissiveIntensity;
  const writes: number[] = [];
  Object.defineProperty(material, "emissiveIntensity", {
    configurable: true,
    get: () => value,
    set: (next: number) => {
      writes.push(next);
      value = next;
    },
  });
  return writes;
}

/** Todas as cores em hex dos presets, para conferir ida e volta sem desvio. */
function presetColors(): string[] {
  return [day, night].flatMap((preset) => [
    preset.background,
    preset.ambient.sky,
    preset.ambient.ground,
    preset.key.color,
    preset.fill.color,
    preset.rim.color,
    ...Object.values(preset.emissive).map((setting) => setting.color),
    ...Object.values(preset.glow).map((setting) => setting.color),
  ]);
}

describe("modos de luz", () => {
  it("o padrão é dia e só dia e noite valem", () => {
    expect(DEFAULT_LIGHTING_MODE).toBe("day");
    expect(isLightingMode("day")).toBe(true);
    expect(isLightingMode("night")).toBe(true);
    expect(isLightingMode("dusk")).toBe(false);
    expect(isLightingMode(null)).toBe(false);
  });
});

describe("presets", () => {
  it("a noite tem menos luz de ambiente, principal, reflexo e recorte que o dia", () => {
    // De dia, o ambiente vem sobretudo dos reflexos (fundo cinza do mapa).
    expect(night.ambient.intensity).toBeLessThanOrEqual(day.ambient.intensity);
    expect(night.environmentIntensity).toBeLessThan(day.environmentIntensity / 4);
    expect(night.key.intensity).toBeLessThan(day.key.intensity / 4);
    expect(night.rim.intensity).toBeLessThan(day.rim.intensity / 4);
  });

  it("de dia o sol não domina: preenchimento e recorte somam perto dele, para a cadeira e a parede não sumirem", () => {
    expect(day.fill.intensity).toBeGreaterThan(day.key.intensity);
    expect(day.rim.intensity).toBeGreaterThan(day.key.intensity);
    expect(day.key.intensity).toBeLessThan(2.5);
  });

  it("à noite telas, RGB e luminária brilham mais e acendem a luz de brilho", () => {
    for (const kind of ["screen", "rgb", "led"] as const) {
      expect(night.emissive[kind].intensity).toBeGreaterThan(day.emissive[kind].intensity * 2);
      expect(night.glow[kind].intensity).toBeGreaterThan(day.glow[kind].intensity);
    }
    expect(day.glow.screen.intensity).toBe(0);
    expect(day.glow.rgb.intensity).toBe(0);
  });

  it("usa as cores de emissão padrão de docs/MODELOS_3D.md", () => {
    for (const preset of [day, night]) {
      expect(preset.emissive.screen.color).toBe("#b8c4ff");
      expect(preset.emissive.rgb.color).toBe("#3d5afe");
      expect(preset.emissive.led.color).toBe("#fff1d6");
    }
  });

  it("o fundo de dia é o hex que a regressão visual (e2e) procura nas bordas", () => {
    expect(day.background).toBe("#f4f4f2");
  });

  it("a janela é clara de dia e escura à noite", () => {
    const luminance = (hex: string) => {
      const { r, g, b } = new Color(hex);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    expect(luminance(day.emissive.window.color)).toBeGreaterThan(0.8);
    expect(luminance(night.emissive.window.color)).toBeLessThan(0.1);
  });
});

describe("transição", () => {
  it("começa em 0, termina em 1 e é suave no meio", () => {
    expect(lightingTransitionProgress(0)).toBe(0);
    expect(lightingTransitionProgress(-10)).toBe(0);
    expect(lightingTransitionProgress(LIGHTING_TRANSITION_MS / 2)).toBeCloseTo(0.5);
    expect(lightingTransitionProgress(LIGHTING_TRANSITION_MS)).toBe(1);
    expect(lightingTransitionProgress(LIGHTING_TRANSITION_MS * 3)).toBe(1);
    expect(lightingTransitionProgress(LIGHTING_TRANSITION_MS * 0.1)).toBeLessThan(0.1);
  });

  it("o bloom quase some de dia e acende à noite só acima do corpo das peças", () => {
    expect(day.bloom.intensity).toBeLessThan(night.bloom.intensity / 4);
    // De dia, o limiar fica acima de uma superfície branca sob a luz principal.
    expect(day.bloom.threshold).toBeGreaterThan(1.5);
    expect(night.bloom.threshold).toBeLessThan(day.bloom.threshold);
    // À noite, a lâmpada, o RGB e a tela passam do limiar, em luminância linear.
    for (const kind of ["led", "rgb", "screen"] as const) {
      const { color, intensity } = night.emissive[kind];
      expect(linearLuminance(color) * intensity).toBeGreaterThan(night.bloom.threshold);
    }
    // De dia, nenhum emissivo (nem a janela clara) passa do limiar.
    for (const { color, intensity } of Object.values(day.emissive)) {
      expect(linearLuminance(color) * intensity).toBeLessThan(day.bloom.threshold);
    }
    // A janela da noite fica bem abaixo: escura, sem halo.
    const window = night.emissive.window;
    expect(linearLuminance(window.color) * window.intensity).toBeLessThan(night.bloom.threshold / 4);
  });

  it("à noite o limiar fica acima da luz comum e abaixo do que acende", () => {
    // Medido no HDR da cena à noite (Vitrine001 e Vitrine002, vista 3/4): o
    // tampo e o teclado sob a lâmpada e a tela chegam a 1,15; a janela, a 0,35.
    const litSurfaceMax = 1.15;
    expect(night.bloom.threshold).toBeGreaterThan(litSurfaceMax + 0.1);
    const full = night.bloom.threshold + night.bloom.smoothing;
    // A lâmpada e o RGB passam da rampa inteira.
    for (const kind of ["led", "rgb"] as const) {
      const { color, intensity } = night.emissive[kind];
      expect(linearLuminance(color) * intensity, kind).toBeGreaterThan(full);
    }
    // A tela: o centro do brilho passa da rampa; os cantos, escuros, ficam abaixo do limiar.
    const screen = new Color(night.emissive.screen.color).multiplyScalar(night.emissive.screen.intensity);
    const at = (u: number, v: number) => {
      const texel = desktopColorAt(u, v);
      return 0.2126 * texel.r * screen.r + 0.7152 * texel.g * screen.g + 0.0722 * texel.b * screen.b;
    };
    expect(at(0.5, 0.62)).toBeGreaterThan(full);
    expect(at(0, 0)).toBeLessThan(night.bloom.threshold / 10);
    expect(at(1, 1)).toBeLessThan(night.bloom.threshold);
    expect(night.bloom.intensity).toBeGreaterThan(2);
  });

  it("o dia fica como estava: bloom, emissão da tela e sem degradê", () => {
    expect(day.bloom).toEqual({ intensity: 0.15, threshold: 1.6, smoothing: 0.35 });
    expect(day.emissive.screen).toEqual({ color: "#b8c4ff", intensity: 0.35 });
    expect(day.emissive.rgb.intensity).toBe(0.6);
    expect(day.emissive.led.intensity).toBe(0.5);
    expect(day.screenGradient).toBe(0);
    expect(night.screenGradient).toBe(1);
  });

  it("nos extremos devolve o próprio preset", () => {
    expect(mixPresets(day, night, 0)).toBe(day);
    expect(mixPresets(day, night, 1)).toBe(night);
  });

  it("no meio, mistura intensidades e cores de todas as luzes", () => {
    const half = mixPresets(day, night, 0.5);
    expect(half.key.intensity).toBeCloseTo((day.key.intensity + night.key.intensity) / 2);
    expect(half.rim.intensity).toBeCloseTo((day.rim.intensity + night.rim.intensity) / 2);
    expect(half.rim.color).toBe(mixColor(day.rim.color, night.rim.color, 0.5));
    expect(half.ambient.intensity).toBeCloseTo((day.ambient.intensity + night.ambient.intensity) / 2);
    expect(half.environmentIntensity).toBeCloseTo(
      (day.environmentIntensity + night.environmentIntensity) / 2,
    );
    expect(half.emissive.screen.intensity).toBeCloseTo(
      (day.emissive.screen.intensity + night.emissive.screen.intensity) / 2,
    );
    expect(half.glow.led.intensity).toBeCloseTo((day.glow.led.intensity + night.glow.led.intensity) / 2);
    expect(half.bloom.intensity).toBeCloseTo((day.bloom.intensity + night.bloom.intensity) / 2);
    expect(half.bloom.threshold).toBeCloseTo((day.bloom.threshold + night.bloom.threshold) / 2);
    expect(half.bloom.smoothing).toBeCloseTo((day.bloom.smoothing + night.bloom.smoothing) / 2);
    expect(half.screenGradient).toBeCloseTo(0.5);
    expect(half.background).toBe(mixColor(day.background, night.background, 0.5));
    expect(half.background).not.toBe(day.background);
    expect(half.background).not.toBe(night.background);
  });

  it("mistura cores no espaço linear e volta em hex", () => {
    expect(mixColor("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixColor("#000000", "#ffffff", 1)).toBe("#ffffff");
    // Metade da luz em linear é mais clara que a metade do hex (#808080).
    expect(mixColor("#000000", "#ffffff", 0.5)).toBe("#bcbcbc");
  });
});

describe("materiais que acendem", () => {
  it("acha o tipo pelo prefixo emissive_ e reconhece o vidro da janela", () => {
    expect(glowKindOf("emissive_screen")).toBe("screen");
    expect(glowKindOf("emissive_rgb")).toBe("rgb");
    expect(glowKindOf("emissive_led")).toBe("led");
    expect(glowKindOf("emissive_window")).toBe("window");
    expect(glowKindOf("room_basic_glass")).toBe("window");
    expect(glowKindOf("emissive_neon")).toBeNull();
    expect(glowKindOf("paint_main")).toBeNull();
    expect(glowKindOf("monitor_27_flat_screen")).toBeNull();
  });

  it("só ajusta materiais com emissão", () => {
    expect(isEmissiveMaterial(new MeshStandardMaterial())).toBe(true);
    expect(isEmissiveMaterial(new MeshBasicMaterial())).toBe(false);
  });

  it("põe cor e intensidade e diz quando nada muda", () => {
    const material = namedMaterial("emissive_rgb");
    expect(applyEmissive(material, { color: "#3d5afe", intensity: 2 })).toBe(true);
    expect(`#${material.emissive.getHexString()}`).toBe("#3d5afe");
    expect(material.emissiveIntensity).toBe(2);
    expect(applyEmissive(material, { color: "#3d5afe", intensity: 2 })).toBe(false);
  });

  it("aplica o preset aos materiais da cena e acha o centro de cada tipo", () => {
    const screen = namedMaterial("emissive_screen");
    const led = namedMaterial("emissive_led");
    const body = namedMaterial("paint_main");
    body.emissiveIntensity = 0.3;
    const root = new Group();
    const desk = new Group();
    desk.position.set(0, 0.75, 0);
    root.add(desk);
    // Dois monitores dividem o material: o centro fica entre eles.
    desk.add(meshAt([body, screen], -0.3, 0.3, 0));
    desk.add(meshAt(screen, 0.3, 0.3, 0));
    desk.add(meshAt(led, -0.5, 0.4, -0.1));

    const centers = syncGlowMaterials(root, night);

    expect(screen.emissiveIntensity).toBe(night.emissive.screen.intensity);
    expect(`#${screen.emissive.getHexString()}`).toBe(night.emissive.screen.color);
    expect(led.emissiveIntensity).toBe(night.emissive.led.intensity);
    expect(body.emissiveIntensity).toBe(0.3);
    expect(centers.screen?.toArray()).toEqual([0, 1.05, 0]);
    expect(centers.led?.x).toBeCloseTo(-0.5);
    expect(centers.led?.y).toBeCloseTo(1.15);
    expect(centers.rgb).toBeUndefined();
  });

  it("a tela recebe a textura da área de trabalho, branca de dia e com o degradê à noite", () => {
    const glow = createScreenGlow();
    const screen = namedMaterial("emissive_screen");
    const rgb = namedMaterial("emissive_rgb");
    const root = new Group();
    const screenMesh = meshAt(screen, 0, 1, 0);
    screenMesh.geometry.deleteAttribute("uv");
    root.add(screenMesh, meshAt(rgb, 0.5, 1, 0));
    const state = createGlowSyncState(glow);

    syncGlowMaterials(root, day, state);
    expect(screen.emissiveMap).toBe(glow.texture);
    expect(screenMesh.geometry.hasAttribute("uv")).toBe(true);
    expect(rgb.emissiveMap).toBeNull();
    expect(glow.amount).toBe(0);
    expect(glow.data.every((value) => value === 255)).toBe(true);

    syncGlowMaterials(root, night, state);
    expect(glow.amount).toBe(1);
    expect(glow.data[0]!).toBeLessThan(255);

    syncGlowMaterials(root, mixPresets(night, day, 0.5), state);
    expect(glow.amount).toBeCloseTo(0.5);
  });

  it("sem tela na cena, a textura não é redesenhada", () => {
    const glow = createScreenGlow();
    const root = new Group();
    root.add(meshAt(namedMaterial("emissive_led"), 0, 0, 0));
    syncGlowMaterials(root, night, createGlowSyncState(glow));
    expect(glow.amount).toBe(0);
  });

  it("ignora malhas escondidas e cena sem nada que acenda", () => {
    const rgb = namedMaterial("emissive_rgb");
    rgb.emissiveIntensity = 1;
    const hidden = meshAt(rgb, 0, 0, 0);
    hidden.visible = false;
    const root = new Group();
    root.add(hidden, meshAt(namedMaterial("paint_main"), 0, 0, 0));

    expect(syncGlowMaterials(root, night)).toEqual({});
    expect(rgb.emissiveIntensity).toBe(1);
  });
});

describe("transição: pontas e fora do intervalo", () => {
  it("progresso abaixo de 0 ou acima de 1 fica preso no preset da ponta", () => {
    for (const progress of [-0.5, -1, Number.NEGATIVE_INFINITY]) {
      expect(mixPresets(day, night, progress)).toBe(day);
    }
    for (const progress of [1.5, 2, Number.POSITIVE_INFINITY]) {
      expect(mixPresets(day, night, progress)).toBe(night);
    }
    expect(lightingTransitionProgress(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(lightingTransitionProgress(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it("sem salto nas pontas: logo depois de 0 e logo antes de 1 já é quase o preset", () => {
    const start = mixPresets(day, night, 1e-6);
    const end = mixPresets(day, night, 1 - 1e-6);

    expect(start).not.toBe(day);
    expect(start.key.intensity).toBeCloseTo(day.key.intensity, 4);
    expect(start.background).toBe(day.background);
    expect(start.emissive.window.color).toBe(day.emissive.window.color);

    expect(end).not.toBe(night);
    expect(end.key.intensity).toBeCloseTo(night.key.intensity, 4);
    expect(end.glow.led.intensity).toBeCloseTo(night.glow.led.intensity, 4);
    expect(end.background).toBe(night.background);
    expect(end.ambient.ground).toBe(night.ambient.ground);
  });

  it("a curva só sobe entre 0 e 700 ms", () => {
    let previous = lightingTransitionProgress(0);
    for (let ms = 35; ms <= LIGHTING_TRANSITION_MS; ms += 35) {
      const progress = lightingTransitionProgress(ms);
      expect(progress).toBeGreaterThan(previous);
      previous = progress;
    }
    expect(previous).toBe(1);
  });

  it("cor misturada com ela mesma volta idêntica: as cores dos presets não desviam no hex", () => {
    for (const color of presetColors()) {
      expect(mixColor(color, color, 0.37)).toBe(color);
    }
  });

  it("trocar de novo no meio da animação parte do estado misturado e termina no destino exato", () => {
    const midway = mixPresets(day, night, 0.4);

    expect(mixPresets(midway, day, 0)).toBe(midway);
    expect(mixPresets(midway, day, 1)).toBe(day);
    const back = mixPresets(midway, day, 0.5);
    expect(back.key.intensity).toBeCloseTo((midway.key.intensity + day.key.intensity) / 2);
    expect(back.emissive.rgb.intensity).toBeCloseTo(
      (midway.emissive.rgb.intensity + day.emissive.rgb.intensity) / 2,
    );
  });

  it("misturar não altera os presets", () => {
    const before = structuredClone(LIGHTING_PRESETS);
    mixPresets(day, night, 0.3);
    mixPresets(night, day, 0.7);
    mixPresets(mixPresets(day, night, 0.5), day, 0.2);
    expect(LIGHTING_PRESETS).toEqual(before);
  });
});

describe("materiais que acendem: casos de borda", () => {
  it("nome parecido, mas sem o prefixo exato, não acende", () => {
    for (const name of [
      "emissivescreen",
      "Emissive_screen",
      "EMISSIVE_RGB",
      "emissive-led",
      "screen_emissive",
      "monitor_emissive_screen",
      " emissive_screen",
      "emissive_screen ",
      "emissive_Screen",
      "emissive_",
      "pc_case_mid_glass",
      "room_basic_glass_frame",
      "",
    ]) {
      expect(glowKindOf(name), name).toBeNull();
    }
  });

  it("sufixo que é nome de propriedade de objeto não vira tipo de brilho", () => {
    for (const name of [
      "emissive_constructor",
      "emissive_toString",
      "emissive_valueOf",
      "emissive_hasOwnProperty",
      "emissive___proto__",
    ]) {
      expect(glowKindOf(name), name).toBeNull();
    }
  });

  it("material emissive_ com sufixo desses não derruba a sincronização do quadro", () => {
    const odd = namedMaterial("emissive_constructor");
    const screen = namedMaterial("emissive_screen");
    const root = new Group();
    root.add(meshAt(odd, 0, 0, 0), meshAt(screen, 0, 1, 0));

    expect(() => syncGlowMaterials(root, night)).not.toThrow();
    expect(screen.emissiveIntensity).toBe(night.emissive.screen.intensity);
  });

  it("reconhece emissão em Lambert, Phong e Physical e recusa o que não tem cor de emissão", () => {
    expect(isEmissiveMaterial(new MeshLambertMaterial())).toBe(true);
    expect(isEmissiveMaterial(new MeshPhongMaterial())).toBe(true);
    expect(isEmissiveMaterial(new MeshPhysicalMaterial())).toBe(true);
    expect(isEmissiveMaterial(new MeshNormalMaterial())).toBe(false);
    expect(isEmissiveMaterial(new MeshDepthMaterial())).toBe(false);

    const plainObject = Object.assign(new MeshBasicMaterial(), {
      emissive: { r: 1, g: 1, b: 1 },
      emissiveIntensity: 1,
    });
    expect(isEmissiveMaterial(plainObject)).toBe(false);
    const textIntensity = Object.assign(new MeshBasicMaterial(), {
      emissive: new Color("#ffffff"),
      emissiveIntensity: "2",
    });
    expect(isEmissiveMaterial(textIntensity)).toBe(false);
  });

  it("material com o nome certo mas sem emissão fica como está e não puxa luz de brilho", () => {
    const flat = new MeshBasicMaterial({ color: "#123456" });
    flat.name = "emissive_screen";
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), flat));

    expect(syncGlowMaterials(root, night)).toEqual({});
    expect("emissive" in flat).toBe(false);
    expect(`#${flat.color.getHexString()}`).toBe("#123456");
  });

  it("GLB antigo, sem materiais emissive_, mantém o brilho próprio de dia e de noite", () => {
    const oldScreen = new MeshStandardMaterial({ emissive: "#8899ff", emissiveIntensity: 1.2 });
    oldScreen.name = "monitor_27_flat_screen";
    const root = new Group();
    root.add(meshAt(oldScreen, 0, 1, 0), meshAt(namedMaterial("paint_main"), 0, 0, 0));

    expect(syncGlowMaterials(root, night)).toEqual({});
    expect(syncGlowMaterials(root, day)).toEqual({});
    expect(`#${oldScreen.emissive.getHexString()}`).toBe("#8899ff");
    expect(oldScreen.emissiveIntensity).toBe(1.2);
  });

  it("só a janela do quarto: ajusta o vidro e não cria centro de tela, RGB nem luminária", () => {
    const glass = namedMaterial("room_basic_glass");
    const root = new Group();
    root.add(meshAt(glass, -1.5, 1.4, 0));

    const centers = syncGlowMaterials(root, night);

    expect(Object.keys(centers)).toEqual(["window"]);
    expect(glass.emissiveIntensity).toBe(night.emissive.window.intensity);
    expect(`#${glass.emissive.getHexString()}`).toBe(night.emissive.window.color);
  });

  it("material compartilhado por várias malhas é ajustado uma vez por quadro e não acumula", () => {
    const rgb = namedMaterial("emissive_rgb");
    const writes = recordIntensityWrites(rgb);
    const copies = vi.spyOn(rgb.emissive, "copy");
    const root = new Group();
    // Gabinete e duas placas de vídeo: três malhas com o mesmo material do GLB em cache.
    root.add(meshAt(rgb, -0.4, 0.3, 0), meshAt(rgb, 0, 0.3, 0), meshAt([namedMaterial("paint_main"), rgb], 0.4, 0.3, 0));

    const centers = syncGlowMaterials(root, night);
    expect(writes).toEqual([night.emissive.rgb.intensity]);
    expect(copies).toHaveBeenCalledTimes(1);
    expect(centers.rgb?.x).toBeCloseTo(0);

    // Os quadros seguintes com a mesma luz não mexem nem somam.
    syncGlowMaterials(root, night);
    syncGlowMaterials(root, night);
    expect(writes).toHaveLength(1);
    expect(copies).toHaveBeenCalledTimes(1);
    expect(rgb.emissiveIntensity).toBe(night.emissive.rgb.intensity);
    expect(`#${rgb.emissive.getHexString()}`).toBe(night.emissive.rgb.color);
  });

  it("uma troca inteira, ida e volta, termina exatamente no preset de destino", () => {
    const rgb = namedMaterial("emissive_rgb");
    const led = namedMaterial("emissive_led");
    const root = new Group();
    root.add(meshAt(rgb, 0, 0, 0), meshAt(rgb, 1, 0, 0), meshAt(led, 0, 1, 0));
    const run = (from: typeof day, to: typeof day) => {
      for (let ms = 0; ms <= LIGHTING_TRANSITION_MS + 16; ms += 16) {
        syncGlowMaterials(root, mixPresets(from, to, lightingTransitionProgress(ms)));
      }
    };

    syncGlowMaterials(root, day);
    run(day, night);
    expect(rgb.emissiveIntensity).toBe(night.emissive.rgb.intensity);
    expect(`#${rgb.emissive.getHexString()}`).toBe(night.emissive.rgb.color);
    expect(led.emissiveIntensity).toBe(night.emissive.led.intensity);

    run(night, day);
    expect(rgb.emissiveIntensity).toBe(day.emissive.rgb.intensity);
    expect(`#${rgb.emissive.getHexString()}`).toBe(day.emissive.rgb.color);
    expect(led.emissiveIntensity).toBe(day.emissive.led.intensity);
  });

  it("parte escondida pelo grupo pai (part_* multimaterial do GLB) não puxa luz de brilho", () => {
    // O GLTFLoader faz de uma malha com vários materiais um Group com uma malha
    // por material; applyPartVisibility esconde o Group, não as malhas filhas.
    const rgb = namedMaterial("emissive_rgb");
    const part = new Group();
    part.name = "part_rgb";
    part.visible = false;
    part.add(meshAt([namedMaterial("paint_main"), rgb], 0, 0, 0));
    const root = new Group();
    root.add(part);

    expect(syncGlowMaterials(root, night)).toEqual({});
  });
});

describe("sincronização com o estado reaproveitado entre quadros (como a cena chama)", () => {
  it("com o mesmo preset em vários quadros, ajusta cada material uma vez só", () => {
    const rgb = namedMaterial("emissive_rgb");
    const writes = recordIntensityWrites(rgb);
    const root = new Group();
    root.add(meshAt(rgb, 0, 0, 0), meshAt(rgb, 1, 0, 0));
    const state = createGlowSyncState();

    for (let frame = 0; frame < 5; frame++) {
      syncGlowMaterials(root, night, state);
    }

    expect(writes).toEqual([night.emissive.rgb.intensity]);
  });

  it("o centro não acumula de um quadro para o outro", () => {
    const screen = namedMaterial("emissive_screen");
    const root = new Group();
    root.add(meshAt(screen, -0.3, 1, 0), meshAt(screen, 0.3, 1, 0));
    const state = createGlowSyncState();

    for (let frame = 0; frame < 4; frame++) {
      expect(syncGlowMaterials(root, frame % 2 ? day : night, state).screen?.toArray()).toEqual([0, 1, 0]);
    }
  });

  it("tipo que some (malha escondida ou retirada) sai dos centros no quadro seguinte", () => {
    const lamp = meshAt(namedMaterial("emissive_led"), -0.5, 1.1, 0);
    const root = new Group();
    root.add(lamp, meshAt(namedMaterial("emissive_screen"), 0, 1, 0));
    const state = createGlowSyncState();

    expect(Object.keys(syncGlowMaterials(root, night, state)).sort()).toEqual(["led", "screen"]);
    lamp.visible = false;
    expect(Object.keys(syncGlowMaterials(root, night, state))).toEqual(["screen"]);
    lamp.visible = true;
    expect(syncGlowMaterials(root, night, state).led?.x).toBeCloseTo(-0.5);
    root.remove(lamp);
    expect(Object.keys(syncGlowMaterials(root, night, state))).toEqual(["screen"]);
  });

  it("parte que reaparece, com o mesmo preset de antes, recebe a luz de agora", () => {
    const rgb = namedMaterial("emissive_rgb");
    rgb.emissiveIntensity = 7;
    const part = new Group();
    part.visible = false;
    part.add(meshAt(rgb, 0, 0.3, 0));
    const root = new Group();
    root.add(part, meshAt(namedMaterial("emissive_screen"), 0, 1, 0));
    const state = createGlowSyncState();

    syncGlowMaterials(root, night, state);
    expect(rgb.emissiveIntensity).toBe(7);

    part.visible = true;
    const centers = syncGlowMaterials(root, night, state);
    expect(rgb.emissiveIntensity).toBe(night.emissive.rgb.intensity);
    expect(centers.rgb).toBeDefined();
  });

  it("modelo carregado depois (outro material com o mesmo nome) entra já com a luz de agora", () => {
    const root = new Group();
    root.add(meshAt(namedMaterial("emissive_screen"), 0, 1, 0));
    const state = createGlowSyncState();
    syncGlowMaterials(root, night, state);

    const late = namedMaterial("emissive_screen");
    root.add(meshAt(late, 1, 1, 0));
    syncGlowMaterials(root, night, state);

    expect(late.emissiveIntensity).toBe(night.emissive.screen.intensity);
    expect(`#${late.emissive.getHexString()}`).toBe(night.emissive.screen.color);
  });

  it("troca no meio e ida e volta com o mesmo estado sempre terminam no preset pedido", () => {
    const rgb = namedMaterial("emissive_rgb");
    const root = new Group();
    root.add(meshAt(rgb, 0, 0, 0), meshAt(rgb, 1, 0, 0));
    const state = createGlowSyncState();

    syncGlowMaterials(root, day, state);
    // Vai para a noite e volta no meio da animação.
    for (let ms = 0; ms <= LIGHTING_TRANSITION_MS / 2; ms += 16) {
      syncGlowMaterials(root, mixPresets(day, night, lightingTransitionProgress(ms)), state);
    }
    const midway = mixPresets(day, night, lightingTransitionProgress(LIGHTING_TRANSITION_MS / 2));
    for (let ms = 0; ms <= LIGHTING_TRANSITION_MS + 16; ms += 16) {
      syncGlowMaterials(root, mixPresets(midway, day, lightingTransitionProgress(ms)), state);
    }
    syncGlowMaterials(root, day, state);
    expect(rgb.emissiveIntensity).toBe(day.emissive.rgb.intensity);
    expect(`#${rgb.emissive.getHexString()}`).toBe(day.emissive.rgb.color);

    syncGlowMaterials(root, night, state);
    syncGlowMaterials(root, day, state);
    syncGlowMaterials(root, night, state);
    expect(rgb.emissiveIntensity).toBe(night.emissive.rgb.intensity);
    expect(`#${rgb.emissive.getHexString()}`).toBe(night.emissive.rgb.color);
  });
});

describe("luz colorida do quarto", () => {
  const ROXO = "#9050ff";
  const MODES: readonly LightingMode[] = ["day", "night"];
  /** A paleta do painel e os extremos da cor livre (a mais clara e a mais luminosa). */
  const COLORS = [...LIGHT_COLORS.map((swatch) => swatch.hex), "#ffffff", "#00ff00", "#000000"];
  const purple = (intensidade = 1) => ({ cor: ROXO, intensidade });
  /** Distância entre duas cores no espaço linear (0 iguais). */
  const distance = (a: string, b: string) => {
    const [ca, cb] = [new Color(a), new Color(b)];
    return Math.hypot(ca.r - cb.r, ca.g - cb.g, ca.b - cb.b);
  };

  it("sem luz colorida (ou com intensidade 0), o estado de luz é o próprio preset: a cena fica igual", () => {
    for (const mode of MODES) {
      expect(roomLightingPreset(mode, undefined)).toBe(LIGHTING_PRESETS[mode]);
      expect(roomLightingPreset(mode, { cor: ROXO, intensidade: 0 })).toBe(LIGHTING_PRESETS[mode]);
      expect(LIGHTING_PRESETS[mode].roomGlow.intensity).toBe(0);
    }
  });

  it("à noite a cor domina o quarto; de dia, só um toque", () => {
    const day = roomLightingPreset("day", purple());
    const night = roomLightingPreset("night", purple());
    expect(distance(night.ambient.sky, ROXO)).toBeLessThan(distance(LIGHTING_PRESETS.night.ambient.sky, ROXO) / 3);
    expect(distance(night.fill.color, ROXO)).toBeLessThan(distance(LIGHTING_PRESETS.night.fill.color, ROXO) / 3);
    expect(distance(day.ambient.sky, LIGHTING_PRESETS.day.ambient.sky)).toBeLessThan(0.2);
    expect(night.roomGlow).toEqual({ color: ROXO, intensity: ROOM_TINT.night.glow });
    expect(night.roomGlow.intensity).toBeGreaterThan(day.roomGlow.intensity * 4);
    expect(night.ambient.intensity).toBeGreaterThan(LIGHTING_PRESETS.night.ambient.intensity);
    expect(day.ambient.intensity).toBe(LIGHTING_PRESETS.day.ambient.intensity);
  });

  it("não mexe na luz principal (a das sombras), nas luzes de brilho, na emissão nem no bloom", () => {
    for (const mode of MODES) {
      const base = LIGHTING_PRESETS[mode];
      const lit = roomLightingPreset(mode, purple());
      expect(lit.key).toEqual(base.key);
      expect(lit.glow).toEqual(base.glow);
      expect(lit.emissive).toEqual(base.emissive);
      expect(lit.bloom).toEqual(base.bloom);
      expect(lit.background).toBe(base.background);
    }
  });

  it("a intensidade gradua a cor e o brilho", () => {
    const weak = roomLightingPreset("night", purple(0.3));
    const strong = roomLightingPreset("night", purple(1));
    expect(weak.roomGlow.intensity).toBeLessThan(strong.roomGlow.intensity);
    expect(distance(strong.ambient.sky, ROXO)).toBeLessThan(distance(weak.ambient.sky, ROXO));
  });

  it("os decalques nunca somam mais que o teto de luminância, com qualquer cor", () => {
    for (const mode of MODES) {
      for (const cor of COLORS) {
        const { roomGlow } = roomLightingPreset(mode, { cor, intensidade: 1 });
        expect(linearLuminance(roomGlow.color) * roomGlow.intensity).toBeLessThanOrEqual(ROOM_GLOW_MAX_LUMINANCE + 1e-9);
      }
    }
  });

  it("à noite, nem uma superfície branca virada para todas as luzes passa do limiar do bloom", () => {
    const night = LIGHTING_PRESETS.night;
    for (const cor of COLORS) {
      const lit = roomLightingPreset("night", { cor, intensidade: 1 });
      expect(lightingLuminanceBound(lit), cor).toBeLessThan(night.bloom.threshold * 0.5);
    }
  });

  it("de dia, a cor soma no máximo um toque de luminância", () => {
    const base = lightingLuminanceBound(LIGHTING_PRESETS.day);
    for (const cor of COLORS) {
      const added = lightingLuminanceBound(roomLightingPreset("day", { cor, intensidade: 1 })) - base;
      expect(added, cor).toBeLessThan(0.15);
    }
  });

  it("na troca dia↔noite, o que a cor soma cabe na folga entre a luz comum da noite e o limiar", () => {
    const night = LIGHTING_PRESETS.night;
    const headroom = night.bloom.threshold - lightingLuminanceBound(night);
    for (const cor of COLORS) {
      const day = roomLightingPreset("day", { cor, intensidade: 1 });
      const lit = roomLightingPreset("night", { cor, intensidade: 1 });
      for (let step = 0; step <= 20; step += 1) {
        const progress = step / 20;
        const added =
          lightingLuminanceBound(mixPresets(day, lit, progress)) -
          lightingLuminanceBound(mixPresets(LIGHTING_PRESETS.day, night, progress));
        expect(added, `${cor} em ${progress}`).toBeLessThan(headroom * 0.6);
      }
    }
  });

  it("a troca carrega a cor junto: no meio, a luz do quarto está entre o dia e a noite", () => {
    const day = roomLightingPreset("day", purple());
    const night = roomLightingPreset("night", purple());
    const half: LightingPreset = mixPresets(day, night, 0.5);
    expect(half.roomGlow.color).toBe(ROXO);
    expect(half.roomGlow.intensity).toBeCloseTo((day.roomGlow.intensity + night.roomGlow.intensity) / 2);
    expect(half.ambient.sky).toBe(mixColor(day.ambient.sky, night.ambient.sky, 0.5));
    expect(mixPresets(night, day, 1)).toBe(day);
  });

  it("ligar e desligar a luz também mistura: o brilho sai de 0 e volta a 0", () => {
    const off = LIGHTING_PRESETS.night;
    const on = roomLightingPreset("night", purple());
    expect(mixPresets(off, on, 0.5).roomGlow.intensity).toBeCloseTo(on.roomGlow.intensity / 2);
    expect(mixPresets(on, off, 1).roomGlow.intensity).toBe(0);
  });

  it("não altera o preset de entrada", () => {
    const copy = structuredClone(LIGHTING_PRESETS.night);
    withRoomLight(LIGHTING_PRESETS.night, ROOM_TINT.night, purple());
    expect(LIGHTING_PRESETS.night).toEqual(copy);
  });
});

describe("fitas de LED", () => {
  const MODES: readonly LightingMode[] = ["day", "night"];
  const COLORS = [...LIGHT_COLORS.map((swatch) => swatch.hex), "#ffffff", "#00ff00", "#000000"];
  const ROSA = "#ff4fa8";
  const lum = ({ color, intensity }: { color: string; intensity: number }) => linearLuminance(color) * intensity;

  it("a lente é um tipo de brilho próprio, fora da luminária", () => {
    expect(glowKindOf("emissive_strip")).toBe("strip");
    expect(glowKindOf("emissive_led")).toBe("led");
  });

  it("sem fitas, o estado de luz é o da luz do quarto: a cena fica igual", () => {
    for (const mode of MODES) {
      expect(sceneLightingPreset(mode, undefined, null)).toBe(LIGHTING_PRESETS[mode]);
      const room = { cor: "#9050ff", intensidade: 0.7 };
      expect(sceneLightingPreset(mode, room, null)).toEqual(roomLightingPreset(mode, room));
      expect(LIGHTING_PRESETS[mode].stripGlow.intensity).toBe(0);
    }
  });

  it("a cor das fitas vai na lente e nos decalques, sem mexer em mais nada", () => {
    for (const mode of MODES) {
      const base = LIGHTING_PRESETS[mode];
      const lit = sceneLightingPreset(mode, undefined, ROSA);
      expect(lit.emissive.strip.color).toBe(ROSA);
      expect(lit.stripGlow.color).toBe(ROSA);
      expect({ ...lit.emissive, strip: base.emissive.strip }).toEqual(base.emissive);
      expect(lit.glow).toEqual(base.glow);
      expect(lit.key).toEqual(base.key);
      expect(lit.ambient).toEqual(base.ambient);
      expect(lit.bloom).toEqual(base.bloom);
      expect(lit.roomGlow).toEqual(base.roomGlow);
    }
  });

  it("mais forte à noite, discreta de dia", () => {
    const day = sceneLightingPreset("day", undefined, ROSA);
    const night = sceneLightingPreset("night", undefined, ROSA);
    expect(night.emissive.strip.intensity).toBeGreaterThan(day.emissive.strip.intensity * 4);
    expect(night.stripGlow.intensity).toBeGreaterThan(day.stripGlow.intensity * 4);
  });

  it("tetos de luminância: a lente e os decalques nunca passam deles, com qualquer cor", () => {
    for (const mode of MODES) {
      for (const cor of COLORS) {
        const lit = sceneLightingPreset(mode, undefined, cor);
        expect(lum(lit.emissive.strip), `${mode} ${cor}`).toBeLessThanOrEqual(STRIP_TINT[mode].maxEmissiveLuminance + 1e-9);
        expect(lum(lit.stripGlow), `${mode} ${cor}`).toBeLessThanOrEqual(STRIP_GLOW_MAX_LUMINANCE + 1e-9);
      }
    }
  });

  it("o bloom não estoura: de dia a lente fica abaixo do limiar; à noite, só um fio acima, abaixo do RGB", () => {
    const rgbNight = lum(LIGHTING_PRESETS.night.emissive.rgb);
    for (const cor of COLORS) {
      expect(lum(sceneLightingPreset("day", undefined, cor).emissive.strip)).toBeLessThan(
        LIGHTING_PRESETS.day.bloom.threshold,
      );
      expect(lum(sceneLightingPreset("night", undefined, cor).emissive.strip)).toBeLessThanOrEqual(rgbNight + 0.1);
    }
  });

  it("à noite, nem com a luz do quarto no máximo e decalques empilhados uma superfície passa do limiar; de dia, só um toque", () => {
    for (const mode of MODES) {
      for (const cor of COLORS) {
        const lit = sceneLightingPreset(mode, { cor, intensidade: 1 }, cor);
        if (mode === "night") {
          expect(lightingLuminanceBound(lit), cor).toBeLessThan(LIGHTING_PRESETS.night.bloom.threshold);
        } else {
          expect(lum(lit.stripGlow) * STRIP_GLOW_STACK, cor).toBeLessThan(0.15);
        }
        expect(lightingLuminanceBound(lit) - lightingLuminanceBound(roomLightingPreset(mode, { cor, intensidade: 1 }))).toBeCloseTo(
          lum(lit.stripGlow) * STRIP_GLOW_STACK,
          9,
        );
      }
    }
  });

  it("a troca dia↔noite leva as fitas junto, sem salto", () => {
    const day = sceneLightingPreset("day", undefined, ROSA);
    const night = sceneLightingPreset("night", undefined, ROSA);
    const middle = mixPresets(day, night, 0.5);
    expect(middle.stripGlow.intensity).toBeCloseTo((day.stripGlow.intensity + night.stripGlow.intensity) / 2);
    expect(middle.emissive.strip.color).toBe(ROSA);
    expect(mixPresets(day, night, 1)).toBe(night);
  });

  it("a sincronização acende a lente na cor das fitas e não junta a fita ao centro da luminária", () => {
    const strip = namedMaterial("emissive_strip");
    const led = namedMaterial("emissive_led");
    const root = new Group();
    root.add(meshAt(led, -0.5, 1.15, -0.1));
    root.add(meshAt(strip, 0.4, 0.72, -0.24));
    const preset = sceneLightingPreset("night", undefined, ROSA);
    const centers = syncGlowMaterials(root, preset);
    expect(`#${strip.emissive.getHexString()}`).toBe(ROSA);
    expect(strip.emissiveIntensity).toBe(preset.emissive.strip.intensity);
    expect(led.emissiveIntensity).toBe(preset.emissive.led.intensity);
    expect(centers.led?.toArray()).toEqual([-0.5, 1.15, -0.1]);
  });
});

describe("RGB do gabinete na cor escolhida", () => {
  const MODES: readonly LightingMode[] = ["day", "night"];
  /** A paleta do painel e os extremos da cor livre: branco, amarelo, verde puro, azul puro e preto. */
  const COLORS = [
    ...LIGHT_COLORS.map((swatch) => swatch.hex),
    "#ffffff",
    "#ffff00",
    "#00ff00",
    "#0000ff",
    "#000000",
  ];
  const VERMELHO = "#ff3d3d";
  const lum = ({ color, intensity }: { color: string; intensity: number }) => linearLuminance(color) * intensity;
  const chosen = (color: string, glow = true) => ({ color, glow });

  it("sem cor escolhida, o estado de luz é o mesmo de antes: o azul padrão, em todas as qualidades", () => {
    for (const mode of MODES) {
      expect(sceneLightingPreset(mode, undefined, null)).toBe(LIGHTING_PRESETS[mode]);
      expect(sceneLightingPreset(mode, undefined, null, null)).toBe(LIGHTING_PRESETS[mode]);
      expect(withPcRgb(LIGHTING_PRESETS[mode], RGB_TINT[mode], null)).toBe(LIGHTING_PRESETS[mode]);
      const room = { cor: "#9050ff", intensidade: 0.7 };
      expect(sceneLightingPreset(mode, room, "#ff4fa8", null)).toEqual(sceneLightingPreset(mode, room, "#ff4fa8"));
    }
  });

  it("escolher o próprio azul padrão dá a mesma emissão e a mesma luz de brilho", () => {
    for (const mode of MODES) {
      const lit = sceneLightingPreset(mode, undefined, null, chosen(LIGHTING_PRESETS[mode].emissive.rgb.color));
      expect(lit.emissive.rgb).toEqual(LIGHTING_PRESETS[mode].emissive.rgb);
      expect(lit.glow.rgb.intensity).toBe(LIGHTING_PRESETS[mode].glow.rgb.intensity);
    }
  });

  it("a cor vai nos anéis e na luz de brilho do RGB, sem mexer em mais nada", () => {
    for (const mode of MODES) {
      const room = { cor: "#2cc8e8", intensidade: 1 };
      const base = sceneLightingPreset(mode, room, "#ff4fa8");
      const lit = sceneLightingPreset(mode, room, "#ff4fa8", chosen(VERMELHO));
      expect(lit.emissive.rgb.color).toBe(VERMELHO);
      expect(lit.glow.rgb.color).toBe(VERMELHO);
      expect({ ...lit.emissive, rgb: base.emissive.rgb }).toEqual(base.emissive);
      expect({ ...lit.glow, rgb: base.glow.rgb }).toEqual(base.glow);
      expect({ ...lit, emissive: base.emissive, glow: base.glow }).toEqual(base);
    }
  });

  it("brilha à noite (acima do limiar do bloom) e de dia só colore; a luz de brilho só acende à noite", () => {
    for (const color of [VERMELHO, ...LIGHT_COLORS.map((swatch) => swatch.hex), "#ffffff", "#ffff00"]) {
      const dayLit = sceneLightingPreset("day", undefined, null, chosen(color));
      const nightLit = sceneLightingPreset("night", undefined, null, chosen(color));
      expect(lum(nightLit.emissive.rgb), color).toBeGreaterThan(night.bloom.threshold + night.bloom.smoothing);
      expect(lum(dayLit.emissive.rgb), color).toBeLessThan(day.bloom.threshold);
      expect(dayLit.glow.rgb.intensity).toBe(0);
      expect(nightLit.glow.rgb.intensity, color).toBeGreaterThan(0);
    }
  });

  it("o bloom não estoura: com qualquer cor, a emissão e a luz de brilho ficam nos tetos, na altura do azul padrão", () => {
    expect(lum(night.emissive.rgb)).toBeLessThanOrEqual(RGB_TINT.night.maxEmissiveLuminance);
    expect(RGB_TINT.night.maxEmissiveLuminance).toBeLessThan(lum(night.emissive.rgb) * 1.1);
    expect(lum(night.glow.rgb)).toBeLessThanOrEqual(RGB_GLOW_MAX_LUMINANCE);
    for (const mode of MODES) {
      for (const color of COLORS) {
        for (const glow of [true, false]) {
          const lit = sceneLightingPreset(mode, undefined, null, chosen(color, glow));
          const tint = glow ? RGB_TINT[mode] : RGB_FLAT_TINT;
          expect(lum(lit.emissive.rgb), `${mode} ${color}`).toBeLessThanOrEqual(tint.maxEmissiveLuminance + 1e-9);
          expect(lum(lit.glow.rgb), `${mode} ${color}`).toBeLessThanOrEqual(RGB_GLOW_MAX_LUMINANCE + 1e-9);
          expect(Number.isFinite(lit.emissive.rgb.intensity)).toBe(true);
        }
      }
    }
  });

  it("qualidade Baixa: só a cor na malha, sem brilho e sem a luz de brilho, de dia e à noite", () => {
    for (const mode of MODES) {
      for (const color of COLORS) {
        const lit = sceneLightingPreset(mode, undefined, null, chosen(color, false));
        expect(lit.emissive.rgb.color).toBe(color);
        expect(lit.glow.rgb.intensity).toBe(0);
        expect(lum(lit.emissive.rgb), `${mode} ${color}`).toBeLessThan(day.bloom.threshold);
        expect(lit.emissive.rgb.intensity).toBeLessThanOrEqual(RGB_FLAT_TINT.emissive);
      }
    }
    // Com a cor no máximo, a mesma emissão de dia e à noite: nada acende no escuro.
    expect(sceneLightingPreset("night", undefined, null, chosen(VERMELHO, false)).emissive.rgb).toEqual(
      sceneLightingPreset("day", undefined, null, chosen(VERMELHO, false)).emissive.rgb,
    );
  });

  it("a troca dia↔noite leva o RGB junto, sem salto", () => {
    const dayLit = sceneLightingPreset("day", undefined, null, chosen(VERMELHO));
    const nightLit = sceneLightingPreset("night", undefined, null, chosen(VERMELHO));
    const middle = mixPresets(dayLit, nightLit, 0.5);
    expect(middle.emissive.rgb.color).toBe(VERMELHO);
    expect(middle.emissive.rgb.intensity).toBeCloseTo((dayLit.emissive.rgb.intensity + nightLit.emissive.rgb.intensity) / 2);
    expect(middle.glow.rgb.intensity).toBeCloseTo(nightLit.glow.rgb.intensity / 2);
  });

  it("a sincronização acende os anéis na cor escolhida e põe a luz de brilho no centro deles", () => {
    const rgb = namedMaterial("emissive_rgb");
    const root = new Group();
    root.add(meshAt(rgb, 0.5, 0.9, -0.2));
    const preset = sceneLightingPreset("night", undefined, null, chosen(VERMELHO));
    const centers = syncGlowMaterials(root, preset);
    expect(`#${rgb.emissive.getHexString()}`).toBe(VERMELHO);
    expect(rgb.emissiveIntensity).toBe(preset.emissive.rgb.intensity);
    expect(centers.rgb?.toArray()).toEqual([0.5, 0.9, -0.2]);
  });
});

describe('"Ver por dentro"', () => {
  const MODES: readonly LightingMode[] = ["day", "night"];
  const lum = ({ color, intensity }: { color: string; intensity: number }) => linearLuminance(color) * intensity;
  /** Tudo o que acende de uma vez: luz do quarto no máximo, fitas, RGB, painel e barra, em branco (o pior caso). */
  const everything = (mode: LightingMode, interior: boolean) =>
    sceneLightingPreset(
      mode,
      { cor: "#ffffff", intensidade: 1 },
      "#ffffff",
      { color: "#ffffff", glow: true },
      "#ffffff",
      "#ffffff",
      interior,
    );

  it("fechado, o estado de luz fica como era, sem o preenchimento", () => {
    for (const mode of MODES) {
      expect(sceneLightingPreset(mode, undefined, null, null, null, null, false)).toBe(LIGHTING_PRESETS[mode]);
      expect(withInteriorView(day, INTERIOR_TINT[mode], false)).toBe(day);
      expect(LIGHTING_PRESETS[mode].interiorFill.intensity).toBe(0);
    }
  });

  it("aberto, acende o preenchimento e os reflexos (de dia, também o ambiente), mais de dia que à noite", () => {
    for (const mode of MODES) {
      const closed = LIGHTING_PRESETS[mode];
      const open = sceneLightingPreset(mode, undefined, null, null, null, null, true);
      expect(open.interiorFill).toEqual(INTERIOR_TINT[mode].fill);
      expect(open.interiorFill.intensity, mode).toBeGreaterThan(0);
      expect(open.ambient.intensity, mode).toBeGreaterThanOrEqual(closed.ambient.intensity);
      expect(open.environmentIntensity, mode).toBeGreaterThan(closed.environmentIntensity);
      // O resto da luz do quarto fica: a principal, o preenchimento e o recorte.
      expect([open.key, open.fill, open.rim]).toEqual([closed.key, closed.fill, closed.rim]);
    }
    expect(INTERIOR_TINT.day.ambient).toBeGreaterThan(1);
    expect(INTERIOR_TINT.day.fill.intensity).toBeGreaterThan(INTERIOR_TINT.night.fill.intensity);
  });

  it("a oclusão desce da escala do quarto para a das peças (o gabinete tem ~0,45 m)", () => {
    for (const mode of MODES) {
      const room = LIGHTING_PRESETS[mode].occlusion;
      const open = sceneLightingPreset(mode, undefined, null, null, null, null, true).occlusion;
      expect(room.radius).toBeGreaterThan(0.45);
      expect(open.radius).toBeLessThan(0.45 / 4);
      expect(open.intensity).toBeLessThan(room.intensity);
    }
  });

  it("não lava o RGB: emissão, luzes de brilho e bloom ficam iguais, com qualquer combinação acesa", () => {
    for (const mode of MODES) {
      const closed = everything(mode, false);
      const open = everything(mode, true);
      expect(open.emissive).toEqual(closed.emissive);
      expect(open.glow).toEqual(closed.glow);
      expect(open.bloom).toEqual(closed.bloom);
    }
  });

  it("à noite, nem com a luz do quarto no máximo e as fitas acesas uma superfície passa do limiar do bloom", () => {
    // O mesmo pior caso de fora do modo (veja "fitas de LED"), agora com o preenchimento e os reflexos.
    const colors = [...LIGHT_COLORS.map((swatch) => swatch.hex), "#ffffff", "#ffff00", "#00ff00", "#0000ff"];
    for (const cor of colors) {
      const open = sceneLightingPreset("night", { cor, intensidade: 1 }, cor, null, null, null, true);
      expect(lightingLuminanceBound(open), cor).toBeLessThan(night.bloom.threshold);
    }
  });

  it("à noite, uma superfície branca sob o preenchimento fica bem abaixo do anel das ventoinhas", () => {
    const open = everything("night", true);
    expect(lum(open.interiorFill) / Math.PI).toBeLessThan(lum(open.emissive.rgb) / 4);
    expect(lum(open.interiorFill) / Math.PI).toBeLessThan(lum(night.emissive.rgb) / 4);
  });

  it("entrar e sair mistura sem salto: o preenchimento acende e a oclusão encolhe aos poucos", () => {
    for (const mode of MODES) {
      const closed = sceneLightingPreset(mode, undefined, null);
      const open = sceneLightingPreset(mode, undefined, null, null, null, null, true);
      const middle = mixPresets(closed, open, 0.5);
      expect(middle.interiorFill.intensity).toBeCloseTo(open.interiorFill.intensity / 2);
      expect(middle.occlusion.radius).toBeCloseTo((closed.occlusion.radius + open.occlusion.radius) / 2);
      expect(middle.ambient.intensity).toBeCloseTo((closed.ambient.intensity + open.ambient.intensity) / 2);
      const back = mixPresets(open, closed, 0.25);
      expect(back.interiorFill.intensity).toBeGreaterThan(0);
      expect(back.interiorFill.intensity).toBeLessThan(open.interiorFill.intensity);
      expect([closed.interiorView, middle.interiorView, open.interiorView]).toEqual([0, 0.5, 1]);
    }
  });

  it("o spot passa da barra para o preenchimento no meio da troca, sem salto, e volta do mesmo jeito", () => {
    expect(spotHandover(0)).toEqual({ fill: false, share: 1 });
    expect(spotHandover(0.25)).toEqual({ fill: false, share: 0.5 });
    expect(spotHandover(0.5)).toEqual({ fill: false, share: 0 });
    expect(spotHandover(0.75)).toEqual({ fill: true, share: 0.5 });
    expect(spotHandover(1)).toEqual({ fill: true, share: 1 });
    // Dos dois lados do meio, o spot está apagado: quem sai já apagou e quem entra ainda não acendeu.
    expect(spotHandover(0.5 + 1e-9).share).toBeCloseTo(0, 6);
    for (let step = 0; step < 100; step += 1) {
      const a = spotHandover(step / 100);
      const b = spotHandover((step + 1) / 100);
      expect(Math.abs(a.share - b.share)).toBeLessThanOrEqual(0.02 + 1e-9);
    }
  });
});
