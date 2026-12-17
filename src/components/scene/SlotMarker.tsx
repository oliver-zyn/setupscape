"use client";

import { useThree, type ThreeEvent } from "@react-three/fiber";
import type {
  AnchorSurface,
  MarkerPlacement,
  Vec3,
} from "@/lib/scene/anchors";
import { clickEndsGesture } from "./camera-input";
import { MARKER_ACCENT } from "./markers";

const IDLE_COLOR = "#ffffff";
const DOT_RADIUS = 0.045;
/** Afasta o disco da superfície para não brigar com ela no depth buffer. */
const LIFT = 0.003;

const FACE_UP: Vec3 = [-Math.PI / 2, 0, 0];
const DOT_POSE: Record<AnchorSurface, { position: Vec3; rotation: Vec3 }> = {
  desk: { position: [0, LIFT, 0], rotation: FACE_UP },
  floor: { position: [0, LIFT, 0], rotation: FACE_UP },
  wall: { position: [0, 0, LIFT], rotation: [0, 0, 0] },
};

interface SlotMarkerProps {
  placement: MarkerPlacement;
  active: boolean;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
}

/**
 * Disco discreto no encaixe vazio, onde a peça entraria. A linha até o rótulo
 * fica no HTML, porque o rótulo pode se afastar para não cobrir outra peça.
 */
export function SlotMarker({
  placement,
  active,
  onHoverChange,
  onSelect,
}: SlotMarkerProps) {
  const dot = DOT_POSE[placement.surface];
  const get = useThree((state) => state.get);

  function handleClick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    // Um arrasto girou a câmera: não é clique no disco.
    if (clickEndsGesture(get().gl.domElement, event.delta)) return;
    onSelect();
  }

  function handlePointerOver(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation();
    onHoverChange(true);
  }

  return (
    <mesh
      position={[
        placement.position[0] + dot.position[0],
        placement.position[1] + dot.position[1],
        placement.position[2] + dot.position[2],
      ]}
      rotation={dot.rotation}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={() => onHoverChange(false)}
    >
      <circleGeometry args={[DOT_RADIUS, 32]} />
      <meshBasicMaterial
        color={active ? MARKER_ACCENT : IDLE_COLOR}
        transparent
        opacity={active ? 0.95 : 0.6}
        depthWrite={false}
      />
    </mesh>
  );
}
