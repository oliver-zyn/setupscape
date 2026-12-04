"use client";

import { PerspectiveCamera } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";
import { fitVerticalFov, type CameraView } from "./camera";

const NEAR = 0.1;
const FAR = 30;

interface FixedCameraProps {
  view: CameraView;
}

/** Câmera parada na vista dada, sem controles de órbita. */
export function FixedCamera({ view }: FixedCameraProps) {
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  const fov = fitVerticalFov(view, aspect);

  useLayoutEffect(() => {
    cameraRef.current?.lookAt(...view.target);
    // Com frameloop="demand", trocar só o alvo não pede quadro novo sozinho.
    invalidate();
  }, [view, invalidate]);

  return (
    <PerspectiveCamera
      ref={cameraRef}
      makeDefault
      position={view.position}
      fov={fov}
      near={NEAR}
      far={FAR}
    />
  );
}
