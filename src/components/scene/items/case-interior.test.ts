import { describe, expect, it } from "vitest";
import { caseParts, showsInterior, SIDE_PARTS, snapshotSideParts } from "./case-interior";

const HIDDEN = ["pc_case_mid_lod_interior", "part_fan_1", "part_fan_2"];

describe("showsInterior", () => {
  it("de longe, só pelo vidro e na qualidade com o interior", () => {
    expect(showsInterior({ detail: true, open: false }, { glass: true })).toBe(true);
    expect(showsInterior({ detail: true, open: false }, { glass: false })).toBe(false);
    expect(showsInterior({ detail: false, open: false }, { glass: true })).toBe(false);
  });

  it("no \"Ver por dentro\", sempre, até com a lateral fechada e na Baixa", () => {
    expect(showsInterior({ detail: false, open: true }, { glass: false })).toBe(true);
    expect(showsInterior({ detail: true, open: true }, { glass: true })).toBe(true);
  });
});

describe("caseParts", () => {
  it("sem as peças à mostra, o interior simplificado e as ventoinhas da cena continuam", () => {
    const parts = caseParts({ part_glass_panel: true, part_fan_2: false }, HIDDEN, { detailed: false, open: false });
    expect(parts).toEqual({
      part_glass_panel: true,
      pc_case_mid_lod_interior: true,
      part_fan_1: true,
      part_fan_2: false,
    });
  });

  it("com as peças à mostra, esconde o interior simplificado e as ventoinhas da cena", () => {
    const parts = caseParts({ part_glass_panel: true, part_fan_2: true }, HIDDEN, { detailed: true, open: false });
    expect(parts).toMatchObject({ part_glass_panel: true, pc_case_mid_lod_interior: false, part_fan_1: false, part_fan_2: false });
  });

  it("no \"Ver por dentro\", tira o vidro e a tampa", () => {
    const parts = caseParts({ part_glass_panel: false }, HIDDEN, { detailed: true, open: true });
    for (const side of SIDE_PARTS) expect(parts[side]).toBe(false);
  });

  it("não muda as partes recebidas", () => {
    const original = { part_glass_panel: true };
    caseParts(original, HIDDEN, { detailed: true, open: true });
    expect(original).toEqual({ part_glass_panel: true });
  });
});

describe("snapshotSideParts", () => {
  it("no \"Ver por dentro\", a captura sai com a lateral da cena; fora dele, sem nada", () => {
    const parts = { part_glass_panel: false, part_side_panel: true };
    expect(snapshotSideParts(parts, true)).toEqual({ part_glass_panel: false, part_side_panel: true });
    expect(snapshotSideParts(parts, false)).toEqual({});
  });
});
