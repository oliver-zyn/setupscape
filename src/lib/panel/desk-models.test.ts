import { describe, expect, it } from "vitest";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import { DESK_OPTIONS } from "./desk-models";

describe("DESK_OPTIONS", () => {
  it("lista cada mesa do contrato uma vez, começando pela padrão", () => {
    expect(DESK_OPTIONS.map((option) => option.id).sort()).toEqual([...DESK_MODEL_IDS].sort());
    expect(DESK_OPTIONS[0]?.id).toBe("desk_120");
  });

  it("dá nomes claros e diferentes", () => {
    expect(DESK_OPTIONS.map((option) => option.label)).toEqual([
      "120 × 60 cm",
      "140 × 70 cm",
      "160 × 70 cm",
      "120 × 60 cm com gaveteiro",
      "Em L (160 cm, braço à esquerda)",
    ]);
  });
});
