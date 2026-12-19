import { describe, expect, it } from "vitest";
import { SAVE_LIMITS_PER_IP, SAVE_LIMITS_TOTAL, createSaveLimiter } from "./save-limit";

const MINUTE_MS = 60_000;
const BEHIND_PROXY = { TRUST_PROXY: "1" };
const [SHORT_PER_IP, DAILY_PER_IP] = SAVE_LIMITS_PER_IP;
const [HOURLY_TOTAL] = SAVE_LIMITS_TOTAL;

function clock() {
  let time = 0;
  return {
    now: () => time,
    advance(ms: number) {
      time += ms;
    },
  };
}

const from = (ip: string) => new Headers({ "x-forwarded-for": ip });

/** Usa `count` vezes, cada uma de um IP diferente da rede 10.x. */
function fromManyIps(limiter: ReturnType<typeof createSaveLimiter>, count: number, offset = 0) {
  for (let i = offset; i < offset + count; i += 1) {
    const ip = `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
    expect(limiter.tryAcquire(from(ip), BEHIND_PROXY).ok, ip).toBe(true);
  }
}

describe("createSaveLimiter", () => {
  it("os números: por IP, 10 em 10 minutos e 50 por dia; no site, 300 por hora e 1500 por dia", () => {
    expect(SAVE_LIMITS_PER_IP).toEqual([
      { max: 10, windowMs: 10 * MINUTE_MS },
      { max: 50, windowMs: 24 * 60 * MINUTE_MS },
    ]);
    expect(SAVE_LIMITS_TOTAL).toEqual([
      { max: 300, windowMs: 60 * MINUTE_MS },
      { max: 1500, windowMs: 24 * 60 * MINUTE_MS },
    ]);
  });

  it("limita cada IP sem atrapalhar os outros", () => {
    const limiter = createSaveLimiter(clock().now);
    for (let i = 0; i < (SHORT_PER_IP?.max ?? 0); i += 1) {
      expect(limiter.tryAcquire(from("203.0.113.7"), BEHIND_PROXY).ok).toBe(true);
    }
    expect(limiter.tryAcquire(from("203.0.113.7"), BEHIND_PROXY)).toEqual({ ok: false, retryAfterMs: 10 * MINUTE_MS });
    expect(limiter.tryAcquire(from("198.51.100.2"), BEHIND_PROXY).ok).toBe(true);
  });

  it("o teto diário de um IP vale mesmo espaçando os salvamentos", () => {
    const time = clock();
    const limiter = createSaveLimiter(time.now);
    for (let i = 0; i < (DAILY_PER_IP?.max ?? 0); i += 1) {
      expect(limiter.tryAcquire(from("203.0.113.7"), BEHIND_PROXY).ok, `salvamento ${i + 1}`).toBe(true);
      time.advance(2 * MINUTE_MS);
    }
    expect(limiter.tryAcquire(from("203.0.113.7"), BEHIND_PROXY).ok).toBe(false);
  });

  it("o limite do site segura quem troca de IP", () => {
    const limiter = createSaveLimiter(clock().now);
    fromManyIps(limiter, HOURLY_TOTAL?.max ?? 0);
    const refused = limiter.tryAcquire(from("198.51.100.2"), BEHIND_PROXY);
    expect(refused).toEqual({ ok: false, retryAfterMs: 60 * MINUTE_MS });
  });

  it("recusado pelo site, o IP não perde a vez", () => {
    const time = clock();
    const limiter = createSaveLimiter(time.now);
    fromManyIps(limiter, HOURLY_TOTAL?.max ?? 0);
    for (let i = 0; i < 20; i += 1) limiter.tryAcquire(from("198.51.100.2"), BEHIND_PROXY);
    time.advance(60 * MINUTE_MS);
    for (let i = 0; i < (SHORT_PER_IP?.max ?? 0); i += 1) {
      expect(limiter.tryAcquire(from("198.51.100.2"), BEHIND_PROXY).ok).toBe(true);
    }
  });

  it("release devolve a vez no IP e no site", () => {
    const limiter = createSaveLimiter(clock().now);
    for (let i = 0; i < 50; i += 1) {
      const turn = limiter.tryAcquire(from("203.0.113.7"), BEHIND_PROXY);
      if (!turn.ok) throw new Error(`recusado na volta ${i}`);
      turn.release();
    }
    fromManyIps(limiter, HOURLY_TOTAL?.max ?? 0);
  });

  it("sem TRUST_PROXY, o X-Forwarded-For não é lido e vale só o limite do site", () => {
    const limiter = createSaveLimiter(clock().now);
    for (let i = 0; i < (HOURLY_TOTAL?.max ?? 0); i += 1) {
      expect(limiter.tryAcquire(from("203.0.113.7"), i % 2 === 0 ? {} : { TRUST_PROXY: "0" }).ok, `volta ${i}`).toBe(
        true,
      );
    }
    expect(limiter.tryAcquire(new Headers(), {})).toEqual({ ok: false, retryAfterMs: 60 * MINUTE_MS });
  });

  it("IPv6 da mesma rede /64 conta junto", () => {
    const limiter = createSaveLimiter(clock().now);
    for (let i = 0; i < (SHORT_PER_IP?.max ?? 0); i += 1) {
      expect(limiter.tryAcquire(from(`2001:db8:aa:bb::${i + 1}`), BEHIND_PROXY).ok).toBe(true);
    }
    expect(limiter.tryAcquire(from("2001:db8:aa:bb:ffff::1"), BEHIND_PROXY).ok).toBe(false);
    expect(limiter.tryAcquire(from("2001:db8:aa:bc::1"), BEHIND_PROXY).ok).toBe(true);
  });
});
