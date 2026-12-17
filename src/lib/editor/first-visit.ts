import type { BaseScene } from "@/lib/setups/shared-setup";

/** O que o servidor sabe da visita ao editor. */
export interface VisitFacts {
  /** De onde veio a cena: `none` é o editor vazio de sempre; `copied`, "Montar o meu". */
  baseStatus: BaseScene["status"];
  /** A cena inicial tem peças. */
  sceneHasItems: boolean;
  /** Este navegador já salvou um setup sem conta (há cookie de edição). */
  savedHere: boolean;
  /** A conta da sessão já tem setups salvos. */
  savedInAccount: boolean;
}

/**
 * A galeria "Comece por um setup pronto" abre sozinha na primeira visita:
 * o editor vazio de sempre (não a cópia de "Montar o meu", nem o aviso do
 * link que não achamos), sem nenhum setup salvo neste navegador ou na conta.
 */
export function opensGalleryOnArrival(facts: VisitFacts): boolean {
  return facts.baseStatus === "none" && !facts.sceneHasItems && !facts.savedHere && !facts.savedInAccount;
}
