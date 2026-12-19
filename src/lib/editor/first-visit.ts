import type { BaseScene } from "@/lib/setups/shared-setup";

export interface VisitFacts {
  /** `none`: o editor vazio; `copied`: "Montar o meu". */
  baseStatus: BaseScene["status"];
  sceneHasItems: boolean;
  /** Este navegador já salvou um setup (guardado no `localStorage`). */
  savedHere: boolean;
}

/** A galeria de setups prontos abre sozinha só no editor vazio, sem setup salvo neste navegador. */
export function opensGalleryOnArrival(facts: VisitFacts): boolean {
  return facts.baseStatus === "none" && !facts.sceneHasItems && !facts.savedHere;
}
