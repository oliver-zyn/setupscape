"use client";

import { PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";
import {
  applyPose,
  interpolatePose,
  poseForView,
  transitionProgress,
  type CameraPose,
  type CameraView,
} from "./camera";

const NEAR = 0.1;
const FAR = 30;
/**
 * Roda antes dos outros `useFrame`: o `LabelProjector` já projeta com a pose nova.
 * Precisa ser negativa ou zero: no R3F, prioridade positiva desliga o render automático.
 */
const CAMERA_FRAME_PRIORITY = -1;

interface Transition {
  from: CameraPose;
  /** Hora do primeiro quadro da troca; nula até ele ser desenhado. */
  startedAt: number | null;
}

interface FixedCameraProps {
  view: CameraView;
}

/**
 * Câmera parada na vista dada, sem controles de órbita. Na troca de vista,
 * desliza até a nova em uma animação curta, pedindo um quadro por vez
 * (`frameloop="demand"`); com menos movimento pedido pelo sistema, corta direto.
 */
export function FixedCamera({ view }: FixedCameraProps) {
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const invalidate = useThree((state) => state.invalidate);
  const lastPose = useRef<CameraPose | null>(null);
  const transition = useRef<Transition | null>(null);

  useLayoutEffect(() => {
    const from = lastPose.current;
    transition.current =
      from && !prefersReducedMotion() ? { from, startedAt: null } : null;
    invalidate();
  }, [view, invalidate]);

  useFrame(({ size }) => {
    const camera = cameraRef.current;
    if (!camera) {
      return;
    }
    let pose = poseForView(view, size.width / size.height);
    const running = transition.current;
    if (running) {
      const now = performance.now();
      running.startedAt ??= now;
      const progress = transitionProgress(now - running.startedAt);
      pose = interpolatePose(running.from, pose, progress);
      if (progress < 1) {
        invalidate();
      } else {
        transition.current = null;
      }
    }
    applyPose(camera, pose);
    lastPose.current = pose;
  }, CAMERA_FRAME_PRIORITY);

  return <PerspectiveCamera ref={cameraRef} makeDefault near={NEAR} far={FAR} />;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
