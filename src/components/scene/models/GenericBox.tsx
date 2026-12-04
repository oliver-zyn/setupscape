"use client";

import type { Vec3 } from "@/lib/scene/anchors";

interface GenericBoxProps {
  /** Largura (X), altura (Y) e profundidade (Z), em metros. */
  size: Vec3;
  color: string;
}

/**
 * Caixa no lugar de uma peça sem modelo: base apoiada em y = 0, centrada em
 * X e Z na origem, como a origem dos GLBs.
 */
export function GenericBox({ size, color }: GenericBoxProps) {
  const [width, height, depth] = size;
  return (
    <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
}
