import { verifyEditSecret } from "./edit-secret";
import type { SetupMutationResult, SetupRecord } from "./setup";

/** Setup sem dono vale 7 dias a partir da criação. */
export const ANONYMOUS_SETUP_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Sem dono: criação + 7 dias (ISO). Com dono: null, nunca expira. */
export function computeExpiration(donoId: string | null, criadoEm: Date): string | null {
  if (donoId !== null) return null;
  return new Date(criadoEm.getTime() + ANONYMOUS_SETUP_TTL_MS).toISOString();
}

/**
 * Expirado a partir do instante `expira_em`, inclusive: um milissegundo antes
 * ainda vale. Data ilegível conta como expirada, para não guardar para sempre.
 */
export function isExpired(setup: Pick<SetupRecord, "expira_em">, agora: Date): boolean {
  if (setup.expira_em === null) return false;
  const expiresAt = Date.parse(setup.expira_em);
  return Number.isNaN(expiresAt) || agora.getTime() >= expiresAt;
}

export interface ClaimRequest {
  dono_id: string;
  /** Segredo de edição devolvido pelo `create`; ausente ou errado é forbidden. */
  segredo?: string | null;
}

/**
 * Dá dono a um setup sem dono: grava o dono, limpa a expiração e o hash do
 * segredo (o segredo vale uma vez) e atualiza `atualizado_em`. Expirado vira
 * not_found; de outro dono ou com segredo que não confere, forbidden; do
 * mesmo dono, volta sem mudança.
 */
export function claimSetup(
  setup: SetupRecord,
  request: ClaimRequest,
  agora: Date,
): SetupMutationResult<SetupRecord> {
  if (isExpired(setup, agora)) return { ok: false, reason: "not_found" };
  if (setup.dono_id === request.dono_id) return { ok: true, setup };
  if (setup.dono_id !== null) return { ok: false, reason: "forbidden" };
  if (!verifyEditSecret(request.segredo, setup.segredo_hash)) {
    return { ok: false, reason: "forbidden" };
  }
  return {
    ok: true,
    setup: {
      ...setup,
      dono_id: request.dono_id,
      segredo_hash: null,
      expira_em: null,
      atualizado_em: agora.toISOString(),
    },
  };
}
