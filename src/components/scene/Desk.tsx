"use client";

import { DESK } from "@/lib/scene/anchors";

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
  frameColor: string;
}

/** Mesa provisória em caixas até o GLB `desk_120` entrar (T07). */
export function Desk({ frameColor }: DeskProps) {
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
