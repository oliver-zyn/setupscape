"use client";

import { useThree } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from "react";
import {
  applyJointPoses,
  applyNodeAdjusts,
  applyPaintColor,
  applyPanelPose,
  applyPartVisibility,
  applyRgbOff,
  applySnapshotVisibility,
  createModelInstance,
  disposeModelInstance,
  FIXED_LUMINANCE_FLOOR,
  type JointPose,
  type NodeAdjust,
} from "@/lib/models/instance";
import type { ModelEntry } from "@/lib/models/manifest";
import { acceptsColor, modelUrl } from "@/lib/models/params";
import type { Vec3 } from "@/lib/scene/anchors";
import type { DeskmatSurface, ScreenWallpaper } from "@/lib/scene/assembly-body";
import { useModelGltf } from "./gltf";
import { ModelErrorBoundary } from "./ModelErrorBoundary";
import { useDeskmatPattern } from "./useDeskmatPattern";
import { useScreenWallpaper } from "./useScreenWallpaper";

export interface ModelInstanceProps {
  /** Entrada do manifesto (`findModel`); `null` mostra o substituto. */
  model: ModelEntry | null;
  /** Cor do `paint_main`; sem ela, a do GLB. Ignorada se o modelo não aceita cor. */
  color?: string;
  /** Escala por eixo já resolvida (`resolveScale`). */
  scale?: Vec3;
  /** Visibilidade das partes `part_*` já resolvida (`resolvePartVisibility`). */
  parts?: Readonly<Record<string, boolean>>;
  /** Monitor em retrato: o painel fica de pé sobre o mesmo pé (`applyPanelPose`). */
  portrait?: boolean;
  /** Pose das juntas pelos nomes dos nós (o braço do monitor, `applyJointPoses`). */
  joints?: readonly JointPose[];
  /** Papel de parede na tela do monitor (`useScreenWallpaper`); sem ele, a tela padrão. */
  wallpaper?: ScreenWallpaper;
  /** Desenho na face de cima do tapete (`useDeskmatPattern`); sem ele, liso. */
  deskmatPattern?: DeskmatSurface;
  /** RGB apagado: o `emissive_rgb` vira plástico escuro (`applyRgbOff`). */
  rgbOff?: boolean;
  /** Altura e estiramento de nós pelo nome (a descida dos cabos PCIe, `applyNodeAdjusts`). */
  nodes?: readonly NodeAdjust[];
  /** Partes que a captura da cena mostra ou esconde diferente da tela (`applySnapshotVisibility`). */
  snapshotParts?: Readonly<Record<string, boolean>>;
  /** Aparece sem modelo, enquanto o GLB carrega e se ele falhar. */
  fallback: ReactNode;
  /** Falso para peças que só recebem sombra, como o quarto. */
  castShadow?: boolean;
  /**
   * Peças presas a encaixes do modelo (`SocketMount`): aparecem só com o GLB
   * carregado, fora da escala dele, e a falha do GLB fica com este boundary.
   */
  children?: ReactNode;
}

/**
 * Um modelo do manifesto na origem do grupo pai: a origem do GLB (ponto de
 * apoio) fica em (0, 0, 0), sem recentralizar pela caixa. Quem posiciona,
 * gira ou espelha é o grupo em volta. Cada instância tem Suspense e error
 * boundary próprios, para um GLB lento ou quebrado não derrubar a cena.
 */
export function ModelInstance({
  model,
  color,
  scale = UNIT_SCALE,
  parts = NO_PARTS,
  portrait = false,
  joints = NO_JOINTS,
  wallpaper,
  deskmatPattern,
  rgbOff = false,
  nodes = NO_NODES,
  snapshotParts = NO_PARTS,
  fallback,
  castShadow = true,
  children,
}: ModelInstanceProps) {
  if (!model) {
    return fallback;
  }
  return (
    <ModelErrorBoundary
      key={model.id}
      modelId={model.id}
      url={modelUrl(model)}
      fallback={fallback}
    >
      <Suspense fallback={fallback}>
        <LoadedModel
          model={model}
          color={color}
          scale={scale}
          parts={parts}
          portrait={portrait}
          joints={joints}
          wallpaper={wallpaper}
          deskmatPattern={deskmatPattern}
          rgbOff={rgbOff}
          nodes={nodes}
          snapshotParts={snapshotParts}
          castShadow={castShadow}
        >
          {children}
        </LoadedModel>
      </Suspense>
    </ModelErrorBoundary>
  );
}

const UNIT_SCALE: Vec3 = [1, 1, 1];
const NO_PAINT = "#808080";

/** A cor original do `paint_main` do GLB, em `#rrggbb` (a base do desenho do tapete sem cor na cena). */
function originalPaintHex(instance: ReturnType<typeof createModelInstance>): string {
  const original = instance.paints[0]?.original;
  return original ? `#${original.getHexString()}` : NO_PAINT;
}
const NO_PARTS: Readonly<Record<string, boolean>> = {};
const NO_JOINTS: readonly JointPose[] = [];
const NO_NODES: readonly NodeAdjust[] = [];

interface LoadedModelProps {
  model: ModelEntry;
  color: string | undefined;
  scale: Vec3;
  parts: Readonly<Record<string, boolean>>;
  portrait: boolean;
  joints: readonly JointPose[];
  wallpaper: ScreenWallpaper | undefined;
  deskmatPattern: DeskmatSurface | undefined;
  rgbOff: boolean;
  nodes: readonly NodeAdjust[];
  snapshotParts: Readonly<Record<string, boolean>>;
  castShadow: boolean;
  children: ReactNode;
}

function LoadedModel({
  model,
  color,
  scale,
  parts,
  portrait,
  joints,
  wallpaper,
  deskmatPattern,
  rgbOff,
  nodes,
  snapshotParts,
  castShadow,
  children,
}: LoadedModelProps) {
  const { scene } = useModelGltf(modelUrl(model));
  const invalidate = useThree((state) => state.invalidate);
  const fixedLuminanceFloor = FIXED_LUMINANCE_FLOOR[model.category];
  const instance = useMemo(
    () => createModelInstance(scene, { castShadow, fixedLuminanceFloor }),
    [scene, castShadow, fixedLuminanceFloor],
  );
  const paint = acceptsColor(model) ? color : undefined;

  useEffect(() => () => disposeModelInstance(instance), [instance]);

  useLayoutEffect(() => {
    applyPaintColor(instance, paint);
    applyPartVisibility(instance.root, parts);
    applySnapshotVisibility(instance.root, snapshotParts);
    invalidate();
  }, [instance, paint, parts, snapshotParts, invalidate]);

  const [scaleX, scaleY] = scale;
  useLayoutEffect(() => {
    applyPanelPose(instance.root, model.id, portrait, scaleX, scaleY);
    invalidate();
  }, [instance, model.id, portrait, scaleX, scaleY, invalidate]);

  useLayoutEffect(() => {
    applyJointPoses(instance.root, joints);
    invalidate();
  }, [instance, joints, invalidate]);

  useLayoutEffect(() => {
    applyRgbOff(instance.root, rgbOff);
    applyNodeAdjusts(instance.root, nodes);
    invalidate();
  }, [instance, rgbOff, nodes, invalidate]);

  useScreenWallpaper(instance.root, wallpaper, portrait, invalidate);
  useDeskmatPattern(instance.root, deskmatPattern, deskmatPattern ? originalPaintHex(instance) : NO_PAINT, invalidate);

  return (
    <>
      <primitive object={instance.root} scale={scale} />
      {children}
    </>
  );
}
