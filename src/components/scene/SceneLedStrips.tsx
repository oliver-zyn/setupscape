"use client";

import type { Euler } from "@react-three/fiber";
import { LED_STRIP_ROTATION_ORDER, type AssembledStrip } from "@/lib/scene/led-strips";
import { ItemBodyView } from "./items/ItemBodyView";

interface SceneLedStripsProps {
  /** Saída de `assembleScene` (`ledStrips.items`). */
  strips: readonly AssembledStrip[];
}

/** As fitas acesas, cada uma no lugar e no giro dela (sem o GLB, a caixa fina); não reagem ao ponteiro nem animam. */
export function SceneLedStrips({ strips }: SceneLedStripsProps) {
  return (
    <>
      {strips.map((strip) => (
        <group key={strip.key} name={strip.key} position={strip.position} rotation={rotationOf(strip)}>
          <ItemBodyView body={strip.body} />
        </group>
      ))}
    </>
  );
}

function rotationOf({ rotation: [x, y, z] }: AssembledStrip): Euler {
  return [x, y, z, LED_STRIP_ROTATION_ORDER];
}
