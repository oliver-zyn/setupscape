"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import { MEDIA } from "@/lib/ui/breakpoints";
import { NO_EDITOR_CHROME, type EditorChrome } from "@/lib/ui/editor-insets";

/** Os elementos da interface do editor por cima do palco, medidos para a câmera. */
export interface EditorChromeElements {
  /** O palco: a base dele é a da janela. */
  main: RefObject<HTMLElement | null>;
  header: RefObject<HTMLElement | null>;
  notice: RefObject<HTMLElement | null>;
  /** O lugar do cartão do grupo (sempre no layout, escondido quando fechado). */
  card: RefObject<HTMLElement | null>;
  /** A doca e a barra da câmera, juntas. */
  bottom: RefObject<HTMLElement | null>;
  /** Uma régua com a altura da folha do celular (`--sheet-height`). */
  sheet: RefObject<HTMLElement | null>;
}

interface ChromeMeasure {
  chrome: EditorChrome;
  /** O modo que o CSS desenhou na medida: folha (celular) ou cartão. */
  sheetMode: boolean;
}

export interface EditorChromeState {
  chrome: EditorChrome;
  /**
   * A medida é do modo do estado (folha ou cartão): só então a cena monta,
   * para o primeiro quadro já sair no enquadramento certo.
   */
  framed: boolean;
}

/**
 * As medidas da interface do editor, lidas do DOM (o CSS manda nelas, pelos
 * tokens) e acompanhadas por `ResizeObserver`. As medidas de layout não
 * mudam com o `transform` do cartão e da barra da câmera entrando e saindo:
 * quem diz o que está à mostra é o estado da casca. Mede de novo ao trocar de
 * modo (cartão ou folha), quando os elementos mudam de caixa.
 */
export function useEditorChrome(elements: EditorChromeElements, sheetMode: boolean): EditorChromeState {
  const [measure, setMeasure] = useState<ChromeMeasure | null>(null);

  useLayoutEffect(() => {
    const height = (ref: RefObject<HTMLElement | null>) => ref.current?.offsetHeight ?? 0;
    const read = (): ChromeMeasure => {
      const card = elements.card.current;
      const bottom = elements.bottom.current;
      const mainHeight = height(elements.main);
      return {
        chrome: {
          header: height(elements.header),
          notice: height(elements.notice),
          cardRight: card ? card.offsetLeft + card.offsetWidth : 0,
          bottom: bottom ? Math.max(0, mainHeight - bottom.offsetTop) : 0,
          sheet: height(elements.sheet),
        },
        sheetMode: window.matchMedia(MEDIA.sheet).matches,
      };
    };
    // O primeiro aviso do observador vem antes da primeira pintura: nada pula.
    const observer = new ResizeObserver(() => {
      const next = read();
      setMeasure((current) => (current && sameMeasure(current, next) ? current : next));
    });
    for (const ref of Object.values(elements)) {
      if (ref.current) observer.observe(ref.current);
    }
    return () => observer.disconnect();
  }, [elements, sheetMode]);

  return {
    chrome: measure?.chrome ?? NO_EDITOR_CHROME,
    framed: measure !== null && measure.sheetMode === sheetMode,
  };
}

function sameMeasure(a: ChromeMeasure, b: ChromeMeasure): boolean {
  return (
    a.sheetMode === b.sheetMode &&
    (Object.keys(a.chrome) as (keyof EditorChrome)[]).every((key) => a.chrome[key] === b.chrome[key])
  );
}
