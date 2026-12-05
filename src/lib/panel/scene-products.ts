import { monitorArmProductIds } from "@/lib/scene/monitor-arm";
import type { Scene } from "@/lib/scene/schema";

/**
 * Ids de todas as peças da cena, sem repetir: os itens, no PC as peças do
 * `config` (inclusive cada unidade de armazenamento) e, com monitor no braço,
 * as peças do braço que a montagem usa.
 */
export function sceneProductIds(scene: Scene): string[] {
  const ids: string[] = [];
  for (const item of scene.itens) {
    ids.push(item.produto_id);
    if (item.slot === "pc") {
      const { cpu, gpu, ram, armazenamento = [], fonte } = item.config;
      for (const id of [cpu, gpu, ram, ...armazenamento, fonte]) {
        if (id !== undefined) ids.push(id);
      }
    }
  }
  ids.push(...monitorArmProductIds(scene));
  return [...new Set(ids)];
}
