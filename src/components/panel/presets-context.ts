"use client";

import { createContext, useContext } from "react";
import type { ResolvedPreset } from "@/lib/presets/schema";

/** Os modelos de "Começar de um modelo", resolvidos no servidor; vazio, o botão não aparece. */
export const PresetsContext = createContext<readonly ResolvedPreset[]>([]);

export function usePresets(): readonly ResolvedPreset[] {
  return useContext(PresetsContext);
}
