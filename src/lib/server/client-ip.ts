import { isIP } from "node:net";

export interface RequestHeaders {
  get(name: string): string | null;
}

/** `TRUST_PROXY`: quantos proxies ficam na frente do app (1 atrás de um proxy reverso, 0 sem proxy); null se falta. */
export function parseTrustProxy(value: string | undefined): number | null {
  const text = value?.trim() ?? "";
  return /^\d+$/.test(text) ? Number(text) : null;
}

/** Os proxies em que o `X-Forwarded-For` confia; ausente ou inválido conta como 0, e o cabeçalho não é lido. */
export function trustedProxyHops(value: string | undefined): number {
  return parseTrustProxy(value) ?? 0;
}

/**
 * O IP de quem pede, pelo `X-Forwarded-For`, ou null sem proxy confiável ou com um valor ilegível. Cada proxy
 * acrescenta à direita o endereço de quem falou com ele, então o cliente é o `hops`-ésimo da direita para a
 * esquerda; o que vem antes dele o próprio cliente escolhe. O Next só preenche o cabeçalho quando ele não vem.
 */
export function clientIp(headers: RequestHeaders, hops: number): string | null {
  if (hops <= 0) return null;
  const chain = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (chain.length === 0) return null;
  return normalizeIp(chain[Math.max(0, chain.length - hops)] ?? "");
}

/**
 * A chave do limite por IP: o IPv4 inteiro ou a rede /64 do IPv6, que costuma ser de uma pessoa só (trocar de
 * endereço dentro dela não escapa do limite).
 */
export function ipLimitKey(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  return `${expandIpv6(ip).slice(0, 4).join(":")}::/64`;
}

/** Tira colchetes, porta e zona, e converte o IPv4 mapeado em IPv6; null se não sobra um IP. */
function normalizeIp(entry: string): string | null {
  let ip = entry;
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (bracketed?.[1]) ip = bracketed[1];
  else if (/^[\d.]+:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"));
  ip = ip.replace(/%.*$/, "").toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped?.[1]) ip = mapped[1];
  return isIP(ip) === 0 ? null : ip;
}

/** Os 8 grupos de um IPv6 válido, sem a abreviação `::` (e com o IPv4 do fim em dois grupos). */
function expandIpv6(ip: string): string[] {
  const withoutV4 = ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => {
    const hex = (high: string, low: string) => ((Number(high) << 8) | Number(low)).toString(16);
    return `${hex(a, b)}:${hex(c, d)}`;
  });
  const [head = "", tail] = withoutV4.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array.from({ length: missing }, () => "0"), ...right].map((group) =>
    group.replace(/^0+(?=.)/, ""),
  );
}
