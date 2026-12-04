"use client";

import type { ModelEntry } from "@/lib/models/manifest";
import { DESK } from "@/lib/scene/anchors";
import { ModelInstance } from "./models/ModelInstance";

/** Tampo em madeira; a cor da cena vai na estrutura, como no `desk_120`. */
const TOP_COLOR = "#c9a47c";
const TOP_THICKNESS = 0.03;
const LEG_SIZE = 0.045;
/** Da borda do tampo até a face externa da perna. */
const LEG_INSET = 0.03;
const LEG_HEIGHT = DESK.topHeight - TOP_THICKNESS;
const LEG_X = DESK.width / 2 - LEG_INSET - LEG_SIZE / 2;
const LEG_Z = DESK.depth / 2 - LEG_INSET - LEG_SIZE / 2;
const LEG_POSITIONS = [
  [-LEG_X, LEG_HEIGHT / 2, -LEG_Z],
  [LEG_X, LEG_HEIGHT / 2, -LEG_Z],
  [-LEG_X, LEG_HEIGHT / 2, LEG_Z],
  [LEG_X, LEG_HEIGHT / 2, LEG_Z],
] as const;

interface DeskProps {
  /** Modelo da mesa no manifesto (`desk_120`); `null` usa as caixas. */
  model: ModelEntry | null;
  frameColor: string;
}

/** Mesa do GLB com a cor da cena na estrutura (`paint_main`). */
export function Desk({ model, frameColor }: DeskProps) {
  return (
    <ModelInstance
      model={model}
      params={{ cor: frameColor }}
      fallback={<BoxDesk frameColor={frameColor} />}
    />
  );
}

interface BoxDeskProps {
  frameColor: string;
}

/** Mesa em caixas, nas medidas do `desk_120`: sem modelo ou enquanto ele carrega. */
function BoxDesk({ frameColor }: BoxDeskProps) {
  return (
    <group>
      <mesh
        position={[0, DESK.topHeight - TOP_THICKNESS / 2, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[DESK.width, TOP_THICKNESS, DESK.depth]} />
        <meshStandardMaterial color={TOP_COLOR} roughness={0.7} />
      </mesh>
      {LEG_POSITIONS.map((position) => (
        <mesh key={position.join()} position={position} castShadow>
          <boxGeometry args={[LEG_SIZE, LEG_HEIGHT, LEG_SIZE]} />
          <meshStandardMaterial
            color={frameColor}
            roughness={0.6}
            metalness={0.1}
          />
        </mesh>
      ))}
    </group>
  );
}
