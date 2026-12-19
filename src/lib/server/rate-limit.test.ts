import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

const MINUTE_MS = 60_000;

function clock(start = 0) {
  let time = start;
  return {
    now: () => time,
    advance(ms: number) {
      time += ms;
    },
  };
}

describe("createRateLimiter", () => {
  it("deixa `max` vezes na janela e diz quanto falta para a próxima vaga", () => {
    const time = clock();
    const limiter = createRateLimiter({ windows: [{ max: 3, windowMs: 10 * MINUTE_MS }], now: time.now });
    expect(limiter.tryAcquire("a").ok).toBe(true);
    time.advance(MINUTE_MS);
    expect(limiter.tryAcquire("a").ok).toBe(true);
    expect(limiter.tryAcquire("a").ok).toBe(true);
    expect(limiter.tryAcquire("a")).toEqual({ ok: false, retryAfterMs: 9 * MINUTE_MS });
    time.advance(9 * MINUTE_MS - 1);
    expect(limiter.tryAcquire("a")).toEqual({ ok: false, retryAfterMs: 1 });
    time.advance(1);
    expect(limiter.tryAcquire("a").ok).toBe(true);
  });

  it("recusar não conta como uso", () => {
    const time = clock();
    const limiter = createRateLimiter({ windows: [{ max: 1, windowMs: MINUTE_MS }], now: time.now });
    limiter.tryAcquire("a");
    for (let i = 0; i < 5; i += 1) limiter.tryAcquire("a");
    time.advance(MINUTE_MS);
    expect(limiter.tryAcquire("a").ok).toBe(true);
  });

  it("cada chave tem o seu limite", () => {
    const limiter = createRateLimiter({ windows: [{ max: 1, windowMs: MINUTE_MS }], now: clock().now });
    expect(limiter.tryAcquire("a").ok).toBe(true);
    expect(limiter.tryAcquire("a").ok).toBe(false);
    expect(limiter.tryAcquire("b").ok).toBe(true);
  });

  it("com várias janelas, vale a mais apertada, e a espera é a da que libera por último", () => {
    const time = clock();
    const limiter = createRateLimiter({
      windows: [
        { max: 2, windowMs: MINUTE_MS },
        { max: 3, windowMs: 60 * MINUTE_MS },
      ],
      now: time.now,
    });
    limiter.tryAcquire("a");
    limiter.tryAcquire("a");
    expect(limiter.tryAcquire("a")).toEqual({ ok: false, retryAfterMs: MINUTE_MS });
    time.advance(MINUTE_MS);
    expect(limiter.tryAcquire("a").ok).toBe(true);
    expect(limiter.tryAcquire("a")).toEqual({ ok: false, retryAfterMs: 59 * MINUTE_MS });
  });

  it("release devolve a vez, uma vez só", () => {
    const limiter = createRateLimiter({ windows: [{ max: 1, windowMs: MINUTE_MS }], now: clock().now });
    const first = limiter.tryAcquire("a");
    if (!first.ok) throw new Error("esperava a primeira vez");
    first.release();
    first.release();
    const second = limiter.tryAcquire("a");
    expect(second.ok).toBe(true);
    expect(limiter.tryAcquire("a").ok).toBe(false);
  });

  it("acima de maxKeys, tira primeiro as chaves vencidas e depois as usadas há mais tempo", () => {
    const time = clock();
    const limiter = createRateLimiter({ windows: [{ max: 1, windowMs: MINUTE_MS }], now: time.now, maxKeys: 2 });
    limiter.tryAcquire("velha");
    time.advance(MINUTE_MS);
    limiter.tryAcquire("a");
    limiter.tryAcquire("b");
    // "velha" venceu e saiu; "a" e "b" continuam presas.
    expect(limiter.tryAcquire("a").ok).toBe(false);
    expect(limiter.tryAcquire("b").ok).toBe(false);
    limiter.tryAcquire("c");
    // Sem vencidas, sai a usada há mais tempo ("a"): ela volta a poder.
    expect(limiter.tryAcquire("a").ok).toBe(true);
  });
});
