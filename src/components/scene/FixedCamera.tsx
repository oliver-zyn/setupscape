"use client";

import { PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";
import type { MotionTiming } from "@/lib/ui/motion-tokens";
import { FULL_STAGE, type StageFrame } from "@/lib/ui/stage-insets";
import {
  applyPose,
  CAMERA_FAR,
  CAMERA_NEAR,
  interpolatePose,
  poseInStage,
  timedProgress,
  VIEW_TRANSITION,
  type CameraPose,
  type CameraView,
} from "./camera";
import { NO_ORBIT, type InteriorOrbit } from "./interior-camera";
import { prefersReducedMotion } from "./motion";
import { useOrbitInput } from "./useOrbitInput";

/**
 * Roda antes dos outros `useFrame`: o `LabelProjector` já projeta com a pose nova.
 * Precisa ser negativa ou zero: no R3F, prioridade positiva desliga o render automático.
 */
const CAMERA_FRAME_PRIORITY = -1;

interface Transition {
  from: CameraPose;
  timing: MotionTiming;
  /** Hora do primeiro quadro da troca; nula até ele ser desenhado. */
  startedAt: number | null;
}

interface FixedCameraProps {
  view: CameraView;
  /**
   * A interface por cima do palco: a vista se centra no espaço livre. Sem
   * ele, no centro do canvas (link público).
   */
  frame?: StageFrame;
  /**
   * "Ver por dentro": a vista com o giro da pessoa (`useOrbitInput`), que
   * recomeça do zero a cada entrada. `view` é a mesma vista sem giro: trocar
   * de vista (entrar ou sair) desliza como sempre.
   */
  orbitView?: (orbit: InteriorOrbit) => CameraView;
}

/**
 * Câmera parada na vista dada; só o "Ver por dentro" gira, e pouco
 * (`orbitView`). Na troca de vista,
 * desliza até a nova em uma animação curta; quando um painel abre ou fecha,
 * recentraliza no tempo dele (`frame.motion`). Pede um quadro por vez
 * (`frameloop="demand"`); com menos movimento pedido pelo sistema, corta direto.
 */
export function FixedCamera({ view, frame = FULL_STAGE, orbitView }: FixedCameraProps) {
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const invalidate = useThree((state) => state.invalidate);
  const lastPose = useRef<CameraPose | null>(null);
  const transition = useRef<Transition | null>(null);
  const orbit = useRef<InteriorOrbit>(NO_ORBIT);
  const orbiting = orbitView !== undefined;
  useOrbitInput(orbiting, orbit);

  useLayoutEffect(() => {
    orbit.current = NO_ORBIT;
  }, [orbiting]);

  useLayoutEffect(() => {
    transition.current = transitionFrom(lastPose.current, VIEW_TRANSITION);
    invalidate();
  }, [view, invalidate]);

  // Só abrir ou fechar um painel traz `motion` novo; redimensionar mantém o mesmo e vai direto.
  useLayoutEffect(() => {
    if (frame.motion) {
      transition.current = transitionFrom(lastPose.current, frame.motion);
    }
  }, [frame.motion]);

  useLayoutEffect(() => {
    invalidate();
  }, [frame.insets, invalidate]);

  useFrame(({ size }) => {
    const camera = cameraRef.current;
    if (!camera) {
      return;
    }
    let pose = poseInStage(orbitView ? orbitView(orbit.current) : view, size, frame.insets);
    const running = transition.current;
    if (running) {
      const now = performance.now();
      running.startedAt ??= now;
      const progress = timedProgress(running.timing, now - running.startedAt);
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

  return <PerspectiveCamera ref={cameraRef} makeDefault near={CAMERA_NEAR} far={CAMERA_FAR} />;
}

/** Transição a partir da pose do último quadro; nenhuma antes do primeiro ou com menos movimento. */
function transitionFrom(from: CameraPose | null, timing: MotionTiming): Transition | null {
  return from && !prefersReducedMotion() ? { from, timing, startedAt: null } : null;
}
