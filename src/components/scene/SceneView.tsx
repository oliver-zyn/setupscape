"use client";

import dynamic from "next/dynamic";

/**
 * As cenas 3D só existem no navegador: o three.js fica fora do HTML do
 * servidor. Enquanto o código chega, nada: quem mostra o carregamento é o
 * `SceneReveal` em volta, até o primeiro quadro completo. No App Router o
 * `loading` nunca recebe `error`: se o chunk não carregar, o React.lazy
 * lança o erro para o `SceneErrorBoundary` em volta, que troca o
 * carregamento pelo aviso de falha.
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
