/**
 * Limite simples em memória: uma vez por chave a cada `intervalMs`. Vale só
 * dentro de um processo (como os adaptadores em arquivo); com várias
 * instâncias, trocar por um limite no banco ou no proxy.
 */
export interface RateLimiter {
  /** true e marca o horário se a chave está livre; false se ainda não passou o intervalo. */
  tryAcquire(key: string): boolean;
  /** Libera a chave antes do tempo (por exemplo, quando o envio falhou). */
  release(key: string): void;
}

export interface RateLimiterOptions {
  intervalMs: number;
  now?: () => number;
  /** Acima disso, as chaves vencidas são descartadas antes de guardar outra. */
  pruneAbove?: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const now = options.now ?? Date.now;
  const pruneAbove = options.pruneAbove ?? 1_000;
  const lastHit = new Map<string, number>();

  function prune(at: number) {
    for (const [key, time] of lastHit) {
      if (at - time >= options.intervalMs) lastHit.delete(key);
    }
  }

  return {
    tryAcquire(key) {
      const at = now();
      const last = lastHit.get(key);
      if (last !== undefined && at - last < options.intervalMs) return false;
      if (lastHit.size >= pruneAbove) prune(at);
      lastHit.set(key, at);
      return true;
    },
    release(key) {
      lastHit.delete(key);
    },
  };
}

/** Um pedido de link de login por e-mail a cada 60 s. */
export const LOGIN_REQUEST_INTERVAL_MS = 60_000;

/** No globalThis para o `next dev` não zerar o limite a cada recarga. */
const LIMITER_KEY = Symbol.for("setupscape.loginRequestLimiter");

export function getLoginRequestLimiter(): RateLimiter {
  const holder = globalThis as typeof globalThis & { [LIMITER_KEY]?: RateLimiter };
  holder[LIMITER_KEY] ??= createRateLimiter({ intervalMs: LOGIN_REQUEST_INTERVAL_MS });
  return holder[LIMITER_KEY];
}
