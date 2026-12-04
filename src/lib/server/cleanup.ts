import type { LoginTokenRepository, SessionRepository } from "../auth/repository";
import type { SetupRepository } from "../setups/repository";

/**
 * Repositórios com registros que vencem. A limpeza só depende destas
 * interfaces: serve para os adaptadores em arquivo de hoje e para o de
 * Postgres. Cada repositório aplica a própria regra de vencimento (a partir
 * de `expira_em`, inclusive); setup com dono nunca expira.
 */
export interface CleanupTargets {
  setups: Pick<SetupRepository, "deleteExpired">;
  loginTokens: Pick<LoginTokenRepository, "deleteExpired">;
  sessions: Pick<SessionRepository, "deleteExpired">;
}

export type CleanupTarget = keyof CleanupTargets;

export type CleanupResult =
  | { target: CleanupTarget; ok: true; removed: number }
  | { target: CleanupTarget; ok: false; error: string };

export interface CleanupLogger {
  info(message: string): void;
  error(message: string): void;
}

const CLEANUP_ORDER: readonly CleanupTarget[] = ["setups", "loginTokens", "sessions"];

const MESSAGES: Record<CleanupTarget, { removed: string; failed: string }> = {
  setups: {
    removed: "Setups sem dono expirados apagados",
    failed: "Erro ao limpar os setups sem dono",
  },
  loginTokens: {
    removed: "Tokens de login vencidos apagados",
    failed: "Erro ao limpar os tokens de login",
  },
  sessions: {
    removed: "Sessões vencidas apagadas",
    failed: "Erro ao limpar as sessões",
  },
};

async function cleanOne(
  target: CleanupTarget,
  repository: CleanupTargets[CleanupTarget],
  agora: Date,
): Promise<CleanupResult> {
  try {
    return { target, ok: true, removed: await repository.deleteExpired(agora) };
  } catch (error) {
    return { target, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Apaga o que venceu em `agora` em cada repositório, um de cada vez. O erro
 * de um repositório vira um resultado com `ok: false` e não impede os outros.
 */
export async function cleanupExpired(targets: CleanupTargets, agora: Date): Promise<CleanupResult[]> {
  const results: CleanupResult[] = [];
  for (const target of CLEANUP_ORDER) {
    results.push(await cleanOne(target, targets[target], agora));
  }
  return results;
}

/**
 * Uma linha por repositório (quantos apagou, ou o erro) e o código de saída:
 * 0 se todos foram limpos, 1 se algum falhou.
 */
export function reportCleanup(results: readonly CleanupResult[], logger: CleanupLogger): number {
  for (const result of results) {
    const messages = MESSAGES[result.target];
    if (result.ok) logger.info(`${messages.removed}: ${result.removed}`);
    else logger.error(`${messages.failed}: ${result.error}`);
  }
  return results.every((result) => result.ok) ? 0 : 1;
}
