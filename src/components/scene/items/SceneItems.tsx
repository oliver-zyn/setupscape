"use client";

import { useCursor } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useCallback, useMemo, useState } from "react";
import type { AssembledItem } from "@/lib/scene/assembly";
import { deviceQualityLevel } from "@/lib/scene/device-profile";
import { resolveQualityLevel, type QualityLevel } from "@/lib/scene/quality";
import type { Scene } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { nextHighlight } from "../markers";
import { prefersReducedMotion, shouldAnimateSceneChange } from "../motion";
import {
  initialEntries,
  productOfScene,
  reconcileEntries,
  removeEntry,
  type ItemEntries,
} from "./item-motion";
import { ItemMotion, type ItemPointer } from "./ItemMotion";

interface SceneItemsProps {
  /** Saída de `assembleScene`. */
  items: readonly AssembledItem[];
  /** Editor: a peça clicada. Sem ele (link público), as peças não reagem ao ponteiro. */
  onSelect?: (item: AssembledItem) => void;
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
 *
 * No editor (`onSelect`), cada peça é clicável e o ponteiro vira a mãozinha
 * sobre ela; a que está saindo não reage mais.
 */
export function SceneItems({ items, onSelect }: SceneItemsProps) {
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

  const [hovered, setHovered] = useState<string | null>(null);
  const pointer = useMemo<ItemPointer | undefined>(
    () =>
      onSelect && {
        onSelect,
        onHoverChange: (key, entering) => setHovered((current) => nextHighlight(current, key, entering)),
      },
    [onSelect],
  );
  // A peça sob o ponteiro pode sair da cena sem o ponteiro sair dela: aí a mãozinha some.
  const hoveredShown = state.entries.some(
    (entry) => entry.item.key === hovered && entry.motion !== "exit",
  );

  return (
    <>
      {state.entries.map((entry) => (
        <ItemMotion
          key={entry.id}
          entry={entry}
          animateMoves={state.animate}
          onExited={handleExited}
          pointer={entry.motion === "exit" ? undefined : pointer}
        />
      ))}
      {pointer && <PointerCursor shown={hoveredShown} />}
    </>
  );
}

/** A mãozinha sobre a peça clicável, no canvas, como a dos marcadores. */
function PointerCursor({ shown }: { shown: boolean }) {
  const canvas = useThree((three) => three.gl.domElement);
  useCursor(shown, "pointer", "auto", canvas);
  return null;
}

/** O nível de qualidade que vale, como o da cena (`useSceneQuality`), sem os efeitos dele. */
function useQualityLevel(): QualityLevel {
  const preference = useViewStore((state) => state.quality);
  const effectsFailed = useViewStore((state) => state.effectsFailed);
  return resolveQualityLevel(preference, deviceQualityLevel(), effectsFailed);
}
