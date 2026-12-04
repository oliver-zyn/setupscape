import { describe, expect, it } from "vitest";
import { createEmptyScene } from "../scene/schema";
import { generateEditSecret, hashEditSecret } from "./edit-secret";
import {
  MAX_SCENE_BYTES,
  SetupValidationError,
  ownerIdOrThrow,
  parseStoredSetup,
  sceneForStorageOrThrow,
  toPublicSetup,
  validateSceneForStorage,
  type SetupRecord,
} from "./setup";

const HASH = hashEditSecret(generateEditSecret());

function storedSetup(overrides: Record<string, unknown> = {}) {
  return {
    id: "6f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
    slug: "aZ09bY18cX",
    dono_id: null,
    segredo_hash: HASH,
    cena: createEmptyScene(),
    expira_em: "2026-12-11T12:00:00.000Z",
    criado_em: "2026-12-04T12:00:00.000Z",
    atualizado_em: "2026-12-04T12:00:00.000Z",
    ...overrides,
  };
}

describe("validateSceneForStorage", () => {
  it("aceita uma cena válida e normaliza como parseScene", () => {
    const scene = { ...createEmptyScene(), quarto: { cor_parede: "#ABCDEF" } };
    const result = validateSceneForStorage(scene);
    expect(result.ok && result.scene.quarto).toEqual({
      modelo: "room_basic",
      cor_parede: "#abcdef",
    });
  });

  it("recusa cena acima do limite antes de validar", () => {
    const big = { ...createEmptyScene(), sobra: "x".repeat(MAX_SCENE_BYTES) };
    const result = validateSceneForStorage(big);
    expect(result).toEqual({
      ok: false,
      error: expect.stringMatching(/^a cena tem \d+ bytes; o máximo é 16384$/),
    });
  });

  it("o limite é inclusivo: 16384 bytes passam para a validação, 16385 não", () => {
    const base = JSON.stringify({ ...createEmptyScene(), sobra: "" });
    const padding = (bytes: number) => "x".repeat(bytes - new TextEncoder().encode(base).length);
    const atLimit = { ...createEmptyScene(), sobra: padding(MAX_SCENE_BYTES) };
    const overLimit = { ...createEmptyScene(), sobra: padding(MAX_SCENE_BYTES + 1) };
    expect(new TextEncoder().encode(JSON.stringify(atLimit)).length).toBe(MAX_SCENE_BYTES);

    const accepted = validateSceneForStorage(atLimit);
    expect(accepted.ok).toBe(false);
    expect(!accepted.ok && accepted.error).toMatch(/chave desconhecida: "sobra"/);
    expect(validateSceneForStorage(overLimit)).toMatchObject({
      ok: false,
      error: "a cena tem 16385 bytes; o máximo é 16384",
    });
  });

  it("uma cena válida cheia fica bem abaixo do limite", () => {
    const longId = "a".repeat(64);
    const full = {
      ...createEmptyScene(),
      itens: [
        {
          slot: "pc",
          produto_id: longId,
          config: {
            cpu: longId,
            gpu: longId,
            ram: longId,
            armazenamento: [longId, longId, longId, longId],
            fonte: longId,
            cor: "#ffffff",
          },
        },
        { slot: "monitor", produto_id: longId, quantidade: 2 },
        { slot: "teclado", produto_id: longId, cor: "#ffffff" },
        { slot: "mouse", produto_id: longId, cor: "#ffffff" },
        { slot: "cadeira", produto_id: longId, cor: "#ffffff" },
        { slot: "extra", produto_id: longId, cor: "#ffffff" },
        { slot: "extra", produto_id: longId, cor: "#ffffff" },
        { slot: "extra", produto_id: longId, cor: "#ffffff" },
      ],
    };
    const result = validateSceneForStorage(full);
    expect(result.ok, result.ok ? "" : result.error).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(full)).length).toBeLessThan(MAX_SCENE_BYTES / 4);
  });

  it("conta bytes, não caracteres", () => {
    const accents = { ...createEmptyScene(), sobra: "é".repeat(MAX_SCENE_BYTES / 2) };
    expect(validateSceneForStorage(accents)).toMatchObject({
      ok: false,
      error: expect.stringContaining("bytes"),
    });
  });

  it("recusa cena que não vira JSON", () => {
    const cyclic: Record<string, unknown> = { ...createEmptyScene() };
    cyclic.eu = cyclic;
    expect(validateSceneForStorage(cyclic)).toEqual({
      ok: false,
      error: "a cena não pode ser convertida em JSON",
    });
  });

  it("recusa cena fora do schema com o erro de parseScene", () => {
    expect(validateSceneForStorage({ versao: 2 })).toMatchObject({ ok: false });
    expect(validateSceneForStorage(undefined)).toMatchObject({ ok: false });
  });

  it("sceneForStorageOrThrow lança SetupValidationError", () => {
    expect(() => sceneForStorageOrThrow({ versao: 2 })).toThrow(SetupValidationError);
    expect(sceneForStorageOrThrow(createEmptyScene())).toEqual(createEmptyScene());
  });
});

describe("ownerIdOrThrow", () => {
  it("aceita ids sem espaço de até 128 caracteres", () => {
    expect(ownerIdOrThrow("usuario-1")).toBe("usuario-1");
    expect(ownerIdOrThrow("a".repeat(128))).toHaveLength(128);
  });

  it.each([[""], [" "], ["com espaço"], ["a".repeat(129)], [null], [42]])("recusa %j", (value) => {
    expect(() => ownerIdOrThrow(value)).toThrow(SetupValidationError);
  });
});

describe("parseStoredSetup", () => {
  it("aceita um registro sem dono, com expiração e hash do segredo", () => {
    const result = parseStoredSetup(storedSetup());
    expect(result.ok && result.setup.segredo_hash).toBe(HASH);
  });

  it("aceita um registro sem dono já sem hash (vale só para quem tinha o segredo)", () => {
    expect(parseStoredSetup(storedSetup({ segredo_hash: null })).ok).toBe(true);
  });

  it("aceita um registro com dono, sem expiração nem hash", () => {
    const result = parseStoredSetup(
      storedSetup({ dono_id: "usuario-1", expira_em: null, segredo_hash: null }),
    );
    expect(result.ok && result.setup.dono_id).toBe("usuario-1");
  });

  it("valida a cena com parseScene", () => {
    const result = parseStoredSetup(storedSetup({ cena: { versao: 1 } }));
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/^cena: /) });
  });

  it.each([
    ["slug inválido", { slug: "curto" }],
    ["id que não é UUID", { id: "1" }],
    ["data fora do ISO", { criado_em: "04/12/2026" }],
    ["campo desconhecido", { preco: 10 }],
    ["segredo em texto aberto no lugar do hash", { segredo_hash: generateEditSecret() }],
    ["hash em maiúsculas", { segredo_hash: HASH.toUpperCase() }],
    ["segredo_hash ausente", { segredo_hash: undefined }],
  ])("recusa %s", (_, overrides) => {
    expect(parseStoredSetup(storedSetup(overrides)).ok).toBe(false);
  });

  it.each([
    ["com dono e com expiração", { dono_id: "usuario-1", segredo_hash: null }, "expira_em"],
    ["sem dono e sem expiração", { expira_em: null }, "expira_em"],
    ["com dono e com hash", { dono_id: "usuario-1", expira_em: null }, "segredo_hash"],
  ])("recusa registro incoerente: %s", (_, overrides, field) => {
    expect(parseStoredSetup(storedSetup(overrides))).toEqual({
      ok: false,
      error: expect.stringMatching(new RegExp(`^${field}: `)),
    });
  });
});

describe("toPublicSetup", () => {
  it("devolve só slug, cena e datas: nada de id, dono_id ou segredo_hash", () => {
    const record: SetupRecord = {
      id: "6f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
      slug: "aZ09bY18cX",
      dono_id: null,
      segredo_hash: HASH,
      cena: createEmptyScene(),
      expira_em: "2026-12-11T12:00:00.000Z",
      criado_em: "2026-12-04T12:00:00.000Z",
      atualizado_em: "2026-12-04T12:00:00.000Z",
    };
    const projected = toPublicSetup(record);
    expect(Object.keys(projected).sort()).toEqual([
      "atualizado_em",
      "cena",
      "criado_em",
      "expira_em",
      "slug",
    ]);
    expect(projected).toEqual({
      slug: record.slug,
      cena: record.cena,
      expira_em: record.expira_em,
      criado_em: record.criado_em,
      atualizado_em: record.atualizado_em,
    });
  });
});
