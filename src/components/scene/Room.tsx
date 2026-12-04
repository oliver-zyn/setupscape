"use client";

import type { ModelEntry } from "@/lib/models/manifest";
import {
  ROOM_FLOOR_FINISH,
  ROOM_PATCHES,
  ROOM_TRIM_FINISH,
  ROOM_WALL_ROUGHNESS,
  SURROUND_BASEBOARDS,
  SURROUND_PATCHES,
  type RoomPatch,
  type SurfaceFinish,
} from "@/lib/scene/room-surfaces";
import { ModelInstance } from "./models/ModelInstance";

interface RoomProps {
  /** Modelo do quarto no manifesto (`room_basic`); `null` usa os planos. */
  model: ModelEntry | null;
  wallColor: string;
}

/**
 * Quarto do GLB com a cor da cena nas paredes (`paint_main`), e o chão e as
 * paredes continuados além dele (`SURROUND_PATCHES`), para a câmera nunca
 * ver o fundo da cena pelos lados abertos. Só recebe sombra: chão e paredes
 * projetando sombra só custariam o mapa.
 */
export function Room({ model, wallColor }: RoomProps) {
  return (
    <>
      <ModelInstance
        model={model}
        color={wallColor}
        castShadow={false}
        fallback={<RoomPlanes patches={ROOM_PATCHES} wallColor={wallColor} />}
      >
        <SurroundBaseboards />
      </ModelInstance>
      <RoomPlanes patches={SURROUND_PATCHES} wallColor={wallColor} />
    </>
  );
}

interface RoomPlanesProps {
  patches: readonly RoomPatch[];
  wallColor: string;
}

/** Chão e paredes em planos, só recebendo sombra. */
function RoomPlanes({ patches, wallColor }: RoomPlanesProps) {
  const wall: SurfaceFinish = { color: wallColor, roughness: ROOM_WALL_ROUGHNESS };
  return (
    <group>
      {patches.map(({ kind, position, rotation, size: [width, height] }) => (
        <mesh key={position.join()} position={position} rotation={rotation} receiveShadow>
          <planeGeometry args={[width, height]} />
          <FinishMaterial finish={kind === "floor" ? ROOM_FLOOR_FINISH : wall} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * O rodapé do GLB continuado com as paredes. Só com o GLB carregado: o
 * quarto em planos não tem rodapé.
 */
function SurroundBaseboards() {
  return (
    <group>
      {SURROUND_BASEBOARDS.map(({ position, size }) => (
        <mesh key={position.join()} position={position} receiveShadow>
          <boxGeometry args={[...size]} />
          <FinishMaterial finish={ROOM_TRIM_FINISH} />
        </mesh>
      ))}
    </group>
  );
}

function FinishMaterial({ finish }: { finish: SurfaceFinish }) {
  return <meshStandardMaterial color={finish.color} roughness={finish.roughness} metalness={0} />;
}
