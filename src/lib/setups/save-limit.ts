import "server-only";
import { clientIp, ipLimitKey, trustedProxyHops, type RequestHeaders } from "../server/client-ip";
import { createRateLimiter, type RateLimitResult, type RateWindow } from "../server/rate-limit";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Por IP: folga para quem ajusta e salva de novo, e teto diário para quem salva em série. */
export const SAVE_LIMITS_PER_IP: readonly RateWindow[] = [
  { max: 10, windowMs: 10 * MINUTE_MS },
  { max: 50, windowMs: DAY_MS },
];

/** O site todo: protege o disco do banco (dividido com outros projetos) de quem troca de IP. */
export const SAVE_LIMITS_TOTAL: readonly RateWindow[] = [
  { max: 300, windowMs: HOUR_MS },
  { max: 1500, windowMs: DAY_MS },
];

/** Sem proxy confiável não há IP: todos dividem esta chave, e o limite por IP vale para o site todo. */
export const UNKNOWN_CLIENT_KEY = "sem-ip";

type Env = Readonly<Record<string, string | undefined>>;

export interface SaveLimiter {
  /** Usa uma vez do IP de quem pede e do site; o IP só fica na memória, nunca no banco. */
  tryAcquire(headers: RequestHeaders, env: Env): RateLimitResult;
}

export function createSaveLimiter(now?: () => number): SaveLimiter {
  const perClient = createRateLimiter({ windows: SAVE_LIMITS_PER_IP, now });
  const total = createRateLimiter({ windows: SAVE_LIMITS_TOTAL, now, maxKeys: 1 });
  return {
    tryAcquire(headers, env) {
      const ip = clientIp(headers, trustedProxyHops(env.TRUST_PROXY));
      const mine = perClient.tryAcquire(ip === null ? UNKNOWN_CLIENT_KEY : ipLimitKey(ip));
      if (!mine.ok) return mine;
      const everyone = total.tryAcquire("site");
      if (!everyone.ok) {
        mine.release();
        return everyone;
      }
      return {
        ok: true,
        release: () => {
          mine.release();
          everyone.release();
        },
      };
    },
  };
}

/** No globalThis para o `next dev` não zerar o limite a cada recarga. */
const LIMITER_KEY = Symbol.for("setupscape.saveLimiter");

export function getSaveLimiter(): SaveLimiter {
  const holder = globalThis as typeof globalThis & { [LIMITER_KEY]?: SaveLimiter };
  holder[LIMITER_KEY] ??= createSaveLimiter();
  return holder[LIMITER_KEY];
}
