"use client";

import type { Vec3 } from "@/lib/scene/anchors";

interface GenericBoxProps {
  /** Largura (X), altura (Y) e profundidade (Z), em metros. */
  size: Vec3;
  /** Centro da caixa em relação à origem da peça (o ponto de apoio). */
  center: Vec3;
  color: string;
}

/** Caixa no lugar de uma peça sem modelo, ou enquanto o GLB dela carrega. */
export function GenericBox({ size, center, color }: GenericBoxProps) {
  const [width, height, depth] = size;
  return (
    <mesh position={center} castShadow receiveShadow>
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
}
