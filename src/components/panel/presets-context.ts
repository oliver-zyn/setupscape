"use client";

import { createContext, useContext } from "react";
import type { EditorPreset } from "@/lib/presets/schema";

/** Os modelos de "Começar de um modelo", resolvidos no servidor; vazio, o botão não aparece. */
export const PresetsContext = createContext<readonly EditorPreset[]>([]);

export function usePresets(): readonly EditorPreset[] {
  return useContext(PresetsContext);
}
