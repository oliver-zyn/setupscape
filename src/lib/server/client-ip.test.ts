import { describe, expect, it } from "vitest";
import { clientIp, ipLimitKey, parseTrustProxy, trustedProxyHops } from "./client-ip";

const forwarded = (value: string) => new Headers({ "x-forwarded-for": value });

describe("parseTrustProxy", () => {
  it.each([
    [undefined, null],
    ["", null],
    [" ", null],
    ["0", 0],
    ["1", 1],
    [" 2 ", 2],
    ["-1", null],
    ["1.5", null],
    ["0x1", null],
    ["true", null],
  ])("%j: %j", (value, hops) => {
    expect(parseTrustProxy(value)).toBe(hops);
  });
});

describe("trustedProxyHops", () => {
  it.each([
    [undefined, 0],
    ["", 0],
    ["0", 0],
    ["1", 1],
    [" 2 ", 2],
    ["-1", 0],
    ["1.5", 0],
    ["true", 0],
    ["sim", 0],
  ])("%j: %i", (value, hops) => {
    expect(trustedProxyHops(value)).toBe(hops);
  });
});

describe("clientIp", () => {
  it("sem proxy confiável, não lê o X-Forwarded-For", () => {
    expect(clientIp(forwarded("203.0.113.7"), 0)).toBeNull();
  });

  it("atrás de um proxy: o último endereço, que o proxy acrescentou", () => {
    expect(clientIp(forwarded("203.0.113.7"), 1)).toBe("203.0.113.7");
    expect(clientIp(forwarded("10.0.0.1, 203.0.113.7"), 1)).toBe("203.0.113.7");
  });

  it("atrás de dois proxies: o penúltimo", () => {
    expect(clientIp(forwarded("10.0.0.1, 203.0.113.7, 172.18.0.2"), 2)).toBe("203.0.113.7");
  });

  it("mais proxies que endereços: o primeiro", () => {
    expect(clientIp(forwarded("203.0.113.7"), 3)).toBe("203.0.113.7");
  });

  it("sem cabeçalho ou com ele vazio: null", () => {
    expect(clientIp(new Headers(), 1)).toBeNull();
    expect(clientIp(forwarded(" , "), 1)).toBeNull();
  });

  it.each([
    ["203.0.113.7:51234", "203.0.113.7"],
    ["[2001:db8::1]:443", "2001:db8::1"],
    ["[2001:db8::1]", "2001:db8::1"],
    ["fe80::1%eth0", "fe80::1"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:DB8::1", "2001:db8::1"],
  ])("normaliza %j", (value, ip) => {
    expect(clientIp(forwarded(value), 1)).toBe(ip);
  });

  it.each(["desconhecido", "203.0.113", "<script>", "999.1.1.1", "unknown"])("valor ilegível (%j): null", (value) => {
    expect(clientIp(forwarded(value), 1)).toBeNull();
  });
});

describe("ipLimitKey", () => {
  it("IPv4: o endereço inteiro", () => {
    expect(ipLimitKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("IPv6: a rede /64, a mesma para todo endereço dentro dela", () => {
    const key = ipLimitKey("2001:db8:aa:bb:1:2:3:4");
    expect(key).toBe("2001:db8:aa:bb::/64");
    expect(ipLimitKey("2001:db8:aa:bb::9")).toBe(key);
    expect(ipLimitKey("2001:0db8:00aa:00bb:ffff::")).toBe(key);
    expect(ipLimitKey("2001:db8:aa:bc::1")).not.toBe(key);
  });

  it("IPv6 abreviado no começo e com IPv4 no fim", () => {
    expect(ipLimitKey("::1")).toBe("0:0:0:0::/64");
    expect(ipLimitKey("64:ff9b::203.0.113.7")).toBe("64:ff9b:0:0::/64");
  });
});
