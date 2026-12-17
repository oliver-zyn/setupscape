"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { WordmarkName } from "@/components/ui/Wordmark";
import { SCENE_PATIENCE_MS, sceneMounted, sceneRevealed } from "@/lib/ui/scene-reveal";
import { StageVignette } from "./StageVignette";
import styles from "./SceneReveal.module.css";

/** O texto do carregamento, para o leitor de tela (uma vez, sem repetir). */
export const SCENE_LOADING_TEXT = "Carregando a cena";

interface SceneRevealProps {
  /**
   * A interface por cima do palco já foi medida no modo certo: a cena monta
   * aí, e o primeiro quadro já sai no enquadramento final.
   */
  framed: boolean;
  /** A cena, com quem avisa o primeiro quadro completo (`onReady` do `SceneCanvas`). */
  children: (onReady: () => void) => ReactNode;
}

/**
 * O palco enquanto a cena carrega: no lugar da tela vazia, o wordmark com o
 * filete pulsando e um status "Carregando a cena". A cena monta quando a
 * interface está medida e fica escondida até o primeiro quadro completo;
 * então acende por cima do carregamento, que apaga no mesmo passo. A
 * paciência conta desde que o palco abre: ao fim dela, a cena monta (se a
 * medida não chegou) e aparece com o que tiver. Nada pisca nem pula: nem enquadramento errado, nem caixas no
 * lugar dos modelos. Fica dentro do `SceneErrorBoundary`: a falha troca tudo
 * pelo aviso, e a nova tentativa começa o carregamento de novo.
 */
export function SceneReveal({ framed, children }: SceneRevealProps) {
  const [timedOut, setTimedOut] = useState(false);
  const [mounted, setMounted] = useState(() => sceneMounted({ framed, timedOut: false }));
  const [ready, setReady] = useState(false);
  // O status nasce vazio e recebe o texto depois: o leitor de tela só anuncia mudança.
  const [announced, setAnnounced] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  // Montada, a cena não sai mais (trocar o modo da tela não a desmonta).
  if (!mounted && sceneMounted({ framed, timedOut })) {
    setMounted(true);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnounced(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), SCENE_PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const revealed = sceneRevealed({ framed: mounted, ready, timedOut });

  return (
    <>
      <div className={styles.loading} data-pronta={revealed}>
        <StageVignette testId="vinheta-do-carregamento" />
        <span aria-hidden="true" className={styles.wordmark}>
          <WordmarkName loading={!revealed} />
        </span>
        {!revealed && (
          <p role="status" className="visually-hidden">
            {announced ? SCENE_LOADING_TEXT : null}
          </p>
        )}
      </div>
      {mounted && (
        <div className={styles.scene} data-pronta={revealed}>
          {children(onReady)}
        </div>
      )}
    </>
  );
}
