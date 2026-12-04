import type { Scene, SceneItem, SceneV1 } from "./schema";

/** Na versão 1, unidades do mesmo monitor lado a lado (campo `quantidade`). */
export const V1_MONITOR_QUANTITIES = [1, 2] as const;

/**
 * Da versão 1 para a 2, sem mexer no resto da cena: o monitor com
 * `quantidade: 2` vira dois itens iguais, em paisagem, no mesmo lugar da
 * lista; com 1, um item em paisagem. Quarto, mesa (com o modelo e as cores) e
 * os outros itens passam como estão.
 */
export function migrateSceneV1(scene: SceneV1): Scene {
  return {
    versao: 2,
    quarto: scene.quarto,
    mesa: scene.mesa,
    itens: scene.itens.flatMap((item): SceneItem[] => {
      if (item.slot !== "monitor") {
        return [item];
      }
      const monitor: SceneItem = {
        slot: "monitor",
        produto_id: item.produto_id,
        orientacao: "paisagem",
      };
      return item.quantidade === 2 ? [monitor, { ...monitor }] : [monitor];
    }),
  };
}
