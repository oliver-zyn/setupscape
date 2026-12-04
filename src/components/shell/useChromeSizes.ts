"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import { NO_CHROME, type ChromeSizes } from "@/lib/ui/stage-insets";

/** Os elementos da interface por cima do palco, medidos para a câmera. */
export interface ChromeElements {
  header: RefObject<HTMLElement | null>;
  notice: RefObject<HTMLElement | null>;
  footer: RefObject<HTMLElement | null>;
  leftPanel: RefObject<HTMLElement | null>;
  rightPanel: RefObject<HTMLElement | null>;
  /** Alça e abas da gaveta: a altura dela recolhida. */
  drawerBar: RefObject<HTMLElement | null>;
  drawer: RefObject<HTMLElement | null>;
}

/**
 * Larguras dos painéis e alturas do resto, lidas do DOM (o CSS manda nelas,
 * pelos tokens) e acompanhadas por `ResizeObserver`. As medidas de layout não
 * mudam com o `transform` dos painéis entrando e saindo: quem diz se cada um
 * está à mostra é o estado da interface. Mede de novo ao trocar de modo
 * (painéis ou gaveta), quando os elementos mudam de caixa.
 */
export function useChromeSizes(elements: ChromeElements, drawerMode: boolean): ChromeSizes {
  const [sizes, setSizes] = useState<ChromeSizes>(NO_CHROME);

  useLayoutEffect(() => {
    const height = (ref: RefObject<HTMLElement | null>) => ref.current?.offsetHeight ?? 0;
    const width = (ref: RefObject<HTMLElement | null>) => ref.current?.offsetWidth ?? 0;
    // O primeiro aviso do observador vem antes da primeira pintura: nada pula.
    const observer = new ResizeObserver(() => {
      const next: ChromeSizes = {
        header: height(elements.header),
        notice: height(elements.notice),
        footer: height(elements.footer),
        leftPanel: width(elements.leftPanel),
        rightPanel: width(elements.rightPanel),
        drawerPeek: height(elements.drawerBar),
        drawerOpen: height(elements.drawer),
      };
      setSizes((current) => (sameSizes(current, next) ? current : next));
    });
    for (const ref of Object.values(elements)) {
      if (ref.current) {
        observer.observe(ref.current);
      }
    }
    return () => observer.disconnect();
  }, [elements, drawerMode]);

  return sizes;
}

function sameSizes(a: ChromeSizes, b: ChromeSizes): boolean {
  return (Object.keys(a) as (keyof ChromeSizes)[]).every((key) => a[key] === b[key]);
}
