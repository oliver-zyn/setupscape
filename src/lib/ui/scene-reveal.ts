/**
 * Quando a cena 3D aparece. Até lá, o palco mostra o wordmark pulsando (o
 * carregamento): nada de quadro com o enquadramento errado, caixas no lugar
 * dos modelos ou peças surgindo uma a uma.
 */

/**
 * Quanto o palco espera, desde que abriu, antes de mostrar a cena com o que
 * já tem (as caixas no lugar do que falta, o enquadramento que houver): nem
 * um GLB preso na rede nem uma medida da interface que nunca chega deixam o
 * palco parado no carregamento.
 */
export const SCENE_PATIENCE_MS = 12_000;

export interface FrameState {
  /** Peças da cena ainda chegando do catálogo (o editor busca no navegador). */
  waiting: boolean;
  /** Algum modelo (GLB, decodificador Draco) ainda baixando. */
  loadingModels: boolean;
}

/** O quadro desenhado já mostra a cena inteira: nada esperando o catálogo nem um modelo. */
export function frameComplete({ waiting, loadingModels }: FrameState): boolean {
  return !waiting && !loadingModels;
}

export interface MountState {
  /**
   * A interface já foi medida no modo de tela certo (`chromeFramed`): a
   * cena monta aí, e o primeiro quadro já sai no enquadramento final.
   */
  framed: boolean;
  /** Passou de `SCENE_PATIENCE_MS` desde que o palco abriu. */
  timedOut: boolean;
}

export interface RevealState extends MountState {
  /** Um quadro completo (`frameComplete`) já foi desenhado. */
  ready: boolean;
}

/**
 * A cena monta com a interface medida ou, se a medida nunca concordar com o
 * modo da tela, ao fim da paciência, com o enquadramento que houver.
 */
export function sceneMounted({ framed, timedOut }: MountState): boolean {
  return framed || timedOut;
}

/**
 * A cena aparece montada e com um quadro completo, ou, sem ele, ao fim da
 * paciência. As entradas só vão de falso para verdadeiro: depois de
 * aparecer, um modelo novo baixando (a pessoa trocou uma peça) não traz o
 * carregamento de volta.
 */
export function sceneRevealed({ framed, ready, timedOut }: RevealState): boolean {
  return sceneMounted({ framed, timedOut }) && (ready || timedOut);
}
