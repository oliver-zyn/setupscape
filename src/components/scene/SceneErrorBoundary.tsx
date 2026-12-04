"use client";

import { Component, type ReactNode } from "react";
import { SceneMessage } from "./SceneMessage";

interface SceneErrorBoundaryProps {
  children: ReactNode;
  /** Avisa quem depende da cena (como os botões do card de imagem) que ela não abriu. */
  onError?: () => void;
}

interface SceneErrorBoundaryState {
  failed: boolean;
}

/**
 * Segura falhas da cena 3D (sem WebGL, chunk do three.js que não carregou,
 * modelo com erro) e mostra um aviso no lugar dela, para o painel e o
 * rodapé continuarem funcionando.
 */
export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.failed) {
      return (
        <SceneMessage role="alert">
          Não foi possível abrir a cena 3D. Recarregue a página para tentar de
          novo.
        </SceneMessage>
      );
    }
    return this.props.children;
  }
}
