import { create } from "zustand";
import {
  DEFAULT_LIGHTING_MODE,
  isLightingMode,
  type LightingMode,
} from "@/lib/scene/lighting-mode";
import {
  DEFAULT_QUALITY_PREFERENCE,
  isQualityPreference,
  type QualityPreference,
} from "@/lib/scene/quality";

/** Chave da luz da cena no `localStorage`: preferência de quem olha, fora da cena salva. */
export const LIGHTING_STORAGE_KEY = "setupscape:luz-da-cena";
/** Chave da qualidade da cena no `localStorage`, como a luz. */
export const QUALITY_STORAGE_KEY = "setupscape:qualidade-da-cena";
/** Chave da dica da câmera livre no `localStorage`: com qualquer valor, a pessoa já mexeu na câmera. */
export const CAMERA_HINT_STORAGE_KEY = "setupscape:dica-da-camera";
const CAMERA_HINT_SEEN = "vista";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

/** Lê uma preferência guardada; valor estranho ou armazenamento bloqueado dá o padrão. */
function readPreference<T extends string>(
  storage: ReadableStorage | undefined,
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): T {
  try {
    const stored = storage?.getItem(key);
    return isValid(stored) ? stored : fallback;
  } catch {
    return fallback;
  }
}

/** Guarda uma preferência; se o navegador recusar (aba anônima, cota), vale só nesta visita. */
function writePreference(storage: WritableStorage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Sem armazenamento a troca continua valendo até recarregar.
  }
}

export function readLightingPreference(storage: ReadableStorage | undefined): LightingMode {
  return readPreference(storage, LIGHTING_STORAGE_KEY, isLightingMode, DEFAULT_LIGHTING_MODE);
}

export function writeLightingPreference(
  storage: WritableStorage | undefined,
  mode: LightingMode,
): void {
  writePreference(storage, LIGHTING_STORAGE_KEY, mode);
}

export function readQualityPreference(storage: ReadableStorage | undefined): QualityPreference {
  return readPreference(
    storage,
    QUALITY_STORAGE_KEY,
    isQualityPreference,
    DEFAULT_QUALITY_PREFERENCE,
  );
}

export function writeQualityPreference(
  storage: WritableStorage | undefined,
  preference: QualityPreference,
): void {
  writePreference(storage, QUALITY_STORAGE_KEY, preference);
}

/** A pessoa já mexeu na câmera neste navegador (a dica não aparece mais); armazenamento bloqueado conta como não. */
export function readCameraHintSeen(storage: ReadableStorage | undefined): boolean {
  try {
    return (storage?.getItem(CAMERA_HINT_STORAGE_KEY) ?? null) !== null;
  } catch {
    return false;
  }
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export interface ViewState {
  lighting: LightingMode;
  setLighting: (mode: LightingMode) => void;
  quality: QualityPreference;
  /** Escolher outro nível também tira a queda para o baixo depois de uma falha. */
  setQuality: (preference: QualityPreference) => void;
  /**
   * Os efeitos falharam nesta visita (WebGL sem render target de ponto
   * flutuante, compositor que lançou): a cena fica no baixo. Não é guardado.
   */
  effectsFailed: boolean;
  markEffectsFailed: () => void;
  /** A pessoa já mexeu na câmera: a dica "Arraste para girar" não aparece mais (guardado). */
  cameraHintSeen: boolean;
  markCameraHintSeen: () => void;
}

/**
 * Preferências de visualização da cena que não vão para o JSON: a luz de dia
 * ou de noite e a qualidade, as mesmas no editor e no link público, e se a
 * dica da câmera já foi vista.
 */
export function createViewStore(storage: () => Storage | undefined = browserStorage) {
  return create<ViewState>()((set, get) => ({
    lighting: readLightingPreference(storage()),
    setLighting: (mode) => {
      set({ lighting: mode });
      writeLightingPreference(storage(), mode);
    },
    quality: readQualityPreference(storage()),
    setQuality: (preference) => {
      set({ quality: preference, effectsFailed: false });
      writeQualityPreference(storage(), preference);
    },
    effectsFailed: false,
    markEffectsFailed: () => set({ effectsFailed: true }),
    cameraHintSeen: readCameraHintSeen(storage()),
    markCameraHintSeen: () => {
      if (get().cameraHintSeen) return;
      set({ cameraHintSeen: true });
      writePreference(storage(), CAMERA_HINT_STORAGE_KEY, CAMERA_HINT_SEEN);
    },
  }));
}

export const useViewStore = createViewStore();
