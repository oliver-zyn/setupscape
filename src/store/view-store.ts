import { create } from "zustand";
import {
  DEFAULT_LIGHTING_MODE,
  isLightingMode,
  type LightingMode,
} from "@/lib/scene/lighting";

/** Chave da luz da cena no `localStorage`: preferência de quem olha, fora da cena salva. */
export const LIGHTING_STORAGE_KEY = "setupscape:luz-da-cena";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

/** Lê a luz guardada; valor estranho ou armazenamento bloqueado dá o padrão. */
export function readLightingPreference(storage: ReadableStorage | undefined): LightingMode {
  try {
    const stored = storage?.getItem(LIGHTING_STORAGE_KEY);
    return isLightingMode(stored) ? stored : DEFAULT_LIGHTING_MODE;
  } catch {
    return DEFAULT_LIGHTING_MODE;
  }
}

/** Guarda a luz; se o navegador recusar (aba anônima, cota), vale só nesta visita. */
export function writeLightingPreference(
  storage: WritableStorage | undefined,
  mode: LightingMode,
): void {
  try {
    storage?.setItem(LIGHTING_STORAGE_KEY, mode);
  } catch {
    // Sem armazenamento a troca continua valendo até recarregar.
  }
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

interface ViewState {
  lighting: LightingMode;
  setLighting: (mode: LightingMode) => void;
}

/**
 * Preferências de visualização da cena que não vão para o JSON: hoje, a luz
 * de dia ou de noite, a mesma no editor e no link público.
 */
export const useViewStore = create<ViewState>()((set) => ({
  lighting: readLightingPreference(browserStorage()),
  setLighting: (mode) => {
    set({ lighting: mode });
    writeLightingPreference(browserStorage(), mode);
  },
}));
