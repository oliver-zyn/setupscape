"use client";

import { PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import {
  Raycaster,
  Vector2,
  Vector3,
  type Mesh,
  type Object3D,
  type PerspectiveCamera as PerspectiveCameraImpl,
} from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import type { MotionTiming } from "@/lib/ui/motion-tokens";
import { FULL_STAGE, type StageFrame } from "@/lib/ui/stage-insets";
import {
  applyPose,
  CAMERA_FAR,
  CAMERA_NEAR,
  interpolatePose,
  timedProgress,
  VIEW_TRANSITION,
  type CameraPose,
  type CameraView,
} from "./camera";
import type { CameraTurn } from "./camera-input";
import {
  lerpOrbit,
  orbitOfView,
  orbitPose,
  poseInRoom,
  rotateOrbit,
  sameOrbit,
  settleOrbit,
  startPose,
  zoomOrbit,
  type CameraLimits,
  type FreeOrbit,
  type OrbitStage,
} from "./free-camera";
import { prefersReducedMotion } from "./motion";
import { useCameraInput, type CameraInputHandlers, type ClientPoint } from "./useCameraInput";

/**
 * Roda antes dos outros `useFrame`: o `LabelProjector` já projeta com a pose nova.
 * Precisa ser negativa ou zero: no R3F, prioridade positiva desliga o render automático.
 */
const CAMERA_FRAME_PRIORITY = -1;

/** Amortecimento curto da câmera atrás da mão (constante de tempo, ms); nenhum com menos movimento. */
const DAMPING_MS = 45;

interface Transition {
  from: CameraPose;
  timing: MotionTiming;
  /** Hora do primeiro quadro da troca; nula até ele ser desenhado. */
  startedAt: number | null;
}

/**
 * O que a câmera guarda fora do canvas (que se refaz quando a qualidade liga
 * ou desliga os efeitos): a vista de agora com a órbita da pessoa nela e a
 * última vista de fora, para onde sair do "Por dentro" volta.
 */
export class CameraMemory {
  private key: string | null = null;
  private interior = false;
  private outside: { key: string; orbit: FreeOrbit | null } | null = null;
  /** A órbita da pessoa na vista; `null` na vista, sem mexer. */
  private kept: FreeOrbit | null = null;

  /** A órbita da pessoa na vista de agora. */
  orbit(): FreeOrbit | null {
    return this.kept;
  }

  /** A órbita guardada para a vista `key`, se ela é a de agora (o canvas foi refeito). */
  restored(key: string): FreeOrbit | null {
    return this.key === key ? this.kept : null;
  }

  keep(orbit: FreeOrbit | null): void {
    this.kept = orbit;
  }

  /**
   * Entra na vista `key`; `false` se já estava nela. A de fora fica guardada
   * ao entrar no "Por dentro", e voltar a ela (a mesma chave) traz a órbita de volta.
   */
  enter(key: string, interior: boolean): boolean {
    if (this.key === key) return false;
    if (this.key !== null && !this.interior) this.outside = { key: this.key, orbit: this.kept };
    this.kept = !interior && this.outside?.key === key ? this.outside.orbit : null;
    this.key = key;
    this.interior = interior;
    return true;
  }
}

interface FreeCameraProps {
  /** A vista de partida: a fixa da mesa ou a do "Ver por dentro". */
  view: CameraView;
  /**
   * Muda quando a pessoa pede uma vista (o botão, `V`, mesmo a de agora) ou
   * entra e sai do "Por dentro": a câmera desliza até ela.
   */
  viewKey: string;
  /** O "Ver por dentro": a órbita não é guardada para a volta. */
  interior?: boolean;
  limits: CameraLimits;
  /**
   * A interface por cima do palco: a vista se centra no espaço livre. Sem
   * ele, no centro do canvas.
   */
  frame?: StageFrame;
  memory: CameraMemory;
  /** A pessoa mexeu na câmera (uma vez depois de cada vista pedida). */
  onMove?: () => void;
}

/**
 * A câmera da cena. Parada, fica na vista dada; trocar de vista desliza
 * até a nova numa animação curta, e abrir ou fechar um painel recentraliza
 * no tempo dele (`frame.motion`). A pessoa gira em volta do pivô
 * (arrastando ou com as setas) e aproxima para onde aponta (roda, pinça,
 * `+`/`-`), sempre dentro dos limites (`free-camera.ts`): a imagem nunca
 * mostra o lado de fora do quarto. Pede um quadro por vez
 * (`frameloop="demand"`); com menos movimento pedido pelo sistema, corta
 * direto e sem amortecimento. A pose vai em `data-camera` no canvas.
 */
export function FreeCamera({ view, viewKey, interior = false, limits, frame = FULL_STAGE, memory, onMove }: FreeCameraProps) {
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const get = useThree((state) => state.get);
  const invalidate = useThree((state) => state.invalidate);
  const lastPose = useRef<CameraPose | null>(null);
  const transition = useRef<Transition | null>(null);
  /** A órbita mostrada, que segue a da pessoa (`memory.orbit`) com o amortecimento. */
  const shown = useRef<FreeOrbit | null>(memory.restored(viewKey));
  const lastTick = useRef(0);
  const stage = useRef<OrbitStage | null>(null);
  const reported = useRef(false);
  const epoch = useRef(0);
  const onMoveRef = useRef(onMove);
  const handlers = useRef<CameraInputHandlers>(IDLE_HANDLERS);

  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  // Outra vista pedida: a órbita da de fora fica guardada, e a câmera desliza até a nova.
  useLayoutEffect(() => {
    if (memory.enter(viewKey, interior)) {
      shown.current = memory.orbit();
      reported.current = false;
      epoch.current += 1;
    }
    transition.current = transitionFrom(lastPose.current, VIEW_TRANSITION);
    invalidate();
  }, [view, viewKey, interior, memory, invalidate]);

  // Só abrir ou fechar um painel traz `motion` novo; redimensionar mantém o mesmo e vai direto.
  useLayoutEffect(() => {
    if (frame.motion) {
      transition.current = transitionFrom(lastPose.current, frame.motion);
    }
  }, [frame.motion]);

  // A mão da pessoa: gira e aproxima a partir da órbita de agora, no palco do último quadro.
  useEffect(() => {
    let focus: { at: ClientPoint | null; epoch: number; point: Vec3 | null } | null = null;

    /** A órbita de agora (a da vista, se a pessoa ainda não mexeu) e o palco em que ela vale. */
    function current(): { orbit: FreeOrbit; stage: OrbitStage } | null {
      const at = stage.current;
      if (!at) return null;
      return { orbit: settleOrbit(memory.orbit() ?? orbitOfView(at.view), at), stage: at };
    }

    /** Muda a órbita da pessoa (a câmera vai atrás) e avisa, uma vez por vista, que ela mexeu. */
    function moveTo(next: FreeOrbit, from: FreeOrbit) {
      if (sameOrbit(next, from)) return;
      // Parada até aqui: o amortecimento conta do agora, não do último quadro (que pode ser de minutos atrás).
      if (shown.current === null || shown.current === memory.orbit()) lastTick.current = performance.now();
      shown.current ??= from;
      memory.keep(next);
      invalidate();
      if (!reported.current) {
        reported.current = true;
        onMoveRef.current?.();
      }
    }

    /**
     * O ponto da cena sob `at` (ou sob o pivô, no centro da imagem), pela
     * câmera como está na tela. O zoom mantém o ponto sob o cursor parado:
     * enquanto o cursor não anda e a câmera não gira, o mesmo ponto vale.
     */
    function focusPoint(at: ClientPoint | null, orbit: FreeOrbit): Vec3 | null {
      if (focus && focus.epoch === epoch.current && sameSpot(focus.at, at)) return focus.point;
      const point = pickScenePoint(get(), at, orbit.pivot);
      focus = { at, epoch: epoch.current, point };
      return point;
    }

    handlers.current = {
      turn: ({ yaw, pitch }: CameraTurn) => {
        const now = current();
        if (!now) return;
        epoch.current += 1;
        moveTo(rotateOrbit(now.orbit, yaw, pitch, now.stage), now.orbit);
      },
      zoom: (factor: number, at: ClientPoint | null) => {
        const now = current();
        if (!now) return;
        moveTo(zoomOrbit(now.orbit, factor, focusPoint(at, now.orbit), now.stage), now.orbit);
      },
    };
    return () => {
      handlers.current = IDLE_HANDLERS;
    };
  }, [get, invalidate, memory]);
  useCameraInput(handlers);

  /** Põe a câmera na pose deste instante: a de cada quadro. */
  function showPose(size: CanvasSize) {
    const camera = cameraRef.current;
    if (!camera) {
      return;
    }
    const now = performance.now();
    const at: OrbitStage = { view, size, insets: frame.insets, limits };
    const before = stage.current;
    stage.current = at;
    const moved = !before || !samePlace(before, at);
    // A imagem mudou de lugar: o ponto do zoom sob o cursor tem de ser achado de novo.
    if (moved) epoch.current += 1;
    let target: CameraPose;
    let pose: CameraPose;
    const orbit = memory.orbit();
    if (orbit) {
      // A janela, a interface por cima ou a vista mudou: a órbita ainda tem de caber.
      let goal = orbit;
      if (moved) {
        goal = settleOrbit(orbit, at);
        if (goal !== orbit) memory.keep(goal);
      }
      const step = prefersReducedMotion() ? 1 : 1 - Math.exp(-(now - lastTick.current) / DAMPING_MS);
      lastTick.current = now;
      const following = shown.current ? lerpOrbit(shown.current, goal, step) : goal;
      shown.current = sameOrbit(following, goal) ? goal : following;
      target = orbitPose(goal, at);
      pose = shown.current === goal ? target : orbitPose(shown.current, at);
      if (shown.current !== goal) invalidate();
    } else {
      shown.current = null;
      target = startPose(at);
      pose = target;
    }
    const running = transition.current;
    if (running) {
      running.startedAt ??= now;
      const progress = timedProgress(running.timing, now - running.startedAt);
      pose = interpolatePose(running.from, pose, progress);
      if (progress < 1) {
        invalidate();
      } else {
        transition.current = null;
      }
    }
    // Uma pose no meio do caminho (troca de vista, amortecimento): o plano de corte não passa da
    // parede; se mesmo assim ela mostraria o lado de fora, a câmera vai direto ao fim.
    if (pose !== target) {
      const inRoom = poseInRoom(pose, size);
      if (inRoom) {
        pose = inRoom;
      } else {
        pose = target;
        transition.current = null;
        shown.current = memory.orbit();
      }
    }
    applyPose(camera, pose);
    lastPose.current = pose;
    publishPose(get().gl.domElement, pose);
  }

  useFrame(({ size }) => showPose(size), CAMERA_FRAME_PRIORITY);

  // Sem troca animada, a pose nova já vale quando a interface muda, antes do próximo quadro:
  // um clique logo depois (o cartão acabou de fechar) escolhe a peça pela câmera da tela.
  const showNow = useEffectEvent(() => {
    if (!transition.current) showPose(get().size);
  });
  useLayoutEffect(() => {
    showNow();
    invalidate();
  }, [view, viewKey, interior, frame.insets, limits, invalidate]);

  return <PerspectiveCamera ref={cameraRef} makeDefault near={CAMERA_NEAR} far={CAMERA_FAR} />;
}

interface CanvasSize {
  width: number;
  height: number;
}

const IDLE_HANDLERS: CameraInputHandlers = { turn: () => {}, zoom: () => {} };

/** Transição a partir da pose do último quadro; nenhuma antes do primeiro ou com menos movimento. */
function transitionFrom(from: CameraPose | null, timing: MotionTiming): Transition | null {
  return from && !prefersReducedMotion() ? { from, timing, startedAt: null } : null;
}

/** O mesmo palco: o mesmo canvas, as mesmas faixas por cima, a mesma vista e os mesmos limites. */
function samePlace(a: OrbitStage, b: OrbitStage): boolean {
  return (
    a.view === b.view &&
    a.limits === b.limits &&
    a.size.width === b.size.width &&
    a.size.height === b.size.height &&
    a.insets === b.insets
  );
}

/** O cursor quase no mesmo lugar (ou os dois no centro da imagem). */
function sameSpot(a: ClientPoint | null, b: ClientPoint | null): boolean {
  if (a === null || b === null) return a === b;
  return Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2;
}

const raycaster = new Raycaster();
const pointer = new Vector2();
const pivotOnScreen = new Vector3();

/**
 * O ponto da primeira peça, parede ou chão visível sob `at` (px da janela)
 * ou, sem ele, sob o pivô (o centro da imagem); `null` se não há cena ali.
 */
function pickScenePoint(
  { gl, scene, camera }: { gl: { domElement: HTMLCanvasElement }; scene: Object3D; camera: Object3D },
  at: ClientPoint | null,
  pivot: Vec3,
): Vec3 | null {
  if (!(camera as PerspectiveCameraImpl).isPerspectiveCamera) return null;
  if (at) {
    const rect = gl.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    pointer.set(((at.x - rect.left) / rect.width) * 2 - 1, -((at.y - rect.top) / rect.height) * 2 + 1);
  } else {
    pivotOnScreen.set(...pivot).project(camera as PerspectiveCameraImpl);
    pointer.set(pivotOnScreen.x, pivotOnScreen.y);
  }
  raycaster.setFromCamera(pointer, camera as PerspectiveCameraImpl);
  raycaster.near = (camera as PerspectiveCameraImpl).near;
  raycaster.far = CAMERA_FAR;
  const meshes: Object3D[] = [];
  scene.traverseVisible((object) => {
    if ((object as Mesh).isMesh) meshes.push(object);
  });
  const [hit] = raycaster.intersectObjects(meshes, false);
  return hit ? [hit.point.x, hit.point.y, hit.point.z] : null;
}

const POSE_DECIMALS = 3;

/** A pose no `data-camera` do canvas (posição e alvo, em metros), para os testes de ponta a ponta. */
function publishPose(canvas: HTMLCanvasElement, { position, target }: CameraPose): void {
  const round = (values: Vec3) => values.map((value) => Number(value.toFixed(POSE_DECIMALS)));
  const text = JSON.stringify({ position: round(position), target: round(target) });
  if (canvas.dataset.camera !== text) canvas.dataset.camera = text;
}
