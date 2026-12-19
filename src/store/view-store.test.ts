import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CAMERA_HINT_STORAGE_KEY,
  createViewStore,
  LIGHTING_STORAGE_KEY,
  QUALITY_STORAGE_KEY,
  readCameraHintSeen,
  readLightingPreference,
  readQualityPreference,
  readSetupSaved,
  SETUP_SAVED_STORAGE_KEY,
  writeLightingPreference,
  writeQualityPreference,
} from "./view-store";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

describe("preferência de luz no navegador", () => {
  it("lê o modo guardado", () => {
    expect(readLightingPreference(memoryStorage({ [LIGHTING_STORAGE_KEY]: "night" }))).toBe("night");
    expect(readLightingPreference(memoryStorage({ [LIGHTING_STORAGE_KEY]: "day" }))).toBe("day");
  });

  it("sem valor, valor estranho ou sem armazenamento, fica de dia", () => {
    expect(readLightingPreference(memoryStorage())).toBe("day");
    expect(readLightingPreference(memoryStorage({ [LIGHTING_STORAGE_KEY]: "noite" }))).toBe("day");
    expect(readLightingPreference(undefined)).toBe("day");
  });

  it("armazenamento bloqueado não derruba a leitura nem a escrita", () => {
    const blocked = {
      getItem: vi.fn(() => {
        throw new Error("SecurityError");
      }),
      setItem: vi.fn(() => {
        throw new Error("QuotaExceededError");
      }),
    };
    expect(readLightingPreference(blocked)).toBe("day");
    expect(() => writeLightingPreference(blocked, "night")).not.toThrow();
  });

  it("guarda o modo na chave própria", () => {
    const storage = memoryStorage();
    writeLightingPreference(storage, "night");
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
    expect(readLightingPreference(storage)).toBe("night");
  });

  it("valor inválido guardado vira dia, sem lançar", () => {
    for (const stored of [
      "noite",
      "Night",
      "NIGHT",
      " night",
      "night ",
      '"night"',
      "",
      "null",
      "undefined",
      "1",
      "{\"mode\":\"night\"}",
    ]) {
      expect(readLightingPreference(memoryStorage({ [LIGHTING_STORAGE_KEY]: stored })), stored).toBe(
        "day",
      );
    }
  });

  it("só lê a própria chave: noite guardada em outra chave não vale", () => {
    const storage = memoryStorage({ "setupscape:tema": "night", luz: "night", night: "night" });
    expect(readLightingPreference(storage)).toBe("day");
  });

  it("getItem que devolve algo que não é texto (armazenamento falso) dá dia", () => {
    const odd = { getItem: () => undefined as unknown as string | null };
    expect(readLightingPreference(odd)).toBe("day");
  });

  it("valor inválido é sobrescrito pela próxima troca", () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "noite" });
    writeLightingPreference(storage, "night");
    expect(readLightingPreference(storage)).toBe("night");
  });

  it("getItem lançando DOMException (SecurityError) dá dia", () => {
    const blocked = {
      getItem: () => {
        throw new DOMException("O acesso ao armazenamento foi negado.", "SecurityError");
      },
    };
    expect(readLightingPreference(blocked)).toBe("day");
  });
});

describe("store da luz da cena", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function freshStore() {
    vi.resetModules();
    return (await import("./view-store")).useViewStore;
  }

  it("começa com a luz guardada e grava cada troca na chave própria", async () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "night" });
    vi.stubGlobal("window", { localStorage: storage });
    const store = await freshStore();

    expect(store.getState().lighting).toBe("night");
    store.getState().setLighting("day");
    expect(store.getState().lighting).toBe("day");
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("day");
    store.getState().setLighting("night");
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
  });

  it("valor inválido guardado: começa de dia", async () => {
    vi.stubGlobal("window", { localStorage: memoryStorage({ [LIGHTING_STORAGE_KEY]: "escuro" }) });
    const store = await freshStore();
    expect(store.getState().lighting).toBe("day");
  });

  it("sem window (servidor): começa de dia e a troca não lança", async () => {
    vi.stubGlobal("window", undefined);
    const store = await freshStore();

    expect(store.getState().lighting).toBe("day");
    expect(() => store.getState().setLighting("night")).not.toThrow();
    expect(store.getState().lighting).toBe("night");
  });

  it("ler window.localStorage lança (iframe sem permissão): começa de dia e a troca vale na visita", async () => {
    const sandboxed = {};
    Object.defineProperty(sandboxed, "localStorage", {
      get() {
        throw new DOMException("O acesso ao armazenamento foi negado.", "SecurityError");
      },
    });
    vi.stubGlobal("window", sandboxed);
    const store = await freshStore();

    expect(store.getState().lighting).toBe("day");
    expect(() => store.getState().setLighting("night")).not.toThrow();
    expect(store.getState().lighting).toBe("night");
  });

  it("setItem lançando (cota cheia ou aba anônima): a troca vale mesmo sem gravar", async () => {
    const full = {
      getItem: () => "night",
      setItem: vi.fn(() => {
        throw new DOMException("Cota excedida.", "QuotaExceededError");
      }),
    };
    vi.stubGlobal("window", { localStorage: full });
    const store = await freshStore();

    expect(store.getState().lighting).toBe("night");
    expect(() => store.getState().setLighting("day")).not.toThrow();
    expect(store.getState().lighting).toBe("day");
    expect(full.setItem).toHaveBeenCalledWith(LIGHTING_STORAGE_KEY, "day");
  });
});

describe("preferência de qualidade no navegador", () => {
  it("lê a qualidade guardada; sem valor ou com valor estranho, a automática", () => {
    for (const preference of ["auto", "high", "medium", "low"] as const) {
      expect(readQualityPreference(memoryStorage({ [QUALITY_STORAGE_KEY]: preference }))).toBe(
        preference,
      );
    }
    for (const stored of ["Alta", "ultra", "", "null"]) {
      expect(readQualityPreference(memoryStorage({ [QUALITY_STORAGE_KEY]: stored }))).toBe("auto");
    }
    expect(readQualityPreference(memoryStorage())).toBe("auto");
    expect(readQualityPreference(undefined)).toBe("auto");
  });

  it("guarda na chave própria, separada da luz", () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "night" });
    writeQualityPreference(storage, "low");
    expect(storage.data.get(QUALITY_STORAGE_KEY)).toBe("low");
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
  });

  it("armazenamento bloqueado não derruba a leitura nem a escrita", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readQualityPreference(blocked)).toBe("auto");
    expect(() => writeQualityPreference(blocked, "high")).not.toThrow();
  });

  it("o store nasce com o que está guardado e guarda cada escolha", () => {
    const storage = memoryStorage({ [QUALITY_STORAGE_KEY]: "medium" });
    const store = createViewStore(() => storage as unknown as Storage);
    expect(store.getState().quality).toBe("medium");
    store.getState().setQuality("low");
    expect(store.getState().quality).toBe("low");
    expect(storage.data.get(QUALITY_STORAGE_KEY)).toBe("low");
  });

  it("a falha dos efeitos vale só nesta visita e sai quando a pessoa escolhe de novo", () => {
    const storage = memoryStorage();
    const store = createViewStore(() => storage as unknown as Storage);
    store.getState().markEffectsFailed();
    expect(store.getState().effectsFailed).toBe(true);
    expect(storage.data.size).toBe(0);
    store.getState().setQuality("high");
    expect(store.getState().effectsFailed).toBe(false);
  });
});

describe("store da qualidade da cena", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function freshStore() {
    vi.resetModules();
    return (await import("./view-store")).useViewStore;
  }

  it("a escolha persiste ao recarregar a página, e a queda dos efeitos não", async () => {
    const storage = memoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    const first = await freshStore();
    expect(first.getState().quality).toBe("auto");
    first.getState().setQuality("medium");
    first.getState().markEffectsFailed();

    const reloaded = await freshStore();
    expect(reloaded.getState().quality).toBe("medium");
    expect(reloaded.getState().effectsFailed).toBe(false);
    expect(storage.data.get(QUALITY_STORAGE_KEY)).toBe("medium");
  });

  it("cada troca grava na chave `setupscape:qualidade-da-cena`, sem mexer na luz", () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "night" });
    const store = createViewStore(() => storage as unknown as Storage);
    for (const preference of ["high", "low", "medium", "auto"] as const) {
      store.getState().setQuality(preference);
      expect(storage.data.get("setupscape:qualidade-da-cena")).toBe(preference);
    }
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
    expect(store.getState().lighting).toBe("night");
  });

  it("preferência salva inválida cai na Automática, no store e na leitura", () => {
    for (const stored of [
      "HIGH",
      "Alta",
      "Média",
      " low",
      "low ",
      '"high"',
      "{\"quality\":\"low\"}",
      "undefined",
      "0",
      "",
    ]) {
      const storage = memoryStorage({ [QUALITY_STORAGE_KEY]: stored });
      expect(readQualityPreference(storage), stored).toBe("auto");
      expect(createViewStore(() => storage as unknown as Storage).getState().quality, stored).toBe(
        "auto",
      );
    }
  });

  it("a queda dos efeitos volta ao normal com qualquer nível escolhido em seguida", () => {
    for (const next of ["auto", "high", "medium", "low"] as const) {
      const store = createViewStore(() => memoryStorage() as unknown as Storage);
      store.getState().setQuality(next === "auto" ? "high" : "auto");
      store.getState().markEffectsFailed();
      expect(store.getState().effectsFailed).toBe(true);
      store.getState().setQuality(next);
      expect(store.getState().effectsFailed, next).toBe(false);
      expect(store.getState().quality).toBe(next);
    }
  });

  it("trocar a luz não tira a queda dos efeitos", () => {
    const store = createViewStore(() => memoryStorage() as unknown as Storage);
    store.getState().markEffectsFailed();
    store.getState().setLighting("night");
    expect(store.getState().effectsFailed).toBe(true);
  });

  it("sem armazenamento, a escolha vale na visita e não lança", () => {
    const store = createViewStore(() => undefined);
    expect(store.getState().quality).toBe("auto");
    expect(() => store.getState().setQuality("low")).not.toThrow();
    expect(store.getState().quality).toBe("low");
  });
});

describe("dica da câmera livre", () => {
  it("aparece até a pessoa mexer na câmera, e depois não volta neste navegador", () => {
    const storage = memoryStorage();
    const store = createViewStore(() => storage as unknown as Storage);
    expect(store.getState().cameraHintSeen).toBe(false);
    store.getState().markCameraHintSeen();
    expect(store.getState().cameraHintSeen).toBe(true);
    expect(storage.data.has("setupscape:dica-da-camera")).toBe(true);
    expect(createViewStore(() => storage as unknown as Storage).getState().cameraHintSeen).toBe(true);
  });

  it("grava uma vez só, na chave própria, sem mexer na luz nem na qualidade", () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "night", [QUALITY_STORAGE_KEY]: "low" });
    const setItem = vi.spyOn(storage, "setItem");
    const store = createViewStore(() => storage as unknown as Storage);
    store.getState().markCameraHintSeen();
    store.getState().markCameraHintSeen();
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith(CAMERA_HINT_STORAGE_KEY, expect.any(String));
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
    expect(storage.data.get(QUALITY_STORAGE_KEY)).toBe("low");
  });

  it("sem armazenamento ou com ele bloqueado, a dica aparece e sumir dela não lança", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readCameraHintSeen(undefined)).toBe(false);
    expect(readCameraHintSeen(blocked)).toBe(false);
    const store = createViewStore(() => blocked as unknown as Storage);
    expect(() => store.getState().markCameraHintSeen()).not.toThrow();
    expect(store.getState().cameraHintSeen).toBe(true);
  });
});

describe("setup salvo neste navegador", () => {
  it("começa sem, fica marcado ao salvar e vale para a próxima visita", () => {
    const storage = memoryStorage();
    const store = createViewStore(() => storage as unknown as Storage);
    expect(store.getState().setupSaved).toBe(false);
    store.getState().markSetupSaved();
    expect(store.getState().setupSaved).toBe(true);
    expect(storage.data.has("setupscape:setup-salvo")).toBe(true);
    expect(createViewStore(() => storage as unknown as Storage).getState().setupSaved).toBe(true);
  });

  it("grava uma vez só, na chave própria", () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "night" });
    const setItem = vi.spyOn(storage, "setItem");
    const store = createViewStore(() => storage as unknown as Storage);
    store.getState().markSetupSaved();
    store.getState().markSetupSaved();
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith(SETUP_SAVED_STORAGE_KEY, expect.any(String));
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
  });

  it("um envio recusado tira a marca, só dela, e a próxima visita conta como não salvo", () => {
    const storage = memoryStorage({ [LIGHTING_STORAGE_KEY]: "night" });
    const store = createViewStore(() => storage as unknown as Storage);
    store.getState().markSetupSaved();
    store.getState().unmarkSetupSaved();
    expect(store.getState().setupSaved).toBe(false);
    expect(storage.data.has(SETUP_SAVED_STORAGE_KEY)).toBe(false);
    expect(storage.data.get(LIGHTING_STORAGE_KEY)).toBe("night");
    expect(createViewStore(() => storage as unknown as Storage).getState().setupSaved).toBe(false);
  });

  it("com o armazenamento bloqueado, conta como não salvo e marcar não lança", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(readSetupSaved(undefined)).toBe(false);
    expect(readSetupSaved(blocked)).toBe(false);
    const store = createViewStore(() => blocked as unknown as Storage);
    expect(() => store.getState().markSetupSaved()).not.toThrow();
    expect(store.getState().setupSaved).toBe(true);
    expect(() => store.getState().unmarkSetupSaved()).not.toThrow();
    expect(store.getState().setupSaved).toBe(false);
  });
});
