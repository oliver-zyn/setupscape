"use client";

import { Component, type ReactNode } from "react";

interface ModelErrorBoundaryProps {
  modelId: string;
  /** O que aparece no lugar do modelo que falhou. */
  fallback: ReactNode;
  children: ReactNode;
}

interface ModelErrorBoundaryState {
  failed: boolean;
}

/**
 * Segura a falha de um modelo só (GLB ausente, corrompido ou sem Draco) e
 * mostra o substituto no lugar dele: o resto da cena continua.
 */
export class ModelErrorBoundary extends Component<
  ModelErrorBoundaryProps,
  ModelErrorBoundaryState
> {
  state: ModelErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn(
      `[modelos] não foi possível carregar "${this.props.modelId}"; usando o substituto`,
      error,
    );
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
