"use client";

import { useCallback, useState } from "react";
import type { AssembledItem } from "@/lib/scene/assembly";
import { deviceQualityLevel } from "@/lib/scene/device-profile";
import { resolveQualityLevel, type QualityLevel } from "@/lib/scene/quality";
import type { Scene } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { prefersReducedMotion, shouldAnimateSceneChange } from "../motion";
import {
  initialEntries,
  productOfScene,
  reconcileEntries,
  removeEntry,
  type ItemEntries,
} from "./item-motion";
import { ItemMotion } from "./ItemMotion";

interface SceneItemsProps {
  /** Saída de `assembleScene`. */
  items: readonly AssembledItem[];
}

interface ItemsState extends ItemEntries {
  /** A montagem que gerou as peças. */
  items: readonly AssembledItem[];
  /** A cena do store naquela montagem: outra cena agora é edição de quem usa. */
  scene: Scene;
  /** A última mudança anima: as peças que trocaram de lugar deslizam. */
  animate: boolean;
}

/**
 * As peças escolhidas, cada uma no seu lugar. Peça escolhida no painel entra
 * com uma mola, a trocada (por outra peça, mesmo do mesmo modelo) sai
 * encolhendo enquanto a nova cresce e a que muda de lugar no tampo desliza.
 * Na montagem inicial, num setup salvo ou num link, as peças chegam do
 * catálogo sem a cena mudar: aparecem no lugar. Com menos movimento pedido
 * pelo sistema ou na qualidade baixa, tudo troca direto.
 */
export function SceneItems({ items }: SceneItemsProps) {
  const scene = useSceneStore((state) => state.scene);
  const quality = useQualityLevel();
  const [state, setState] = useState<ItemsState>(() => ({
    ...initialEntries(items, productOfScene(scene)),
    items,
    scene,
    animate: false,
  }));

  if (state.items !== items) {
    const animate = shouldAnimateSceneChange({
      sceneChanged: state.scene !== scene,
      reducedMotion: prefersReducedMotion(),
      quality,
    });
    setState({
      ...reconcileEntries(state, items, productOfScene(scene), animate),
      items,
      scene,
      animate,
    });
  }

  const handleExited = useCallback((id: string) => {
    setState((current) => removeEntry(current, id));
  }, []);

  return state.entries.map((entry) => (
    <ItemMotion
      key={entry.id}
      entry={entry}
      animateMoves={state.animate}
      onExited={handleExited}
    />
  ));
}

/** O nível de qualidade que vale, como o da cena (`useSceneQuality`), sem os efeitos dele. */
function useQualityLevel(): QualityLevel {
  const preference = useViewStore((state) => state.quality);
  const effectsFailed = useViewStore((state) => state.effectsFailed);
  return resolveQualityLevel(preference, deviceQualityLevel(), effectsFailed);
}
