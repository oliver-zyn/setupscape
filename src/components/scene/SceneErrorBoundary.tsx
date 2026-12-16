"use client";

import { Component, Fragment, type ReactNode } from "react";
import { fallBackToLowQuality } from "./scene-quality";
import { SceneMessage } from "./SceneMessage";

interface SceneErrorBoundaryProps {
  children: ReactNode;
  /** Avisa quem depende da cena (como os botões do card de imagem) que ela não abriu. */
  onError?: () => void;
  /**
   * Depois de uma falha, tenta cair para uma qualidade sem efeitos; diz se
   * caiu (vale tentar de novo). Por padrão, o nível baixo da cena.
   */
  onFallback?: () => boolean;
}

interface SceneErrorBoundaryState {
  failed: boolean;
  /** Muda a cada nova tentativa, para a cena montar do zero. */
  attempt: number;
}

/**
 * Segura falhas da cena 3D ao montar (sem WebGL, compositor que lançou ao
 * ser criado, chunk do three.js que não carregou, modelo com erro). Na
 * primeira falha com efeitos ligados, cai para o nível baixo (sem compositor
 * nem sombras) e monta a cena de novo; se falhar também assim, mostra um
 * aviso no lugar dela, para o painel e o cabeçalho continuarem funcionando. Um
 * erro dentro do laço de desenho (`useFrame`, `composer.render`) não chega
 * aqui: o R3F roda o laço fora do React.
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
