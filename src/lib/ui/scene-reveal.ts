/** Quando a cena 3D aparece; até lá, o palco mostra o carregamento (o wordmark pulsando). */

/** Quanto o palco espera antes de mostrar a cena com o que tem: um GLB preso na rede não o deixa parado. */
export const SCENE_PATIENCE_MS = 12_000;

export interface FrameState {
  /** Algum modelo (GLB, decodificador Draco) ainda baixando. */
  loadingModels: boolean;
}

/** O quadro desenhado já mostra a cena inteira: nenhum modelo baixando. */
export function frameComplete({ loadingModels }: FrameState): boolean {
  return !loadingModels;
}

export interface MountState {
  /** A interface já foi medida no modo certo (`chromeFramed`): o primeiro quadro sai no enquadramento final. */
  framed: boolean;
  /** Passou de `SCENE_PATIENCE_MS` desde que o palco abriu. */
  timedOut: boolean;
}

export interface RevealState extends MountState {
  /** Um quadro completo (`frameComplete`) já foi desenhado. */
  ready: boolean;
}

/** A cena monta com a interface medida ou, se a medida nunca concordar com o modo, ao fim da paciência. */
export function sceneMounted({ framed, timedOut }: MountState): boolean {
  return framed || timedOut;
}

/**
 * A cena aparece montada e com um quadro completo, ou ao fim da paciência. As entradas só vão de falso para
 * verdadeiro: um modelo novo baixando não traz o carregamento de volta.
 */
export function sceneRevealed({ framed, ready, timedOut }: RevealState): boolean {
  return sceneMounted({ framed, timedOut }) && (ready || timedOut);
}
