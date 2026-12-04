"use client";

import { useCursor } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { SlotMarkerModel } from "./markers";
import { SlotMarker } from "./SlotMarker";

interface SlotMarkersProps {
  markers: readonly SlotMarkerModel[];
  isActive: (groupId: SlotGroupId) => boolean;
  /** Ponteiro sobre um disco ou rótulo; o foco de teclado não conta. */
  pointerOverSlot: boolean;
  onHoverChange: (groupId: SlotGroupId, hovered: boolean) => void;
  onSelect: (groupId: SlotGroupId) => void;
}

/**
 * Os discos dos encaixes vazios na cena 3D; o grupo preenchido não tem disco,
 * porque a peça fica em cima dele. Os rótulos ficam no HTML por cima.
 */
export function SlotMarkers({
  markers,
  isActive,
  pointerOverSlot,
  onHoverChange,
  onSelect,
}: SlotMarkersProps) {
  const canvas = useThree((state) => state.gl.domElement);
  useCursor(pointerOverSlot, "pointer", "auto", canvas);

  return markers
    .filter((marker) => !marker.filled)
    .map((marker) => (
      <SlotMarker
        key={marker.groupId}
        placement={marker.placement}
        active={isActive(marker.groupId)}
        onHoverChange={(hovered) => onHoverChange(marker.groupId, hovered)}
        onSelect={() => onSelect(marker.groupId)}
      />
    ));
}
