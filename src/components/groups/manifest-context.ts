"use client";

import { createContext, useContext } from "react";
import type { ModelManifest } from "@/lib/models/manifest";

/** O manifesto da cena: o painel confere se os monitores cabem exatamente como a cena vai desenhá-los. */
export const ModelManifestContext = createContext<ModelManifest | null>(null);

export function useModelManifest(): ModelManifest | null {
  return useContext(ModelManifestContext);
}
