import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LIGHTING_STORAGE_KEY,
  readLightingPreference,
  writeLightingPreference,
} from "./view-store";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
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
