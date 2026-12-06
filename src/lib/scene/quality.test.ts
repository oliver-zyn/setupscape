import { describe, expect, it } from "vitest";
import {
  chooseQualityLevel,
  isQualityPreference,
  isSoftwareRenderer,
  QUALITY_PREFERENCES,
  QUALITY_SETTINGS,
  resolveQualityLevel,
  type DeviceProfile,
} from "./quality";

/** Notebook comum com GPU de verdade: 8 núcleos, 8 GB, tela 1920×1080. */
function desktop(overrides: Partial<DeviceProfile> = {}): DeviceProfile {
  return {
    cores: 8,
    memoryGb: 8,
    coarsePointer: false,
    screen: { width: 1920, height: 1080, pixelRatio: 1 },
    webgl: true,
    performanceCaveat: false,
    renderer: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    ...overrides,
  };
}

describe("o que cada nível liga", () => {
  it("o alto tem compositor com oclusão, bloom, sombra 1024 e sombras de contato", () => {
    const high = QUALITY_SETTINGS.high;
    expect(high.composer).toMatchObject({ ambientOcclusion: true, multisampling: 4 });
    expect(high.composer?.bloomLevels).toBeGreaterThan(0);
    expect(high.shadowMapSize).toBe(1024);
    expect(high.contactShadows).not.toBeNull();
    expect(high.glass).toBe(true);
  });

  it("o médio tem bloom, sem oclusão, com sombras mais baratas", () => {
    const { high, medium } = QUALITY_SETTINGS;
    expect(medium.composer?.ambientOcclusion).toBe(false);
    expect(medium.composer?.bloomLevels).toBeGreaterThan(0);
    expect(medium.composer?.multisampling).toBeLessThan(high.composer?.multisampling ?? 0);
    expect(medium.shadowMapSize).toBeLessThan(high.shadowMapSize);
    expect(medium.contactShadows?.floor).toBeLessThan(high.contactShadows?.floor ?? 0);
    expect(medium.dpr[1]).toBeLessThanOrEqual(high.dpr[1]);
  });

  it("o baixo não tem compositor, sombras nem vidro fosco, e a densidade vai até 1,5", () => {
    const low = QUALITY_SETTINGS.low;
    expect(low.composer).toBeNull();
    expect(low.shadowMapSize).toBe(0);
    expect(low.contactShadows).toBeNull();
    expect(low.dpr[1]).toBeLessThanOrEqual(1.5);
    expect(low.glass).toBe(false);
  });

  it("os decalques de brilho (luz do quarto) ficam na Alta e na Média e saem da Baixa", () => {
    expect(QUALITY_SETTINGS.high.glowDecals).toBe(true);
    expect(QUALITY_SETTINGS.medium.glowDecals).toBe(true);
    expect(QUALITY_SETTINGS.low.glowDecals).toBe(false);
  });
});

describe("escolha automática pelo aparelho", () => {
  it("computador com GPU, bastante memória e tela comum fica no alto", () => {
    expect(chooseQualityLevel(desktop())).toBe("high");
  });

  it("sem informação de núcleos e memória (Safari, Firefox), decide pelo resto", () => {
    expect(chooseQualityLevel(desktop({ cores: undefined, memoryGb: undefined }))).toBe("high");
  });

  it("renderer em software vai para o baixo", () => {
    for (const renderer of [
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
      "Google SwiftShader",
      "llvmpipe (LLVM 15.0.7, 256 bits)",
      "Mesa softpipe",
      "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "Software Rasterizer",
    ]) {
      expect(isSoftwareRenderer(renderer)).toBe(true);
      expect(chooseQualityLevel(desktop({ renderer }))).toBe("low");
    }
  });

  it("GPUs de verdade não contam como software", () => {
    for (const renderer of ["Apple GPU", "Mali-G78", "Adreno (TM) 650", "Intel(R) UHD Graphics 620", ""]) {
      expect(isSoftwareRenderer(renderer)).toBe(false);
    }
  });

  it("sem WebGL ou com o aviso de desempenho do navegador, fica no baixo", () => {
    expect(chooseQualityLevel(desktop({ webgl: false, renderer: "" }))).toBe("low");
    expect(chooseQualityLevel(desktop({ performanceCaveat: true, renderer: "" }))).toBe("low");
  });

  it("até 2 núcleos ou até 2 GB de memória vão para o baixo", () => {
    expect(chooseQualityLevel(desktop({ cores: 2 }))).toBe("low");
    expect(chooseQualityLevel(desktop({ memoryGb: 2 }))).toBe("low");
    expect(chooseQualityLevel(desktop({ memoryGb: 0.5 }))).toBe("low");
  });

  it("celular ou tablet (ponteiro grosso) fica no médio, mesmo com aparelho forte", () => {
    const phone = desktop({
      coarsePointer: true,
      screen: { width: 390, height: 844, pixelRatio: 3 },
      renderer: "Apple GPU",
    });
    expect(chooseQualityLevel(phone)).toBe("medium");
    expect(chooseQualityLevel({ ...phone, memoryGb: 2 })).toBe("low");
  });

  it("até 4 núcleos ou menos de 8 GB ficam no médio", () => {
    expect(chooseQualityLevel(desktop({ cores: 4 }))).toBe("medium");
    expect(chooseQualityLevel(desktop({ memoryGb: 4 }))).toBe("medium");
    expect(chooseQualityLevel(desktop({ cores: 6, memoryGb: 8 }))).toBe("high");
  });

  it("mais pixels físicos que uma tela 4K pede o médio; a densidade conta até 2", () => {
    expect(
      chooseQualityLevel(desktop({ screen: { width: 3840, height: 2160, pixelRatio: 1 } })),
    ).toBe("high");
    expect(
      chooseQualityLevel(desktop({ screen: { width: 2560, height: 1440, pixelRatio: 2 } })),
    ).toBe("medium");
    // MacBook: 1512×982 a 2x dá 5,9 milhões; a densidade 3 não pesa além de 2.
    expect(
      chooseQualityLevel(desktop({ screen: { width: 1512, height: 982, pixelRatio: 3 } })),
    ).toBe("high");
  });
});

describe("nível que vale", () => {
  it("o automático segue o aparelho; os outros, a escolha", () => {
    expect(resolveQualityLevel("auto", "medium", false)).toBe("medium");
    expect(resolveQualityLevel("high", "low", false)).toBe("high");
    expect(resolveQualityLevel("low", "high", false)).toBe("low");
  });

  it("depois de uma falha dos efeitos, é o baixo, qualquer que seja a escolha", () => {
    for (const preference of QUALITY_PREFERENCES) {
      expect(resolveQualityLevel(preference, "high", true)).toBe("low");
    }
  });

  it("reconhece só as preferências conhecidas", () => {
    for (const preference of QUALITY_PREFERENCES) {
      expect(isQualityPreference(preference)).toBe(true);
    }
    for (const value of ["Alta", "ultra", "", null, undefined, 1]) {
      expect(isQualityPreference(value)).toBe(false);
    }
  });
});

describe("os níveis só descem de custo", () => {
  const ORDER = ["high", "medium", "low"] as const;

  /** Pares (mais alto, logo abaixo): alto e médio, médio e baixo. */
  const steps = ORDER.slice(1).map((lower, index) => [ORDER[index]!, lower] as const);

  it("nada que um nível desliga volta a ligar num nível mais baixo", () => {
    for (const [upper, lower] of steps) {
      const a = QUALITY_SETTINGS[upper];
      const b = QUALITY_SETTINGS[lower];
      const pair = `${upper} > ${lower}`;
      if (!a.composer) expect(b.composer, pair).toBeNull();
      if (!a.composer?.ambientOcclusion) expect(b.composer?.ambientOcclusion ?? false, pair).toBe(false);
      if (!a.contactShadows) expect(b.contactShadows, pair).toBeNull();
      if (!a.glass) expect(b.glass, pair).toBe(false);
      if (a.shadowMapSize === 0) expect(b.shadowMapSize, pair).toBe(0);
    }
  });

  it("cada número do nível de baixo é no máximo o do nível de cima", () => {
    for (const [upper, lower] of steps) {
      const a = QUALITY_SETTINGS[upper];
      const b = QUALITY_SETTINGS[lower];
      const pair = `${upper} > ${lower}`;
      expect(b.shadowMapSize, pair).toBeLessThanOrEqual(a.shadowMapSize);
      expect(b.dpr[1], pair).toBeLessThanOrEqual(a.dpr[1]);
      expect(b.composer?.multisampling ?? 0, pair).toBeLessThanOrEqual(a.composer?.multisampling ?? 0);
      expect(b.composer?.bloomLevels ?? 0, pair).toBeLessThanOrEqual(a.composer?.bloomLevels ?? 0);
      expect(b.contactShadows?.floor ?? 0, pair).toBeLessThanOrEqual(a.contactShadows?.floor ?? 0);
      expect(b.contactShadows?.desk ?? 0, pair).toBeLessThanOrEqual(a.contactShadows?.desk ?? 0);
    }
  });

  it("toda densidade começa em 1 e o mapa de sombra ligado é potência de 2", () => {
    for (const level of ORDER) {
      const { dpr, shadowMapSize, contactShadows } = QUALITY_SETTINGS[level];
      expect(dpr[0], level).toBe(1);
      expect(dpr[1], level).toBeGreaterThanOrEqual(dpr[0]);
      for (const size of [shadowMapSize, contactShadows?.floor ?? 0, contactShadows?.desk ?? 0]) {
        if (size > 0) expect(Math.log2(size) % 1, `${level} ${size}`).toBe(0);
      }
    }
  });

  it("o bloom só existe com o compositor: o alto e o médio têm, o baixo não", () => {
    expect(QUALITY_SETTINGS.high.composer?.bloomLevels).toBeGreaterThan(
      QUALITY_SETTINGS.medium.composer?.bloomLevels ?? Infinity,
    );
    expect(QUALITY_SETTINGS.low.composer?.bloomLevels).toBeUndefined();
  });
});

describe("a queda depois de uma falha dos efeitos", () => {
  it("desliga o compositor e as sombras em qualquer combinação de escolha e aparelho", () => {
    for (const preference of QUALITY_PREFERENCES) {
      for (const device of ["high", "medium", "low"] as const) {
        const settings = QUALITY_SETTINGS[resolveQualityLevel(preference, device, true)];
        expect(settings.composer, `${preference}/${device}`).toBeNull();
        expect(settings.shadowMapSize).toBe(0);
        expect(settings.contactShadows).toBeNull();
      }
    }
  });

  it("sem falha, a escolha fixa ignora o aparelho e o automático o segue", () => {
    for (const device of ["high", "medium", "low"] as const) {
      expect(resolveQualityLevel("auto", device, false)).toBe(device);
      expect(resolveQualityLevel("medium", device, false)).toBe("medium");
    }
  });
});

describe("informação faltando não derruba o nível", () => {
  it("sem núcleos, memória nem nome do renderer, um computador comum fica no alto", () => {
    expect(
      chooseQualityLevel(desktop({ cores: undefined, memoryGb: undefined, renderer: "" })),
    ).toBe("high");
  });

  it("sem núcleos nem memória, o celular continua no médio, não no baixo", () => {
    expect(
      chooseQualityLevel(
        desktop({
          cores: undefined,
          memoryGb: undefined,
          coarsePointer: true,
          renderer: "",
          screen: { width: 390, height: 844, pixelRatio: 3 },
        }),
      ),
    ).toBe("medium");
  });

  it("os limites: 3 núcleos e 3 GB são médio; 2 núcleos ou 2 GB, baixo; 8 GB e 5 núcleos, alto", () => {
    expect(chooseQualityLevel(desktop({ cores: 3 }))).toBe("medium");
    expect(chooseQualityLevel(desktop({ memoryGb: 3 }))).toBe("medium");
    expect(chooseQualityLevel(desktop({ cores: 2, memoryGb: 16 }))).toBe("low");
    expect(chooseQualityLevel(desktop({ cores: 5, memoryGb: 8 }))).toBe("high");
  });
});
