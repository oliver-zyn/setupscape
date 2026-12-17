/**
 * Parâmetros de um modelo 3D: cor do `paint_main`, escala sobre o modelo-base
 * (razões por eixo) e visibilidade das partes `part_*`. Quem decide os valores
 * são as opções de cada peça (`src/lib/pieces/resolve.ts`); este arquivo fica
 * só porque `src/lib/models/params.ts` importa o tipo daqui.
 */
export interface Params3d {
  cor?: string;
  escala?: { x?: number; y?: number; z?: number };
  partes?: Record<string, boolean>;
}
