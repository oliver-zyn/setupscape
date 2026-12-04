import { afterEach, describe, expect, it } from "vitest";
import { LOGIN_REQUEST_INTERVAL_MS, createRateLimiter, getLoginRequestLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  it("uma vez por chave a cada intervalo, contado no milissegundo", () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({ intervalMs: 60_000, now: () => now });
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
    expect(limiter.tryAcquire("a@example.com")).toBe(false);
    expect(limiter.tryAcquire("b@example.com")).toBe(true);
    now += 59_999;
    expect(limiter.tryAcquire("a@example.com")).toBe(false);
    now += 1;
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
  });

  it("release libera a chave antes do tempo", () => {
    const limiter = createRateLimiter({ intervalMs: 60_000, now: () => 0 });
    expect(limiter.tryAcquire("a")).toBe(true);
    limiter.release("a");
    expect(limiter.tryAcquire("a")).toBe(true);
  });

  it("descarta as chaves vencidas quando passa do limite, sem soltar as recentes", () => {
    let now = 0;
    const limiter = createRateLimiter({ intervalMs: 100, now: () => now, pruneAbove: 3 });
    limiter.tryAcquire("velha-1");
    limiter.tryAcquire("velha-2");
    now = 150;
    limiter.tryAcquire("nova");
    limiter.tryAcquire("mais-nova");
    expect(limiter.tryAcquire("nova")).toBe(false);
    expect(limiter.tryAcquire("velha-1")).toBe(true);
  });
});

describe("getLoginRequestLimiter", () => {
  const KEY = Symbol.for("setupscape.loginRequestLimiter");
  afterEach(() => {
    delete (globalThis as Record<symbol, unknown>)[KEY];
  });

  it("é um só por processo, com 60 s de intervalo", () => {
    expect(LOGIN_REQUEST_INTERVAL_MS).toBe(60_000);
    const limiter = getLoginRequestLimiter();
    expect(getLoginRequestLimiter()).toBe(limiter);
    expect(limiter.tryAcquire("x@example.com")).toBe(true);
    expect(getLoginRequestLimiter().tryAcquire("x@example.com")).toBe(false);
  });
});

describe("createRateLimiter: janela de 60 s", () => {
  it("tentativas recusadas não empurram a janela", () => {
    let now = 0;
    const limiter = createRateLimiter({ intervalMs: LOGIN_REQUEST_INTERVAL_MS, now: () => now });
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
    for (const at of [1, 30_000, 59_999]) {
      now = at;
      expect(limiter.tryAcquire("a@example.com")).toBe(false);
    }
    now = 60_000;
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
  });

  it("depois de liberar pelo tempo, a nova janela conta a partir do novo pedido", () => {
    let now = 0;
    const limiter = createRateLimiter({ intervalMs: 60_000, now: () => now });
    limiter.tryAcquire("a@example.com");
    now = 90_000;
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
    now = 149_999;
    expect(limiter.tryAcquire("a@example.com")).toBe(false);
    now = 150_000;
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
  });

  it("release (falha no envio) libera só aquele e-mail", () => {
    const limiter = createRateLimiter({ intervalMs: 60_000, now: () => 0 });
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
    expect(limiter.tryAcquire("b@example.com")).toBe(true);
    limiter.release("a@example.com");
    expect(limiter.tryAcquire("a@example.com")).toBe(true);
    expect(limiter.tryAcquire("a@example.com")).toBe(false);
    expect(limiter.tryAcquire("b@example.com")).toBe(false);
  });

  it("release de um e-mail que nunca pediu não muda nada", () => {
    const limiter = createRateLimiter({ intervalMs: 60_000, now: () => 0 });
    limiter.tryAcquire("a@example.com");
    limiter.release("ninguem@example.com");
    expect(limiter.tryAcquire("a@example.com")).toBe(false);
    expect(limiter.tryAcquire("ninguem@example.com")).toBe(true);
  });

  it("muitos e-mails diferentes são independentes, mesmo passando do limite de limpeza", () => {
    const limiter = createRateLimiter({ intervalMs: 60_000, now: () => 0, pruneAbove: 5 });
    const emails = Array.from({ length: 20 }, (_, i) => `pessoa${i}@example.com`);
    for (const email of emails) expect(limiter.tryAcquire(email)).toBe(true);
    for (const email of emails) expect(limiter.tryAcquire(email)).toBe(false);
  });
});
