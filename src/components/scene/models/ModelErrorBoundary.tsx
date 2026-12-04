"use client";

import { Component, type ReactNode } from "react";
import { clearModelGltf } from "./gltf";

/** Novas tentativas depois da primeira falha, com espera crescente. */
export const MODEL_RETRY_LIMIT = 2;
export const MODEL_RETRY_DELAY_MS = 3000;

interface ModelErrorBoundaryProps {
  modelId: string;
  /** Endereço do GLB, para tirar a falha do cache antes de tentar de novo. */
  url: string;
  /** O que aparece no lugar do modelo que falhou. */
  fallback: ReactNode;
  children: ReactNode;
}

interface ModelErrorBoundaryState {
  failed: boolean;
  retries: number;
}

/**
 * Segura a falha de um modelo só (GLB ausente, corrompido ou sem Draco) e
 * mostra o substituto no lugar dele: o resto da cena continua. Tira a falha
 * do cache e tenta de novo até `MODEL_RETRY_LIMIT` vezes, para uma queda de
 * rede passageira não deixar a caixa no lugar do modelo para sempre.
 */
export class ModelErrorBoundary extends Component<
  ModelErrorBoundaryProps,
  ModelErrorBoundaryState
> {
  state: ModelErrorBoundaryState = { failed: false, retries: 0 };
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(): Pick<ModelErrorBoundaryState, "failed"> {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    clearModelGltf(this.props.url);
    console.warn(
      `[modelos] não foi possível carregar "${this.props.modelId}"; usando o substituto`,
      error,
    );
    const { retries } = this.state;
    if (retries < MODEL_RETRY_LIMIT) {
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(
        () => this.setState({ failed: false, retries: retries + 1 }),
        MODEL_RETRY_DELAY_MS * (retries + 1),
      );
    }
  }

  componentWillUnmount() {
    clearTimeout(this.retryTimer);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
