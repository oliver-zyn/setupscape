import { describe, expect, it } from "vitest";
import { deskShadowScale, FLOOR_SHADOW_SCALE } from "./contact-shadows";

describe("escala das sombras de contato", () => {
  it("a mesma medida de tampo dá sempre o mesmo array (o drei não recria os alvos de render)", () => {
    const first = deskShadowScale(1.2, 0.6);
    expect(first).toEqual([1.2, 0.6]);
    expect(deskShadowScale(1.2, 0.6)).toBe(first);
  });

  it("medida diferente dá outra escala", () => {
    expect(deskShadowScale(1.6, 0.7)).toEqual([1.6, 0.7]);
    expect(deskShadowScale(1.6, 0.7)).not.toBe(deskShadowScale(1.2, 0.6));
  });

  it("a escala do chão é uma constante do módulo", () => {
    expect(FLOOR_SHADOW_SCALE).toEqual([2.6, 1.8]);
  });
});
