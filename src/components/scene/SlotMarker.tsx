"use client";

import type { ThreeEvent } from "@react-three/fiber";
import type {
  AnchorSurface,
  MarkerPlacement,
  Vec3,
} from "@/lib/scene/anchors";
import { MARKER_ACCENT } from "./markers";

const IDLE_COLOR = "#ffffff";
const DOT_RADIUS = 0.045;
const STEM_RADIUS = 0.002;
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
  /** Altura da haste, do disco até o rótulo, em metros. */
  labelHeight: number;
  active: boolean;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
}

/** Disco discreto no encaixe, com a haste que leva ao rótulo. */
export function SlotMarker({
  placement,
  labelHeight,
  active,
  onHoverChange,
  onSelect,
}: SlotMarkerProps) {
  const color = active ? MARKER_ACCENT : IDLE_COLOR;
  const dot = DOT_POSE[placement.surface];

  function handleClick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    onSelect();
  }

  function handlePointerOver(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation();
    onHoverChange(true);
  }

  return (
    <group position={placement.position}>
      <mesh
        position={dot.position}
        rotation={dot.rotation}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={() => onHoverChange(false)}
      >
        <circleGeometry args={[DOT_RADIUS, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={active ? 0.95 : 0.6}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[dot.position[0], labelHeight / 2, dot.position[2]]}>
        <cylinderGeometry args={[STEM_RADIUS, STEM_RADIUS, labelHeight, 6]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.7}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
