"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import type { ScreenRect } from "./markers";

/** Liga um componente a uma media query (`(pointer: coarse)`); no servidor, falso. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tamanho da camada, controles por cima da cena e largura de cada texto, em px. */
export interface LayerBox {
  width: number;
  height: number;
  /** Botões da cena (vista, luz, qualidade), relativos à camada: os marcadores desviam. */
  blocked: readonly ScreenRect[];
  textWidths: ReadonlyMap<string, number>;
}

const EMPTY_BOX: LayerBox = { width: 0, height: 0, blocked: [], textWidths: new Map() };

/**
 * Acompanha o tamanho do elemento e o dos controles irmãos dele, e mede os
 * textos na fonte dele (para saber o tamanho das etiquetas antes de
 * desenhá-las).
 */
export function useLayerBox(
  ref: RefObject<HTMLElement | null>,
  texts: readonly string[],
): LayerBox {
  const [box, setBox] = useState<LayerBox>(EMPTY_BOX);

  useEffect(() => {
    const element = ref.current;
    const parent = element?.parentElement;
    if (!element || !parent) {
      return;
    }
    const textWidths = measureTexts(element, texts);
    const update = () => {
      const next: LayerBox = {
        width: element.clientWidth,
        height: element.clientHeight,
        blocked: controlsOver(element, parent),
        textWidths,
      };
      setBox((current) => (sameBox(current, next) ? current : next));
    };
    const resize = new ResizeObserver(update);
    // Um controle que entra depois (o menu de qualidade) também conta.
    const watch = () => {
      resize.disconnect();
      for (const child of parent.children) {
        resize.observe(child);
      }
    };
    watch();
    const mutation = new MutationObserver(watch);
    mutation.observe(parent, { childList: true });
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, [ref, texts]);

  return box;
}

function sameBox(a: LayerBox, b: LayerBox): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.textWidths === b.textWidths &&
    JSON.stringify(a.blocked) === JSON.stringify(b.blocked)
  );
}

/**
 * Irmãos posicionados por cima da camada e menores que ela (o canvas ocupa
 * tudo e fica de fora), em px relativos à camada.
 */
function controlsOver(element: HTMLElement, parent: HTMLElement): ScreenRect[] {
  const origin = element.getBoundingClientRect();
  const area = origin.width * origin.height;
  return [...parent.children].flatMap((sibling) => {
    if (sibling === element || getComputedStyle(sibling).position !== "absolute") {
      return [];
    }
    const rect = sibling.getBoundingClientRect();
    if (rect.width * rect.height === 0 || rect.width * rect.height > area / 4) {
      return [];
    }
    return [
      {
        left: rect.left - origin.left,
        top: rect.top - origin.top,
        right: rect.right - origin.left,
        bottom: rect.bottom - origin.top,
      },
    ];
  });
}

/** Largura média de um caractere em relação ao corpo, sem canvas para medir. */
const AVERAGE_CHAR_WIDTH = 0.62;

function measureTexts(element: HTMLElement, texts: readonly string[]): Map<string, number> {
  const style = getComputedStyle(element);
  const fontSize = Number.parseFloat(style.fontSize) || 12;
  const context = document.createElement("canvas").getContext("2d");
  if (context) {
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }
  return new Map(
    texts.map((text) => [
      text,
      context ? context.measureText(text).width : text.length * fontSize * AVERAGE_CHAR_WIDTH,
    ]),
  );
}
