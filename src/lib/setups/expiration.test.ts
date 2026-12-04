import { describe, expect, it } from "vitest";
import { createEmptyScene } from "../scene/schema";
import { generateEditSecret, hashEditSecret } from "./edit-secret";
import {
  ANONYMOUS_SETUP_TTL_MS,
  claimSetup,
  computeExpiration,
  isExpired,
} from "./expiration";
import type { SetupRecord } from "./setup";

const CREATED = new Date("2026-12-04T12:00:00.000Z");
const SEVEN_DAYS_LATER = "2026-12-11T12:00:00.000Z";
const SECRET = generateEditSecret();

function at(iso: string, deltaMs = 0): Date {
  return new Date(Date.parse(iso) + deltaMs);
}

function anonymousSetup(): SetupRecord {
  return {
    id: "6f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
    slug: "aZ09bY18cX",
    dono_id: null,
    segredo_hash: hashEditSecret(SECRET),
    titulo: null,
    cena: createEmptyScene(),
    expira_em: computeExpiration(null, CREATED),
    criado_em: CREATED.toISOString(),
    atualizado_em: CREATED.toISOString(),
  };
}

describe("computeExpiration", () => {
  it("sem dono, expira exatamente 7 dias depois da criação", () => {
    expect(ANONYMOUS_SETUP_TTL_MS).toBe(604_800_000);
    expect(computeExpiration(null, CREATED)).toBe(SEVEN_DAYS_LATER);
  });

  it("com dono, não expira", () => {
    expect(computeExpiration("usuario-1", CREATED)).toBeNull();
  });

  it("conta os 7 dias em UTC, preservando os milissegundos e virando o ano", () => {
    const created = new Date("2026-12-28T23:59:59.999Z");
    expect(computeExpiration(null, created)).toBe("2027-01-04T23:59:59.999Z");
  });

  it("o que computeExpiration devolve expira exatamente 7 dias depois, nem antes nem depois", () => {
    const created = new Date("2027-03-01T08:30:15.123Z");
    const setup = { expira_em: computeExpiration(null, created) };
    const limit = created.getTime() + ANONYMOUS_SETUP_TTL_MS;
    expect(isExpired(setup, created)).toBe(false);
    expect(isExpired(setup, new Date(limit - 1))).toBe(false);
    expect(isExpired(setup, new Date(limit))).toBe(true);
    expect(isExpired(setup, new Date(limit + 1))).toBe(true);
  });
});

describe("isExpired", () => {
  const setup = { expira_em: SEVEN_DAYS_LATER };

  it("um milissegundo antes dos 7 dias ainda vale", () => {
    expect(isExpired(setup, at(SEVEN_DAYS_LATER, -1))).toBe(false);
  });

  it("expira no instante exato dos 7 dias", () => {
    expect(isExpired(setup, at(SEVEN_DAYS_LATER))).toBe(true);
  });

  it("um milissegundo depois está expirado", () => {
    expect(isExpired(setup, at(SEVEN_DAYS_LATER, 1))).toBe(true);
  });

  it("sem data de expiração nunca expira", () => {
    expect(isExpired({ expira_em: null }, new Date("2999-01-01T00:00:00.000Z"))).toBe(false);
  });

  it("data ilegível conta como expirada", () => {
    expect(isExpired({ expira_em: "amanhã" }, CREATED)).toBe(true);
  });

  it.each([[""], ["2026-13-45T00:00:00.000Z"], ["NaN"], ["   "]])(
    "data ilegível %j conta como expirada mesmo no passado distante",
    (expira_em) => {
      expect(isExpired({ expira_em }, new Date(0))).toBe(true);
    },
  );
});

describe("claimSetup", () => {
  const claim = (dono_id: string, segredo: string | null | undefined) => ({ dono_id, segredo });
  const owned = (): SetupRecord => ({
    ...anonymousSetup(),
    dono_id: "usuario-1",
    segredo_hash: null,
    expira_em: null,
  });

  it("com o segredo certo grava o dono, limpa expiração e hash e atualiza a data", () => {
    const now = at(SEVEN_DAYS_LATER, -1);
    const result = claimSetup(anonymousSetup(), claim("usuario-1", SECRET), now);
    expect(result).toEqual({
      ok: true,
      setup: {
        ...anonymousSetup(),
        dono_id: "usuario-1",
        segredo_hash: null,
        expira_em: null,
        atualizado_em: now.toISOString(),
      },
    });
    if (result.ok) {
      expect(isExpired(result.setup, new Date("2999-01-01T00:00:00.000Z"))).toBe(false);
    }
  });

  it("não altera o original", () => {
    const setup = anonymousSetup();
    claimSetup(setup, claim("usuario-1", SECRET), CREATED);
    expect(setup.dono_id).toBeNull();
    expect(setup.segredo_hash).toBe(hashEditSecret(SECRET));
    expect(setup.expira_em).toBe(SEVEN_DAYS_LATER);
  });

  it.each<[string, string | null | undefined]>([
    ["sem segredo", undefined],
    ["segredo null", null],
    ["segredo errado", generateEditSecret()],
    ["segredo malformado", "curto"],
  ])("%s é recusado", (_, segredo) => {
    expect(claimSetup(anonymousSetup(), claim("usuario-1", segredo), CREATED)).toEqual({
      ok: false,
      reason: "forbidden",
    });
  });

  it("setup sem dono e sem hash não pode ser assumido por ninguém", () => {
    const noHash = { ...anonymousSetup(), segredo_hash: null };
    expect(claimSetup(noHash, claim("usuario-1", SECRET), CREATED)).toEqual({
      ok: false,
      reason: "forbidden",
    });
  });

  it("setup expirado não pode ser assumido, nem com o segredo certo", () => {
    const result = claimSetup(anonymousSetup(), claim("usuario-1", SECRET), at(SEVEN_DAYS_LATER));
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("setup com data de expiração ilegível não pode ser assumido", () => {
    const broken = { ...anonymousSetup(), expira_em: "amanhã" };
    expect(claimSetup(broken, claim("usuario-1", SECRET), CREATED)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("setup de outro dono é recusado, mesmo com um segredo", () => {
    expect(claimSetup(owned(), claim("usuario-2", SECRET), CREATED)).toEqual({
      ok: false,
      reason: "forbidden",
    });
  });

  it("assumir de novo o próprio setup não muda nada e dispensa o segredo", () => {
    const setup = owned();
    const result = claimSetup(setup, claim("usuario-1", undefined), at(SEVEN_DAYS_LATER, 1000));
    expect(result.ok && result.setup).toBe(setup);
  });
});
