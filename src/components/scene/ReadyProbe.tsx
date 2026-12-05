"use client";

import { useProgress } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { frameComplete } from "@/lib/ui/scene-reveal";

interface ReadyProbeProps {
  /** Peças da cena ainda chegando do catálogo: o quadro ainda não é o final. */
  waiting: boolean;
  /** Chamado uma vez, logo depois do primeiro quadro completo. */
  onReady: () => void;
}

/**
 * Dentro do canvas: avisa quando um quadro saiu com a cena inteira, sem
 * nenhum modelo baixando (o `DefaultLoadingManager` do three.js, que os GLBs
 * e o Draco usam, lido pelo `useProgress`) nem peça esperando o catálogo.
 * Confere no próprio laço de desenho: quando o quadro roda, os modelos das
 * peças novas já começaram a baixar.
 */
export function ReadyProbe({ waiting, onReady }: ReadyProbeProps) {
  const invalidate = useThree((state) => state.invalidate);
  const reported = useRef(false);
  const unsubscribe = useRef<(() => void) | null>(null);

  /*
   * Terminou de baixar ou de esperar sem a cena mudar: pede um quadro para
   * conferir. Sem estado do React: o download começa durante a renderização
   * do modelo, e atualizar outro componente ali é proibido. Depois do aviso,
   * a assinatura sai.
   */
  useEffect(() => {
    if (reported.current) {
      return;
    }
    const stop = useProgress.subscribe(() => invalidate());
    unsubscribe.current = stop;
    return () => {
      stop();
      unsubscribe.current = null;
    };
  }, [invalidate]);
  useEffect(() => {
    if (!reported.current) {
      invalidate();
    }
  }, [waiting, invalidate]);

  useFrame(() => {
    if (reported.current) {
      return;
    }
    if (!frameComplete({ waiting, loadingModels: useProgress.getState().active })) {
      return;
    }
    reported.current = true;
    unsubscribe.current?.();
    unsubscribe.current = null;
    // Este laço desenha o quadro logo depois dos `useFrame`; o aviso sai depois dele.
    queueMicrotask(onReady);
  });

  return null;
}
