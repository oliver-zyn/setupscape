import { ledStripProductIds } from "@/lib/scene/led-strips";
import { lightBarProductIds } from "@/lib/scene/light-bar";
import { monitorArmProductIds } from "@/lib/scene/monitor-arm";
import { roomDecorProductIds } from "@/lib/scene/room-decor";
import type { Scene, SceneItem } from "@/lib/scene/schema";
import { wallShelfProductIds } from "@/lib/scene/wall-shelf";
import { wristRestProductIds } from "@/lib/scene/wrist-rest";

/**
 * Ids de todas as peças da cena, sem repetir: os itens, no PC as peças do
 * `config` (inclusive cada unidade de armazenamento) e as peças que a
 * montagem põe sozinha (`assemblyProductIds`).
 */
export function sceneProductIds(scene: Scene): string[] {
  return [...new Set([...itemProductIds(scene.itens), ...assemblyProductIds(scene)])];
}

/** Ids das peças escolhidas: os itens e, no PC, as peças do `config`. */
export function itemProductIds(itens: readonly SceneItem[]): string[] {
  const ids: string[] = [];
  for (const item of itens) {
    ids.push(item.produto_id);
    if (item.slot === "pc") {
      const { cpu, gpu, ram, armazenamento = [], fonte } = item.config;
      for (const id of [cpu, gpu, ram, ...armazenamento, fonte]) {
        if (id !== undefined) ids.push(id);
      }
    }
  }
  return [...new Set(ids)];
}

/**
 * As peças que nenhuma busca mostra e a montagem usa sozinha: as do braço,
 * com monitor no braço, a barra de luz, com ela no monitor, a fita de LED,
 * com alguma fita acesa, a prateleira e o painel hexagonal, o quarto vestido
 * (tapete, banquinho, painel ripado) e o apoio de pulso, quando a cena os
 * pede.
 */
export function assemblyProductIds(scene: Scene): string[] {
  return [
    ...monitorArmProductIds(scene),
    ...lightBarProductIds(scene),
    ...ledStripProductIds(scene),
    ...wallShelfProductIds(scene),
    ...roomDecorProductIds(scene),
    ...wristRestProductIds(scene),
  ];
}
