import { verifyEditSecret } from "./edit-secret";
import type { SetupMutationResult, SetupRecord } from "./setup";

/** Setup sem dono vale 7 dias a partir da criação. */
export const ANONYMOUS_SETUP_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Sem dono: criação + 7 dias (ISO). Com dono: null, nunca expira. */
export function computeExpiration(donoId: string | null, criadoEm: Date): string | null {
  if (donoId !== null) return null;
  return new Date(criadoEm.getTime() + ANONYMOUS_SETUP_TTL_MS).toISOString();
}

/** Expirado a partir de `expira_em`, inclusive; data ilegível conta como expirada, para não guardar para sempre. */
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
 * Dá dono a um setup sem dono: limpa a expiração e o hash do segredo (vale uma vez). Expirado: not_found; de
 * outro dono ou segredo errado: forbidden; do mesmo dono: sem mudança.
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
