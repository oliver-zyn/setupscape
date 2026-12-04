"use client";

import { createContext, useContext } from "react";
import type { ModelManifest } from "@/lib/models/manifest";

/**
 * O manifesto que a cena usa: o painel confere com ele se os monitores
 * cabem na mesa, exatamente como a cena vai desenhá-los.
 */
export const ModelManifestContext = createContext<ModelManifest | null>(null);

export function useModelManifest(): ModelManifest | null {
  return useContext(ModelManifestContext);
}
