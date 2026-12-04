"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { projectToScreen } from "./camera";
import type { LabelPoints, SlotMarkerModel } from "./markers";

interface LabelProjectorProps {
  markers: readonly SlotMarkerModel[];
  onProject: (points: LabelPoints) => void;
}

/**
 * Leva a ponta de cada haste para pixels do canvas, onde ficam os rótulos
 * HTML. Roda a cada quadro desenhado e só avisa quando algum ponto mudou.
 */
export function LabelProjector({ markers, onProject }: LabelProjectorProps) {
  const lastKey = useRef("");

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const points: LabelPoints = {};
    for (const marker of markers) {
      points[marker.groupId] = projectToScreen(marker.labelPosition, camera, size);
    }
    const key = JSON.stringify(points);
    if (key !== lastKey.current) {
      lastKey.current = key;
      onProject(points);
    }
  });

  return null;
}
