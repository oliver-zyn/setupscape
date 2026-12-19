/** No máximo `max` vezes a cada `windowMs`, contadas para trás a partir de agora. */
export interface RateWindow {
  max: number;
  windowMs: number;
}

export type RateLimitResult =
  /** `release` devolve a vez, quando a operação não chegou a acontecer. */
  | { ok: true; release: () => void }
  | { ok: false; retryAfterMs: number };

/** Em memória: vale só dentro de um processo e recomeça quando ele reinicia. */
export interface RateLimiter {
  /** Usa uma vez de `key` se todas as janelas deixam; senão, diz quanto falta para a próxima vaga. */
  tryAcquire(key: string): RateLimitResult;
}

export interface RateLimiterOptions {
  windows: readonly RateWindow[];
  now?: () => number;
  /** Acima disso, as chaves vencidas saem e, se ainda faltar lugar, as usadas há mais tempo. */
  maxKeys?: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? 10_000;
  const longest = Math.max(...options.windows.map((window) => window.windowMs));
  /** Horários de uso de cada chave, do mais antigo ao mais novo; a ordem do Map é a do último uso. */
  const hits = new Map<string, number[]>();

  function recent(key: string, at: number): number[] {
    return (hits.get(key) ?? []).filter((time) => at - time < longest);
  }

  function retryAfter(times: readonly number[], at: number): number {
    let wait = 0;
    for (const { max, windowMs } of options.windows) {
      const inside = times.filter((time) => at - time < windowMs);
      if (inside.length < max) continue;
      const freesAt = (inside[inside.length - max] ?? at) + windowMs;
      wait = Math.max(wait, freesAt - at);
    }
    return wait;
  }

  function makeRoom(at: number) {
    if (hits.size <= maxKeys) return;
    for (const [key] of hits) {
      if (recent(key, at).length === 0) hits.delete(key);
    }
    for (const [key] of hits) {
      if (hits.size <= maxKeys) break;
      hits.delete(key);
    }
  }

  return {
    tryAcquire(key) {
      const at = now();
      const times = recent(key, at);
      const wait = retryAfter(times, at);
      if (wait > 0) return { ok: false, retryAfterMs: wait };
      times.push(at);
      hits.delete(key);
      hits.set(key, times);
      makeRoom(at);
      return {
        ok: true,
        release: () => {
          const current = hits.get(key);
          const index = current?.lastIndexOf(at) ?? -1;
          if (current && index >= 0) current.splice(index, 1);
        },
      };
    },
  };
}
