"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { projectMarkers } from "./marker-layout";
import type { LabelPoints, SlotMarkerModel } from "./markers";

interface LabelProjectorProps {
  markers: readonly SlotMarkerModel[];
  onProject: (points: LabelPoints) => void;
}

/**
 * Leva cada marcador (encaixe, ponto preferido do rótulo e a silhueta das
 * peças) para pixels do canvas, onde ficam os rótulos HTML. Roda a cada
 * quadro desenhado e só avisa quando algo mudou.
 */
export function LabelProjector({ markers, onProject }: LabelProjectorProps) {
  const lastKey = useRef("");

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const points = projectMarkers(markers, camera, size);
    const key = JSON.stringify(points);
    if (key !== lastKey.current) {
      lastKey.current = key;
      onProject(points);
    }
  });

  return null;
}
