"use client";

import { createContext, Suspense, useEffect, useLayoutEffect, useMemo } from "react";
import { CatmullRomCurve3, MeshStandardMaterial, TubeGeometry, Vector3 } from "three";
import { HOSE } from "@/lib/models/interior-models";
import type { ModelEntry } from "@/lib/models/manifest";
import { modelUrl } from "@/lib/models/params";
import type { Vec3 } from "@/lib/scene/anchors";
import type { InteriorBody } from "@/lib/scene/assembly-body";
import type { InteriorPart } from "@/lib/scene/interior-layout";
import { useModelGltf } from "../models/gltf";
import { ModelErrorBoundary } from "../models/ModelErrorBoundary";
import { ModelInstance } from "../models/ModelInstance";

/** Como a cena mostra o interior do PC agora. */
export interface InteriorDisplay {
  /** De longe, as peças de verdade pelo vidro (o nível de qualidade tem `interiorDetail`). */
  detail: boolean;
  /** O modo "Ver por dentro": as peças em qualquer nível e o gabinete sem a lateral. */
  open: boolean;
}

export const InteriorDisplayContext = createContext<InteriorDisplay>({ detail: false, open: false });

/** As mangueiras do water cooler: escuras e foscas (`body_dark`, docs/MODELOS_3D.md). */
const HOSE_MATERIAL = new MeshStandardMaterial({ name: "hose", color: 0x1e1f24, roughness: 0.7 });

interface InteriorViewProps {
  interior: InteriorBody;
  /** As peças já baixaram uma vez: o gabinete esconde o interior simplificado. */
  ready: boolean;
  /** Avisa quando todos os GLBs do interior chegaram. */
  onReady: () => void;
}

/**
 * As peças do interior no sistema do gabinete (filho do `ModelInstance`
 * dele). Baixa os GLBs sob demanda e só mostra as peças quando todos
 * chegaram (`ready`); daí em diante, a peça trocada aparece quando o GLB
 * novo chega, sem o interior simplificado voltar.
 */
export function InteriorView({ interior, ready, onReady }: InteriorViewProps) {
  return (
    <>
      <Suspense fallback={null}>
        {Object.values(interior.models).map((model) => (
          <ModelErrorBoundary key={model.id} modelId={model.id} url={modelUrl(model)} fallback={null}>
            <GltfProbe url={modelUrl(model)} />
          </ModelErrorBoundary>
        ))}
        <ReadyLatch onReady={onReady} />
      </Suspense>
      {ready && (
        <>
          {interior.layout.parts.map((part) => (
            <InteriorPartView key={part.key} part={part} model={interior.models[part.modelId]} />
          ))}
          <InteriorHoses hoses={interior.layout.hoses} />
        </>
      )}
    </>
  );
}

/** Suspende até o GLB chegar (no mesmo cache do `ModelInstance`). */
function GltfProbe({ url }: { url: string }) {
  useModelGltf(url);
  return null;
}

/** Monta junto com os GLBs do mesmo `Suspense`: todos chegaram. */
function ReadyLatch({ onReady }: { onReady: () => void }) {
  useLayoutEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

function InteriorPartView({ part, model }: { part: InteriorPart; model: ModelEntry | undefined }) {
  const [x, y, z, order] = part.rotation;
  if (!model) {
    return null;
  }
  return (
    <group position={part.position} rotation={[x, y, z, order]}>
      <ModelInstance
        model={model}
        color={part.color}
        parts={part.parts}
        rgbOff={part.rgbOff}
        nodes={part.nodes}
        castShadow={false}
        fallback={null}
      />
    </group>
  );
}

/** As mangueiras do water cooler: um tubo por curva (`hoseControlPoints`). */
function InteriorHoses({ hoses }: { hoses: readonly (readonly Vec3[])[] }) {
  const key = JSON.stringify(hoses);
  const geometries = useMemo(
    () =>
      (JSON.parse(key) as Vec3[][]).map(
        (points) =>
          new TubeGeometry(
            new CatmullRomCurve3(
              points.map((point) => new Vector3(...point)),
              false,
              "centripetal",
            ),
            HOSE.tubularSegments,
            HOSE.radius,
            HOSE.radialSegments,
            false,
          ),
      ),
    [key],
  );
  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);
  return geometries.map((geometry, index) => (
    <mesh key={index} geometry={geometry} material={HOSE_MATERIAL} receiveShadow />
  ));
}
