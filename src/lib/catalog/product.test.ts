import { describe, expect, it } from "vitest";
import { OverridesFileSchema } from "./overrides";
import { CatalogFileSchema, SPEC_LIST_MAX, SPEC_TEXT_MAX, SpecValueSchema } from "./product";

const LAMP = {
  id: "luminaria-teste",
  categoria: "lamp",
  nome: "Luminária teste",
  marca: "Genérica",
  specs: {},
  modelo_3d_id: "lamp_desk",
  params_3d: {},
  fonte: "manual",
};
const ID = "00000000-0000-4000-8000-00000000000a";

const longText = "x".repeat(SPEC_TEXT_MAX + 1);
const longList = Array.from({ length: SPEC_LIST_MAX + 1 }, (_, i) => `item ${i}`);

describe("SpecValueSchema", () => {
  it("aceita texto e lista no limite", () => {
    expect(SpecValueSchema.safeParse("x".repeat(SPEC_TEXT_MAX)).success).toBe(true);
    expect(SpecValueSchema.safeParse(longList.slice(1)).success).toBe(true);
  });

  it.each([
    ["texto acima do limite", longText],
    ["lista com itens demais", longList],
    ["lista com item longo demais", ["ok", longText]],
  ])("recusa %s", (_, value) => {
    expect(SpecValueSchema.safeParse(value).success).toBe(false);
  });

  it("vale para manual.json e overrides.json", () => {
    const manual = (specs: unknown) =>
      CatalogFileSchema.safeParse({ produtos: [{ ...LAMP, specs }] }).success;
    expect(manual({ tipo: "articulada" })).toBe(true);
    expect(manual({ tipo: longText })).toBe(false);
    expect(manual({ cores: longList })).toBe(false);

    const override = (specs: unknown) =>
      OverridesFileSchema.safeParse({ overrides: { [ID]: { specs } } }).success;
    expect(override({ sensor: "HERO" })).toBe(true);
    expect(override({ sensor: longText })).toBe(false);
    expect(override({ conexao: longList })).toBe(false);
  });
});
