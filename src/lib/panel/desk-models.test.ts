import { describe, expect, it } from "vitest";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import { DESK_OPTIONS, deskOption } from "./desk-models";

describe("DESK_OPTIONS", () => {
  it("lista cada mesa do contrato uma vez, começando pela padrão", () => {
    expect(DESK_OPTIONS.map((option) => option.id).sort()).toEqual([...DESK_MODEL_IDS].sort());
    expect(DESK_OPTIONS[0]?.id).toBe("desk_120");
  });

  it("a de dois gaveteiros vem logo depois da de gaveteiro", () => {
    const ids = DESK_OPTIONS.map((option) => option.id);
    expect(ids.indexOf("desk_160_drawers")).toBe(ids.indexOf("desk_120_drawers") + 1);
  });

  it("dá nomes curtos de tipo, diferentes, e as medidas por extenso", () => {
    expect(DESK_OPTIONS.map((option) => option.label)).toEqual([
      "Reta 120",
      "Reta 140",
      "Reta 160",
      "Gaveteiro",
      "2 gaveteiros",
      "Em L",
    ]);
    expect(deskOption("desk_120_drawers").full).toBe("Com gaveteiro, 120 × 60 cm");
    expect(deskOption("desk_160_drawers").full).toBe("Com dois gaveteiros, 160 × 70 cm");
    expect(new Set(DESK_OPTIONS.map((option) => option.full)).size).toBe(DESK_OPTIONS.length);
  });
});
