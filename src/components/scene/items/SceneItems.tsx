"use client";

import type { Vec3 } from "@/lib/scene/anchors";
import type { AssembledItem } from "@/lib/scene/assembly";
import { ItemBodyView } from "./ItemBodyView";

const MIRROR_X: Vec3 = [-1, 1, 1];
const UNIT_SCALE: Vec3 = [1, 1, 1];

interface SceneItemsProps {
  /** Saída de `assembleScene`. */
  items: readonly AssembledItem[];
}

/** As peças escolhidas, cada uma no seu lugar. */
export function SceneItems({ items }: SceneItemsProps) {
  return items.map((item) => (
    <group
      key={item.key}
      position={item.position}
      rotation-y={item.rotationY}
      scale={item.mirrorX ? MIRROR_X : UNIT_SCALE}
    >
      <ItemBodyView body={item.body} />
    </group>
  ));
}
