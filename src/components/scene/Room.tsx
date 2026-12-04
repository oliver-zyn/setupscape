"use client";

import type { ModelEntry } from "@/lib/models/manifest";
import { ROOM } from "@/lib/scene/anchors";
import { ModelInstance } from "./models/ModelInstance";

const FLOOR_COLOR = "#c8c0b4";
const CENTER_X = ROOM.leftWallX + ROOM.width / 2;
const CENTER_Z = ROOM.backWallZ + ROOM.depth / 2;
const QUARTER_TURN = Math.PI / 2;

interface RoomProps {
  /** Modelo do quarto no manifesto (`room_basic`); `null` usa os planos. */
  model: ModelEntry | null;
  wallColor: string;
}

/**
 * Quarto do GLB com a cor da cena nas paredes (`paint_main`). Só recebe
 * sombra: chão e paredes projetando sombra só custariam o mapa.
 */
export function Room({ model, wallColor }: RoomProps) {
  return (
    <ModelInstance
      model={model}
      params={{ cor: wallColor }}
      castShadow={false}
      fallback={<PlaneRoom wallColor={wallColor} />}
    />
  );
}

interface PlaneRoomProps {
  wallColor: string;
}

/** Chão, parede de fundo e parede da esquerda em planos, só recebendo sombra. */
function PlaneRoom({ wallColor }: PlaneRoomProps) {
  return (
    <group>
      <mesh
        position={[CENTER_X, 0, CENTER_Z]}
        rotation-x={-QUARTER_TURN}
        receiveShadow
      >
        <planeGeometry args={[ROOM.width, ROOM.depth]} />
        <meshStandardMaterial color={FLOOR_COLOR} roughness={0.9} />
      </mesh>
      <mesh
        position={[CENTER_X, ROOM.wallHeight / 2, ROOM.backWallZ]}
        receiveShadow
      >
        <planeGeometry args={[ROOM.width, ROOM.wallHeight]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      <mesh
        position={[ROOM.leftWallX, ROOM.wallHeight / 2, CENTER_Z]}
        rotation-y={QUARTER_TURN}
        receiveShadow
      >
        <planeGeometry args={[ROOM.depth, ROOM.wallHeight]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
    </group>
  );
}
