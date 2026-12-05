import { describe, expect, it } from "vitest";
import { listTarget } from "./list-keys";

describe("listTarget", () => {
  it("do campo (-1), a seta para baixo entra no primeiro item", () => {
    expect(listTarget("ArrowDown", -1, 5)).toBe(0);
  });

  it("desce e sobe um item por vez, sem dar a volta no fim", () => {
    expect(listTarget("ArrowDown", 2, 5)).toBe(3);
    expect(listTarget("ArrowDown", 4, 5)).toBe(4);
    expect(listTarget("ArrowUp", 3, 5)).toBe(2);
  });

  it("a seta para cima no primeiro item volta para antes dele (o campo)", () => {
    expect(listTarget("ArrowUp", 0, 5)).toBe(-1);
    expect(listTarget("ArrowUp", -1, 5)).toBe(-1);
  });

  it("Home e End vão ao primeiro e ao último", () => {
    expect(listTarget("Home", 3, 5)).toBe(0);
    expect(listTarget("End", 0, 5)).toBe(4);
  });

  it("outras teclas e lista vazia não movem o foco", () => {
    expect(listTarget("Enter", 1, 5)).toBeNull();
    expect(listTarget("ArrowRight", 1, 5)).toBeNull();
    expect(listTarget("ArrowDown", -1, 0)).toBeNull();
  });
});
