import type { CategoryId } from "@/lib/catalog/categories";
import type { ExtraBlocker } from "@/lib/scene/extra-layout";
import type { Scene } from "@/lib/scene/schema";
import { SLOTS, type SceneSurface } from "@/lib/scene/slots";

/** Um extra da cena; categoria e nome vêm do cache de peças e podem faltar. */
export interface SceneExtra {
  produtoId: string;
  categoria?: CategoryId;
  nome?: string;
}

/** O rótulo de cada superfície em "Onde fica". */
export const SURFACE_LABELS: Readonly<Record<SceneSurface, string>> = {
  mesa: "Mesa",
  prateleira: "Prateleira",
  chao: "Chão",
  parede: "Parede",
};

const FULL: Readonly<Record<SceneSurface, string>> = {
  mesa: "A mesa está cheia.",
  prateleira: "A prateleira está cheia.",
  chao: "O chão está cheio.",
  parede: "A parede está cheia.",
};

const ON: Readonly<Record<SceneSurface, string>> = {
  mesa: "na mesa",
  prateleira: "na prateleira",
  chao: "no chão",
  parede: "na parede",
};

/** Por que o extra não cabe na superfície, numa frase. */
export function extraBlockedReason(superficie: SceneSurface, blocker: ExtraBlocker): string {
  switch (blocker) {
    case "limite":
      return `A cena já tem ${SLOTS.extra.maxItems} extras: tire um antes de pôr outro.`;
    case "cheia":
      return FULL[superficie];
    case "sem_espaco":
      return `Sem espaço ${ON[superficie]}.`;
    case "grande":
      return `Grande demais para ${superficie === "prateleira" ? "a prateleira" : ON[superficie]}.`;
    case "sem_prateleira":
      return "Ligue a prateleira na seção Quarto.";
    case "prateleira_fora":
      return "A prateleira não coube na parede.";
  }
}

/**
 * O aviso de um extra guardado que não aparece na cena: qual e por quê
 * ("A luminária "X" não aparece: sem espaço na mesa.").
 */
export function extraHiddenNotice(name: string, superficie: SceneSurface, blocker: ExtraBlocker): string {
  const reason = extraBlockedReason(superficie, blocker);
  return `"${name}" continua no setup, mas não aparece na cena: ${reason.charAt(0).toLowerCase()}${reason.slice(1)} Escolha outro lugar em "Onde fica" ou tire outro extra.`;
}

/** Os extras da cena, com a categoria e o nome das peças já carregadas. */
export function sceneExtras(
  scene: Scene,
  products: ReadonlyMap<string, { categoria: CategoryId; nome: string }>,
): SceneExtra[] {
  return scene.itens
    .filter((item) => item.slot === "extra")
    .map((item) => {
      const product = products.get(item.produto_id);
      return { produtoId: item.produto_id, categoria: product?.categoria, nome: product?.nome };
    });
}
