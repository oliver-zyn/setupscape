import type { Scene, SceneV1, SceneV2, SceneV2Item } from "./schema";

/** Na versão 1, unidades do mesmo monitor lado a lado (campo `quantidade`). */
export const V1_MONITOR_QUANTITIES = [1, 2] as const;

/**
 * Da versão 1 para a 2, sem mexer no resto da cena: o monitor com
 * `quantidade: 2` vira dois itens iguais, em paisagem, no mesmo lugar da
 * lista; com 1, um item em paisagem. Quarto, mesa (com o modelo e as cores) e
 * os outros itens passam como estão.
 */
export function migrateSceneV1(scene: SceneV1): SceneV2 {
  return {
    versao: 2,
    quarto: scene.quarto,
    mesa: scene.mesa,
    itens: scene.itens.flatMap((item): SceneV2Item[] => {
      if (item.slot !== "monitor") {
        return [item];
      }
      const monitor: SceneV2Item = {
        slot: "monitor",
        produto_id: item.produto_id,
        orientacao: "paisagem",
      };
      return item.quantidade === 2 ? [monitor, { ...monitor }] : [monitor];
    }),
  };
}

/**
 * Da versão 2 para a 3: só a versão muda. Os campos que a 3 trouxe
 * (`suporte` no monitor, `posicao` e `config.rgb` no PC, `superficie` no
 * extra, `gaveteiro` na mesa, `desenho` no tapete, `apoio_pulso` no
 * teclado, `ambiente`, `fitas`, `prateleira` e `decoracao` na cena) são
 * opcionais e a migração nunca os escreve: sem eles, o monitor fica no pé,
 * o gabinete no automático com o RGB azul padrão, cada extra na superfície
 * da categoria, o gaveteiro à esquerda, o tapete liso, o teclado sem apoio
 * de pulso e o quarto sem luz colorida, sem fitas de LED, sem prateleira e
 * sem tapete, banquinho e painel ripado, como na versão 2.
 */
export function migrateSceneV2(scene: SceneV2): Scene {
  return { ...scene, versao: 3 };
}
