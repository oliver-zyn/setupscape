"use client";

import { Component, Fragment, type ReactNode } from "react";
import { fallBackToLowQuality } from "./scene-quality";
import { SceneMessage } from "./SceneMessage";

interface SceneErrorBoundaryProps {
  children: ReactNode;
  /** Avisa quem depende da cena (como os botões do card de imagem) que ela não abriu. */
  onError?: () => void;
  /** Depois de uma falha, tenta cair para uma qualidade sem efeitos e diz se caiu; por padrão, o nível baixo. */
  onFallback?: () => boolean;
}

interface SceneErrorBoundaryState {
  failed: boolean;
  /** Muda a cada nova tentativa, para a cena montar do zero. */
  attempt: number;
}

/**
 * Segura falhas da cena 3D ao montar (sem WebGL, compositor, chunk do three.js, modelo). Na primeira falha com
 * efeitos, cai para o nível baixo e monta de novo; se falhar assim também, mostra um aviso no lugar. Erros no laço
 * de desenho não chegam aqui: o R3F roda o laço fora do React.
 */
export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<SceneErrorBoundaryState> {
    return { failed: true };
  }

  componentDidCatch() {
    const fallBack = this.props.onFallback ?? fallBackToLowQuality;
    if (fallBack()) {
      this.setState((state) => ({ failed: false, attempt: state.attempt + 1 }));
      return;
    }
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
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
  }
}
