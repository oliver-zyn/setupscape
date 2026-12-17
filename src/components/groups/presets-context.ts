"use client";

import { createContext, useContext } from "react";
import type { EditorPreset } from "@/lib/presets/schema";

/** Os setups prontos da galeria, resolvidos no servidor. */
export const PresetsContext = createContext<readonly EditorPreset[]>([]);

export function usePresets(): readonly EditorPreset[] {
  return useContext(PresetsContext);
}
