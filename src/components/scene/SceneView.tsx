"use client";

import dynamic from "next/dynamic";

/**
 * As cenas 3D só existem no navegador: o three.js fica fora do HTML do servidor. Enquanto o código chega, o
 * `SceneReveal` mostra o carregamento; se o chunk falhar, o React.lazy lança para o `SceneErrorBoundary` (no App
 * Router, o `loading` nunca recebe `error`).
 */
export const EditableSceneView = dynamic(
  () => import("./EditableScene").then((mod) => mod.EditableScene),
  { ssr: false },
);

/** A cena sem edição, para o link público. */
export const ReadOnlySceneView = dynamic(
  () => import("./ReadOnlyScene").then((mod) => mod.ReadOnlyScene),
  { ssr: false },
);
