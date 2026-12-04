"use client";

import dynamic from "next/dynamic";
import { SceneMessage } from "./SceneMessage";

/**
 * A cena editável só existe no navegador: o three.js fica fora do HTML do
 * servidor. No App Router o `loading` nunca recebe `error`: se o chunk não
 * carregar, o React.lazy lança o erro para o `SceneErrorBoundary` em volta,
 * que troca este aviso pelo de falha.
 */
export const EditableSceneView = dynamic(
  () => import("./EditableScene").then((mod) => mod.EditableScene),
  { ssr: false, loading: SceneLoading },
);

function SceneLoading() {
  return <SceneMessage role="status">Carregando a cena 3D…</SceneMessage>;
}
