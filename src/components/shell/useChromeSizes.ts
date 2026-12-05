"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import { MEDIA } from "@/lib/ui/breakpoints";
import {
  chromeFramed,
  NO_CHROME,
  type ChromeMeasure,
  type ChromeSizes,
} from "@/lib/ui/stage-insets";

/** Os elementos da interface por cima do palco, medidos para a câmera. */
export interface ChromeElements {
  header: RefObject<HTMLElement | null>;
  notice: RefObject<HTMLElement | null>;
  footer: RefObject<HTMLElement | null>;
  leftPanel: RefObject<HTMLElement | null>;
  rightPanel: RefObject<HTMLElement | null>;
  /** Coluna do seletor de peça (só no editor). */
  picker?: RefObject<HTMLElement | null>;
  /** Alça e abas da gaveta: a altura dela recolhida. */
  drawerBar: RefObject<HTMLElement | null>;
  drawer: RefObject<HTMLElement | null>;
}

export interface ChromeSizesState {
  /** A última medida (antes da primeira, tudo zero). */
  sizes: ChromeSizes;
  /**
   * A medida é do modo do estado (gaveta ou painéis): só então a cena monta,
   * para o primeiro quadro já sair no enquadramento certo.
   */
  framed: boolean;
}

/**
 * Larguras dos painéis e alturas do resto, lidas do DOM (o CSS manda nelas,
 * pelos tokens) e acompanhadas por `ResizeObserver`. As medidas de layout não
 * mudam com o `transform` dos painéis entrando e saindo: quem diz se cada um
 * está à mostra é o estado da interface. A coluna do seletor some vazia
 * (`display: none`): a largura dela vem do estilo calculado, que guarda a do
 * token mesmo escondida, para a câmera já saber quanto andar quando ela abrir.
 * Mede de novo ao trocar de modo (painéis ou gaveta), quando os elementos
 * mudam de caixa. Cada medida guarda o modo que o CSS desenhou
 * (`chromeFramed`).
 */
export function useChromeSizes(elements: ChromeElements, drawerMode: boolean): ChromeSizesState {
  const [measure, setMeasure] = useState<ChromeMeasure | null>(null);

  useLayoutEffect(() => {
    const height = (ref: RefObject<HTMLElement | null>) => ref.current?.offsetHeight ?? 0;
    const width = (ref: RefObject<HTMLElement | null>) => ref.current?.offsetWidth ?? 0;
    const styledWidth = (ref: RefObject<HTMLElement | null> | undefined) =>
      ref?.current ? parseFloat(getComputedStyle(ref.current).width) || 0 : 0;
    // O primeiro aviso do observador vem antes da primeira pintura: nada pula.
    const observer = new ResizeObserver(() => {
      const next: ChromeMeasure = {
        sizes: {
          header: height(elements.header),
          notice: height(elements.notice),
          footer: height(elements.footer),
          leftPanel: width(elements.leftPanel),
          rightPanel: width(elements.rightPanel),
          picker: styledWidth(elements.picker),
          drawerPeek: height(elements.drawerBar),
          drawerOpen: height(elements.drawer),
        },
        drawerMode: window.matchMedia(MEDIA.drawer).matches,
      };
      setMeasure((current) => (current && sameMeasure(current, next) ? current : next));
    });
    for (const ref of Object.values(elements)) {
      if (ref?.current) {
        observer.observe(ref.current);
      }
    }
    return () => observer.disconnect();
  }, [elements, drawerMode]);

  return {
    sizes: measure?.sizes ?? NO_CHROME,
    framed: chromeFramed(measure, drawerMode),
  };
}

function sameMeasure(a: ChromeMeasure, b: ChromeMeasure): boolean {
  return (
    a.drawerMode === b.drawerMode &&
    (Object.keys(a.sizes) as (keyof ChromeSizes)[]).every((key) => a.sizes[key] === b.sizes[key])
  );
}
