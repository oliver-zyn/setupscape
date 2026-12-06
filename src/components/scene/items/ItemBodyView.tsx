"use client";

import type { ItemBody } from "@/lib/scene/assembly";
import { GenericBox } from "../models/GenericBox";
import { ModelInstance } from "../models/ModelInstance";
import { SocketMount } from "./SocketMount";

interface ItemBodyViewProps {
  body: ItemBody;
}

/** O modelo com cor, escala e partes, ou a caixa genérica da categoria. */
export function ItemBodyView({ body }: ItemBodyViewProps) {
  if (body.kind === "box") {
    return <GenericBox size={body.size} center={body.center} color={body.color} />;
  }
  const { fallback } = body;
  return (
    <ModelInstance
      model={body.model}
      color={body.color}
      scale={body.scale}
      parts={body.parts}
      portrait={body.portrait}
      joints={body.pose?.joints}
      wallpaper={body.wallpaper}
      deskmatPattern={body.deskmatPattern}
      fallback={
        <GenericBox size={fallback.size} center={fallback.center} color={fallback.color} />
      }
    >
      {body.attachments.map((attachment) => (
        <SocketMount
          key={attachment.key}
          host={body}
          socket={attachment.socket}
          rotationY={attachment.rotationY}
        >
          <ItemBodyView body={attachment.body} />
        </SocketMount>
      ))}
    </ModelInstance>
  );
}
