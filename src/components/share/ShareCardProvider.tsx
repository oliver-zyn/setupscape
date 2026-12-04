"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import type { SceneSnapshot } from "./SceneCapture";

interface ShareCardContextValue {
  /** Captura da cena 3D; null enquanto o canvas não existe. */
  snapshot: SceneSnapshot | null;
  setSnapshot: (snapshot: SceneSnapshot | null) => void;
}

const ShareCardContext = createContext<ShareCardContextValue | null>(null);

/**
 * Liga a cena 3D (coluna da esquerda) aos botões do card (coluna da
 * direita) na página do link público.
 */
export function ShareCardProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshotState] = useState<SceneSnapshot | null>(null);
  // Função no estado: o setter sem o embrulho a chamaria como atualizador.
  const setSnapshot = useCallback(
    (next: SceneSnapshot | null) => setSnapshotState(() => next),
    [],
  );
  const value = useMemo(() => ({ snapshot, setSnapshot }), [snapshot, setSnapshot]);
  return <ShareCardContext value={value}>{children}</ShareCardContext>;
}

export function useShareCard(): ShareCardContextValue {
  const value = use(ShareCardContext);
  if (value === null) throw new Error("useShareCard precisa de um ShareCardProvider em volta.");
  return value;
}
