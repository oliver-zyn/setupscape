"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import type { SceneSnapshot } from "@/components/scene/SceneCapture";

interface ShareCardContextValue {
  /** Captura da cena 3D; null enquanto o canvas não existe. */
  snapshot: SceneSnapshot | null;
  /** A cena 3D não abriu neste navegador (sem WebGL, por exemplo). */
  sceneFailed: boolean;
  setSnapshot: (snapshot: SceneSnapshot | null) => void;
  markSceneFailed: () => void;
}

const ShareCardContext = createContext<ShareCardContextValue | null>(null);

/**
 * Liga a cena 3D à captura dela: na página do link público, aos botões do
 * card; no editor, ao "Salvar e compartilhar", que manda a imagem da cena
 * para a prévia do link.
 */
export function ShareCardProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshotState] = useState<SceneSnapshot | null>(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  // Função no estado: o setter sem o embrulho a chamaria como atualizador.
  const setSnapshot = useCallback(
    (next: SceneSnapshot | null) => setSnapshotState(() => next),
    [],
  );
  const markSceneFailed = useCallback(() => setSceneFailed(true), []);
  const value = useMemo(
    () => ({ snapshot, sceneFailed, setSnapshot, markSceneFailed }),
    [snapshot, sceneFailed, setSnapshot, markSceneFailed],
  );
  return <ShareCardContext value={value}>{children}</ShareCardContext>;
}

export function useShareCard(): ShareCardContextValue {
  const value = useOptionalShareCard();
  if (value === null) throw new Error("useShareCard precisa de um ShareCardProvider em volta.");
  return value;
}

/** Como `useShareCard`, mas null sem o provider em volta (a captura é opcional ali). */
export function useOptionalShareCard(): ShareCardContextValue | null {
  return use(ShareCardContext);
}
