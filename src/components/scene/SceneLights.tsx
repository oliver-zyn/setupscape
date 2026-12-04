"use client";

const SKY_COLOR = "#ffffff";
const GROUND_COLOR = "#b9b4ac";
const SUN_POSITION = [0.8, 3.6, 2.4] as const;
const SHADOW_MAP_SIZE = 1024;
/** Metade do lado da área com sombra: mesa, cadeira e extras do chão. */
const SHADOW_EXTENT = 1.8;

/** Luz suave: céu e chão difusos e um sol com sombra num mapa pequeno. */
export function SceneLights() {
  return (
    <>
      <hemisphereLight
        color={SKY_COLOR}
        groundColor={GROUND_COLOR}
        intensity={3}
      />
      <directionalLight
        position={SUN_POSITION}
        intensity={2.2}
        castShadow
        shadow-mapSize={[SHADOW_MAP_SIZE, SHADOW_MAP_SIZE]}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={0.5}
        shadow-camera-far={9}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-radius={4}
      />
    </>
  );
}
