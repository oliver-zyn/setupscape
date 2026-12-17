"use client";

import { use, useCallback, useMemo, useState } from "react";
import type { InteriorBody, ModelBody } from "@/lib/scene/assembly-body";
import { GenericBox } from "../models/GenericBox";
import { ModelInstance } from "../models/ModelInstance";
import { caseParts, showsInterior, snapshotSideParts } from "./case-interior";
import { InteriorDisplayContext, InteriorView } from "./InteriorView";
import { ItemBodyView } from "./ItemBodyView";
import { SocketMount } from "./SocketMount";

interface CaseBodyViewProps {
  body: ModelBody;
  interior: InteriorBody;
}

/**
 * O gabinete com o interior. De longe, na qualidade com `interiorDetail` e
 * com a lateral de vidro, as peças de verdade aparecem pelo vidro; no modo
 * "Ver por dentro", em qualquer qualidade, e a lateral sai. Enquanto os GLBs
 * do interior baixam, fica o interior simplificado do gabinete e a placa de
 * vídeo de longe; quando chegam, os dois saem e as peças entram.
 */
export function CaseBodyView({ body, interior }: CaseBodyViewProps) {
  const display = use(InteriorDisplayContext);
  const shown = showsInterior(display, interior);
  const [ready, setReady] = useState(false);
  if (!shown && ready) {
    setReady(false);
  }
  const detailed = shown && ready;
  const markReady = useCallback(() => setReady(true), []);
  const parts = useMemo(
    () => caseParts(body.parts, interior.layout.hiddenNodes, { detailed, open: display.open }),
    [body.parts, interior.layout.hiddenNodes, detailed, display.open],
  );
  const snapshotParts = useMemo(() => snapshotSideParts(body.parts, display.open), [body.parts, display.open]);
  const { fallback } = body;
  return (
    <ModelInstance
      model={body.model}
      color={body.color}
      scale={body.scale}
      parts={parts}
      snapshotParts={snapshotParts}
      fallback={<GenericBox size={fallback.size} center={fallback.center} color={fallback.color} />}
    >
      {!detailed &&
        body.attachments.map((attachment) => (
          <SocketMount key={attachment.key} host={body} socket={attachment.socket} rotationY={attachment.rotationY}>
            <ItemBodyView body={attachment.body} />
          </SocketMount>
        ))}
      {shown && <InteriorView interior={interior} ready={detailed} onReady={markReady} />}
    </ModelInstance>
  );
}
