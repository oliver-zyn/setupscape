"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useRef, type Ref } from "react";
import type { Group } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import type { AssembledItem } from "@/lib/scene/assembly";
import { ItemBodyView } from "./ItemBodyView";
import {
  advance,
  GLIDE_MS,
  poseTween,
  REST_POSE,
  sampleGlide,
  samplePose,
  startRunning,
  type ItemEntry,
  type ItemMotionKind,
  type ItemPose,
  type PoseTween,
  type Running,
} from "./item-motion";
import { clickEndsGesture } from "../camera-input";

const MIRROR_X: Vec3 = [-1, 1, 1];
const UNIT_SCALE: Vec3 = [1, 1, 1];
const NO_OFFSET: Vec3 = [0, 0, 0];
/** Escala zero deixaria a matriz sem inversa (normais); a peça some antes. */
const MIN_SCALE = 1e-3;
/**
 * Depois da câmera (-1) e antes das sombras de contato (-0,5), que já veem a
 * peça na pose deste quadro. Negativa: prioridade positiva tomaria o desenho
 * do R3F.
 */
const ITEM_MOTION_PRIORITY = -0.75;

/** O que a peça faz com o ponteiro, no editor. */
export interface ItemPointer {
  onSelect: (item: AssembledItem) => void;
  /** O ponteiro entrou ou saiu da peça (pela chave da montagem). */
  onHoverChange: (key: string, hovered: boolean) => void;
}

interface ItemMotionProps {
  entry: ItemEntry;
  /** A última montagem veio de quem edita: peça que muda de lugar desliza. */
  animateMoves: boolean;
  /** A peça terminou de sair e pode deixar a cena. */
  onExited: (id: string) => void;
  /** Editor: a peça é clicável. Sem ele, não reage ao ponteiro. */
  pointer?: ItemPointer;
}

/**
 * Uma peça e a animação dela: a entrada, a troca ou a saída (`entry.motion`)
 * e o deslize quando muda de lugar. Com `frameloop="demand"`, pede um quadro
 * por vez só enquanto algo anda e para no fim.
 */
export function ItemMotion({ entry, animateMoves, onExited, pointer }: ItemMotionProps) {
  const { id, item, motion } = entry;
  const { slot } = item;
  const [x, y, z] = item.position;
  const motionRef = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const pose = useRef<ItemPose>(REST_POSE);
  const offset = useRef<Vec3>(NO_OFFSET);
  const tween = useRef<Running<PoseTween> | null>(null);
  const glide = useRef<Running<Vec3> | null>(null);
  const placedAt = useRef<Vec3>([x, y, z]);
  /**
   * A última animação já tocada. A entrada fica no `entry` depois de tocar; se
   * os efeitos rodarem de novo (algo acima suspendeu e voltou, StrictMode), a
   * peça não repete a entrada.
   */
  const played = useRef<ItemMotionKind | null>(null);

  // Antes do primeiro quadro: a peça já aparece na pose de partida.
  useLayoutEffect(() => {
    if (!motion || played.current === motion) return;
    played.current = motion;
    const next = poseTween(motion, slot, pose.current);
    tween.current = startRunning(next, next.durationMs);
    pose.current = next.from;
    applyMotion(motionRef.current, pose.current, offset.current);
    invalidate();
  }, [motion, slot, invalidate]);

  // O grupo de fora já está no lugar novo: o deslize parte de onde a peça estava.
  useLayoutEffect(() => {
    const [px, py, pz] = placedAt.current;
    placedAt.current = [x, y, z];
    if (px === x && py === y && pz === z) return;
    if (animateMoves) {
      const [ox, oy, oz] = offset.current;
      offset.current = [ox + px - x, oy + py - y, oz + pz - z];
      glide.current = startRunning(offset.current, GLIDE_MS);
    } else {
      offset.current = NO_OFFSET;
      glide.current = null;
    }
    applyMotion(motionRef.current, pose.current, offset.current);
    invalidate();
  }, [x, y, z, animateMoves, invalidate]);

  useFrame(() => {
    const running = tween.current;
    const sliding = glide.current;
    if (!running && !sliding) return;
    const now = performance.now();
    let moving = false;
    if (running) {
      const { elapsedMs, done } = advance(running, now);
      pose.current = samplePose(running.value, elapsedMs);
      moving ||= !done;
      if (done) {
        tween.current = null;
        if (running.value.kind === "exit") onExited(id);
      }
    }
    if (sliding) {
      const { elapsedMs, done } = advance(sliding, now);
      offset.current = sampleGlide(sliding.value, elapsedMs);
      moving ||= !done;
      if (done) glide.current = null;
    }
    applyMotion(motionRef.current, pose.current, offset.current);
    if (moving) invalidate();
  }, ITEM_MOTION_PRIORITY);

  return <PlacedItem item={item} motionRef={motionRef} pointer={pointer} />;
}

function applyMotion(group: Group | null, pose: ItemPose, offset: Vec3): void {
  if (!group) return;
  group.position.set(offset[0], offset[1] + pose.lift, offset[2]);
  group.scale.setScalar(Math.max(pose.scale, MIN_SCALE));
  group.visible = pose.scale > 0;
}

interface PlacedItemProps {
  item: AssembledItem;
  /** Grupo entre o lugar e o giro, que a animação move e escala. */
  motionRef?: Ref<Group>;
  pointer?: ItemPointer;
}

/**
 * A peça no lugar e no giro da montagem; o gabinete com a GPU vem espelhado
 * em X. Clicável, o clique e o ponteiro param nela: a parede e o que está
 * atrás não recebem. O arrasto que começa nela gira a câmera e não a escolhe.
 */
export function PlacedItem({ item, motionRef, pointer }: PlacedItemProps) {
  const get = useThree((state) => state.get);
  const handlers = pointer && {
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      // Um arrasto girou a câmera: não é clique na peça.
      if (clickEndsGesture(get().gl.domElement, event.delta)) return;
      pointer.onSelect(item);
    },
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      pointer.onHoverChange(item.key, true);
    },
    onPointerOut: () => pointer.onHoverChange(item.key, false),
  };
  return (
    <group position={item.position} {...handlers}>
      <group ref={motionRef}>
        <group rotation-y={item.rotationY} scale={item.mirrorX ? MIRROR_X : UNIT_SCALE}>
          <ItemBodyView body={item.body} />
        </group>
      </group>
    </group>
  );
}
