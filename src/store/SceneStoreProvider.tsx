"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Scene } from "@/lib/scene/schema";
import { createSceneStore, type SceneStore, type SceneStoreApi } from "./scene-store";

const SceneStoreContext = createContext<SceneStoreApi | null>(null);

interface SceneStoreProviderProps {
  /** Cena inicial. Lida só na montagem: depois a cena vive no store. */
  scene: Scene;
  children: ReactNode;
}

/**
 * Um store por montagem. Para trocar de cena (outro setup na mesma rota),
 * dê outra `key` ao provider: as props só valem na montagem.
 */
export function SceneStoreProvider({ scene, children }: SceneStoreProviderProps) {
  const [store] = useState(() => createSceneStore(scene));
  return <SceneStoreContext value={store}>{children}</SceneStoreContext>;
}

/** O store da tela, para ações fora do render (ex.: ler a cena atual num evento). */
export function useSceneStoreApi(): SceneStoreApi {
  const store = useContext(SceneStoreContext);
  if (!store) {
    throw new Error("useSceneStoreApi e useSceneStore precisam de um SceneStoreProvider acima");
  }
  return store;
}

/** Lê uma fatia do store; o componente só renderiza de novo quando ela muda. */
export function useSceneStore<T>(selector: (state: SceneStore) => T): T {
  return useStore(useSceneStoreApi(), selector);
}
