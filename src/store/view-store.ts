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
/** Chave do "este navegador já salvou um setup": com ela, a galeria de setups prontos não abre sozinha. */
export const SETUP_SAVED_STORAGE_KEY = "setupscape:setup-salvo";
const SETUP_SAVED = "sim";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;
type RemovableStorage = Pick<Storage, "removeItem">;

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

function removePreference(storage: RemovableStorage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Sem armazenamento, a marca valia só nesta visita.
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

/** A chave existe neste navegador; armazenamento bloqueado conta como não. */
function hasKey(storage: ReadableStorage | undefined, key: string): boolean {
  try {
    return (storage?.getItem(key) ?? null) !== null;
  } catch {
    return false;
  }
}

/** A pessoa já mexeu na câmera neste navegador. */
export function readCameraHintSeen(storage: ReadableStorage | undefined): boolean {
  return hasKey(storage, CAMERA_HINT_STORAGE_KEY);
}

/** Este navegador já salvou um setup. */
export function readSetupSaved(storage: ReadableStorage | undefined): boolean {
  return hasKey(storage, SETUP_SAVED_STORAGE_KEY);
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
  /** Os efeitos falharam nesta visita (ex.: WebGL sem render target de ponto flutuante): a cena fica no baixo. */
  effectsFailed: boolean;
  markEffectsFailed: () => void;
  /** A pessoa já mexeu na câmera: a dica "Arraste para girar" não aparece mais (guardado). */
  cameraHintSeen: boolean;
  markCameraHintSeen: () => void;
  /** Este navegador já salvou um setup: a galeria de setups prontos não abre sozinha (guardado). */
  setupSaved: boolean;
  markSetupSaved: () => void;
  /** Tira a marca de um envio que o servidor recusou. */
  unmarkSetupSaved: () => void;
}

/** Preferências de visualização fora do JSON da cena: luz, qualidade, a dica da câmera e o "já salvou". */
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
    setupSaved: readSetupSaved(storage()),
    markSetupSaved: () => {
      if (get().setupSaved) return;
      set({ setupSaved: true });
      writePreference(storage(), SETUP_SAVED_STORAGE_KEY, SETUP_SAVED);
    },
    unmarkSetupSaved: () => {
      if (!get().setupSaved) return;
      set({ setupSaved: false });
      removePreference(storage(), SETUP_SAVED_STORAGE_KEY);
    },
  }));
}

export const useViewStore = createViewStore();
