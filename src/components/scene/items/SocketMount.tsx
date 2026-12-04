"use client";

import { useMemo, type ReactNode } from "react";
import { modelUrl } from "@/lib/models/params";
import type { ModelBody } from "@/lib/scene/assembly";
import { useModelGltf } from "../models/gltf";
import { findSocketPosition } from "./sockets";

interface SocketMountProps {
  /** Modelo que tem o empty `socket`; a peça fica ao lado dele, não dentro. */
  host: ModelBody;
  socket: string;
  rotationY: number;
  children: ReactNode;
}

/**
 * Põe `children` no encaixe do modelo `host`, sem herdar a escala dele. Vai
 * como filho do `ModelInstance` do host: só monta com o GLB já carregado (o
 * mesmo do cache) e, se ele falhar, o boundary do host avisa e tenta de novo,
 * uma vez por URL; a peça presa volta junto com o modelo. Sem o encaixe no
 * GLB, não mostra nada.
 */
export function SocketMount({ host, socket, rotationY, children }: SocketMountProps) {
  const { scene } = useModelGltf(modelUrl(host.model));
  const position = useMemo(
    () => findSocketPosition(scene, socket, host.scale),
    [scene, socket, host.scale],
  );
  if (!position) {
    return null;
  }
  return (
    <group position={position} rotation-y={rotationY}>
      {children}
    </group>
  );
}
