import type { Scene } from "../scene/schema";
import type { PublicSetup, SetupMutationResult } from "./setup";
import { clampInteger } from "@/lib/pagination";

interface CreateSetupInput {
  cena: Scene;
  /** null para quem não tem conta: o setup expira em 7 dias. */
  dono_id: string | null;
  /** Opcional, normalizado na gravação (`normalizeSetupTitle`); inválido lança SetupValidationError. */
  titulo?: string | null;
}

interface CreateSetupResult {
  setup: PublicSetup;
  /** Segredo de edição em texto aberto (só setup sem dono); só existe nesta resposta. */
  segredo: string | null;
}

interface UpdateSetupInput {
  slug: string;
  /** Dono da sessão. O repositório só altera se for o dono do setup. */
  dono_id: string;
  cena: Scene;
}

interface ClaimSetupInput {
  slug: string;
  dono_id: string;
  /** Segredo devolvido pelo `create`. Ausente, errado ou malformado: forbidden. */
  segredo?: string | null;
}

export interface ListByOwnerOptions {
  /** Padrão 20, máximo 50. */
  limite?: number;
  /** Quantos setups pular. Padrão 0; negativo vira 0. */
  offset?: number;
}

interface ListByOwnerResult {
  setups: PublicSetup[];
  /** Total de setups do dono, para a paginação. */
  total: number;
  /** Limite e offset efetivamente aplicados. */
  limite: number;
  offset: number;
}

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 50;

/** Aplica padrão e faixa de limite e offset: todo adaptador usa a mesma regra. */
export function normalizeListOptions(options: ListByOwnerOptions = {}) {
  return {
    limite: clampInteger(options.limite, DEFAULT_LIST_LIMIT, 1, MAX_LIST_LIMIT),
    offset: clampInteger(options.offset, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}


/**
 * Persistência dos setups; todo adaptador segue as mesmas regras. O registro interno (id, dono_id, segredo_hash)
 * nunca sai daqui. Cena e título passam por `validateSceneForStorage` e `normalizeSetupTitle`. Setup expirado se
 * comporta como inexistente. A checagem de dono fica junto da gravação; setup sem dono não aceita `update`. O
 * segredo de edição se confere com `verifyEditSecret`, nunca filtrando por `segredo_hash` na consulta.
 */
export interface SetupRepository {
  create(input: CreateSetupInput): Promise<CreateSetupResult>;
  /** O setup do link público, ou null se não existe, se o slug é inválido ou se expirou. */
  getBySlug(slug: string): Promise<PublicSetup | null>;
  /** Troca a cena e atualiza `atualizado_em`, só para o dono. */
  update(input: UpdateSetupInput): Promise<SetupMutationResult>;
  /** Dá dono a um setup sem dono e limpa a expiração (veja `claimSetup`). */
  claim(input: ClaimSetupInput): Promise<SetupMutationResult>;
  /** Setups do dono, do mais recentemente atualizado para o mais antigo, paginados. */
  listByOwner(donoId: string, options?: ListByOwnerOptions): Promise<ListByOwnerResult>;
  /** Apaga os setups expirados em `agora` e devolve quantos apagou. */
  deleteExpired(agora: Date): Promise<number>;
}
