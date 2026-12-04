import type { Scene } from "../scene/schema";
import type { PublicSetup, SetupMutationResult } from "./setup";
import { clampInteger } from "@/lib/pagination";

export interface CreateSetupInput {
  cena: Scene;
  /** null para quem não tem conta: o setup expira em 7 dias. */
  dono_id: string | null;
  /**
   * Título opcional, normalizado na gravação (`normalizeSetupTitle`); ausente,
   * vazio ou só espaços: sem título. Inválido lança SetupValidationError.
   */
  titulo?: string | null;
}

export interface CreateSetupResult {
  setup: PublicSetup;
  /**
   * Segredo de edição em texto aberto, só para setup sem dono (com dono é
   * null). Só existe nesta resposta: o repositório guarda apenas o hash.
   */
  segredo: string | null;
}

export interface UpdateSetupInput {
  slug: string;
  /** Dono da sessão. O repositório só altera se for o dono do setup. */
  dono_id: string;
  cena: Scene;
}

export interface ClaimSetupInput {
  slug: string;
  /** Dono da sessão que vai assumir o setup. */
  dono_id: string;
  /** Segredo devolvido pelo `create`. Ausente, errado ou malformado: forbidden. */
  segredo?: string | null;
}

export interface ListByOwnerOptions {
  /** Padrão 20, máximo 50 (mesma regra da busca do catálogo). */
  limite?: number;
  /** Quantos setups pular. Padrão 0; negativo vira 0. */
  offset?: number;
}

export interface ListByOwnerResult {
  setups: PublicSetup[];
  /** Total de setups do dono, para a paginação. */
  total: number;
  /** Limite e offset efetivamente aplicados. */
  limite: number;
  offset: number;
}

export const DEFAULT_LIST_LIMIT = 20;
export const MAX_LIST_LIMIT = 50;

/** Aplica padrão e faixa de limite e offset: todo adaptador usa a mesma regra. */
export function normalizeListOptions(options: ListByOwnerOptions = {}) {
  return {
    limite: clampInteger(options.limite, DEFAULT_LIST_LIMIT, 1, MAX_LIST_LIMIT),
    offset: clampInteger(options.offset, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}


/**
 * Persistência dos setups. Hoje o adaptador grava um JSON em DATA_DIR (veja
 * `file-repository.ts`); depois um adaptador de Postgres implementa a mesma
 * interface, com as mesmas regras:
 *
 * - O registro interno (id, dono_id, segredo_hash) nunca sai daqui: toda
 *   resposta traz só `PublicSetup` (veja `toPublicSetup`).
 * - Toda cena gravada passa por `validateSceneForStorage` (parseScene e limite
 *   de 16 KB) e o título por `normalizeSetupTitle`; cena, título ou dono_id
 *   inválidos lançam SetupValidationError. `update` troca só a cena: o título
 *   fica como foi criado.
 * - Setup expirado se comporta como inexistente em leituras e alterações, até
 *   `deleteExpired` apagá-lo de fato.
 * - A checagem de dono fica aqui, junto da gravação: `update` e `claim`
 *   recebem o dono da sessão e devolvem `forbidden` quando não podem alterar.
 *   Setup sem dono não aceita `update`: é uma foto fixa até alguém assumi-lo.
 * - Setup sem dono nasce com um segredo de edição: `create` devolve o segredo
 *   uma única vez e grava só o SHA-256 dele. `claim` exige o segredo e confere
 *   com `verifyEditSecret` (formato validado antes, comparação em tempo
 *   constante); o claim que dá certo zera o hash. No Postgres a regra é a
 *   mesma: buscar o hash pelo slug e comparar com `verifyEditSecret`, nunca
 *   filtrar por `segredo_hash = $1` na consulta.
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
