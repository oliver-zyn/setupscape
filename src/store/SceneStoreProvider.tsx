"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { PublicProduct } from "@/lib/catalog/api";
import type { Scene } from "@/lib/scene/schema";
import { createSceneStore, type SceneStore, type SceneStoreApi } from "./scene-store";

const SceneStoreContext = createContext<SceneStoreApi | null>(null);

interface SceneStoreProviderProps {
  /** Cena inicial. Lida só na montagem: depois a cena vive no store. */
  scene: Scene;
  /** Peças já carregadas no servidor, para o cache. Lidas só na montagem. */
  products?: readonly PublicProduct[];
  children: ReactNode;
}

/**
 * Um store por montagem. Para trocar de cena (outro setup na mesma rota),
 * dê outra `key` ao provider: as props só valem na montagem.
 */
export function SceneStoreProvider({ scene, products, children }: SceneStoreProviderProps) {
  const [store] = useState(() => createSceneStore(scene, products));
  return <SceneStoreContext value={store}>{children}</SceneStoreContext>;
}

/** O store da tela, para ações fora do render (ex.: `searchCatalog(store, ...)`). */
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
