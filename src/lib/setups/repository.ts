import type { Scene } from "../scene/schema";
import type { SavedSetup } from "./setup";

export interface CreateSetupInput {
  cena: Scene;
  /** Opcional, normalizado na gravação (`normalizeSetupTitle`); inválido lança SetupValidationError. */
  titulo?: string | null;
}

/**
 * Persistência dos setups; todo adaptador segue as mesmas regras (testes de contrato em `repository.contract.ts`).
 * Cena e título passam por `validateSceneForStorage` e `normalizeSetupTitle`. Um setup gravado nunca muda: cada
 * "Salvar e compartilhar" cria outro, com outro slug.
 */
export interface SetupRepository {
  /** Grava um setup novo com um slug sorteado (`generateSlug`). */
  create(input: CreateSetupInput): Promise<SavedSetup>;
  /** O setup do link público, ou null se o slug é inválido, se não existe ou se a cena é de outra versão. */
  getBySlug(slug: string): Promise<SavedSetup | null>;
}

/** Quantas vezes sortear de novo quando o slug já existe (58^10 combinações: na prática, nunca). */
export const SLUG_ATTEMPTS = 5;

export class SetupStoreError extends Error {
  override name = "SetupStoreError";
}
