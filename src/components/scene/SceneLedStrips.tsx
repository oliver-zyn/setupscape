"use client";

import type { Euler } from "@react-three/fiber";
import { LED_STRIP_ROTATION_ORDER, type AssembledStrip } from "@/lib/scene/led-strips";
import { ItemBodyView } from "./items/ItemBodyView";

interface SceneLedStripsProps {
  /** Saída de `assembleScene` (`ledStrips.items`). */
  strips: readonly AssembledStrip[];
}

/**
 * As fitas de LED acesas, cada uma no lugar e no giro dela: o `led_strip`
 * esticado ou, sem o GLB, a caixa fina da categoria. A lente acende pelo
 * `emissive_strip` (a luz da cena põe a cor); não são peças escolhidas, então
 * não reagem ao ponteiro nem animam ao entrar.
 */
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
