"use client";

import { useCallback, useState } from "react";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "@/components/scene/camera-views";

interface CameraChoiceState {
  view: CameraViewId;
  request: number;
  moved: boolean;
}

export interface CameraChoice {
  /** A vista de partida: a última pedida (a página abre na 3/4). */
  view: CameraViewId;
  /** Conta os pedidos de vista: muda a cada um, mesmo da vista de agora (a câmera volta para ela). */
  request: number;
  /** A vista marcada nos botões; `null` depois que a pessoa gira ou aproxima a câmera. */
  selected: CameraViewId | null;
  /** Pede a vista: a câmera desliza de volta para ela e o botão dela fica marcado. */
  choose: (view: CameraViewId) => void;
  /** A pessoa mexeu na câmera: nenhum botão de vista fica marcado. */
  markMoved: () => void;
}

/**
 * A vista da câmera na casca (editor e página do setup), fora da cena e sem
 * o three: Frente e 3/4 são pontos de partida da câmera livre. Nada é
 * guardado: a página sempre abre na 3/4.
 */
export function useCameraChoice(): CameraChoice {
  const [state, setState] = useState<CameraChoiceState>({ view: DEFAULT_CAMERA_VIEW, request: 0, moved: false });
  const choose = useCallback(
    (view: CameraViewId) => setState((current) => ({ view, request: current.request + 1, moved: false })),
    [],
  );
  const markMoved = useCallback(
    () => setState((current) => (current.moved ? current : { ...current, moved: true })),
    [],
  );
  return {
    view: state.view,
    request: state.request,
    selected: state.moved ? null : state.view,
    choose,
    markMoved,
  };
}
