import { describe, expect, it } from "vitest";
import { SCALE_MAX, SCALE_MIN } from "../models/contract";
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

describe("params_3d.escala", () => {
  const lamp = (x: number) =>
    CatalogFileSchema.safeParse({ produtos: [{ ...LAMP, params_3d: { escala: { x } } }] }).success;

  it("aceita a mesma faixa que o site aplica", () => {
    expect(lamp(SCALE_MIN)).toBe(true);
    expect(lamp(SCALE_MAX)).toBe(true);
  });

  it("recusa escala fora da faixa do site", () => {
    expect(lamp(SCALE_MIN - 0.01)).toBe(false);
    expect(lamp(SCALE_MAX + 0.01)).toBe(false);
  });

  const scaled = (escala: Record<string, number>) =>
    CatalogFileSchema.safeParse({ produtos: [{ ...LAMP, params_3d: { escala } }] }).success;
  const overridden = (escala: Record<string, number>) =>
    OverridesFileSchema.safeParse({ overrides: { [ID]: { params_3d: { escala } } } }).success;

  it.each(["x", "y", "z"])("eixo %s: aceita exatamente 0,25 e 4", (axis) => {
    expect(scaled({ [axis]: 0.25 })).toBe(true);
    expect(scaled({ [axis]: 4 })).toBe(true);
    expect(overridden({ [axis]: 0.25 })).toBe(true);
    expect(overridden({ [axis]: 4 })).toBe(true);
  });

  it.each(["x", "y", "z"])("eixo %s: recusa 0,2499 e 4,0001, também no overrides.json", (axis) => {
    expect(scaled({ [axis]: 0.2499 })).toBe(false);
    expect(scaled({ [axis]: 4.0001 })).toBe(false);
    expect(overridden({ [axis]: 0.2499 })).toBe(false);
    expect(overridden({ [axis]: 4.0001 })).toBe(false);
  });

  it("um eixo fora da faixa recusa a peça mesmo com os outros dentro", () => {
    expect(scaled({ x: 1, y: 4, z: 0.25 })).toBe(true);
    expect(scaled({ x: 1, y: 4.0001, z: 0.25 })).toBe(false);
  });
});
