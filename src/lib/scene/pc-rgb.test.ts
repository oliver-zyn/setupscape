import { describe, expect, it } from "vitest";
import { DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import { pcRgbColor } from "./pc-rgb";
import { createEmptyScene, type Scene } from "./schema";

function withPc(config: Extract<Scene["itens"][number], { slot: "pc" }>["config"], ambiente?: Scene["ambiente"]): Scene {
  return {
    ...createEmptyScene(),
    ...(ambiente ? { ambiente } : {}),
    itens: [{ slot: "pc", produto_id: "gabinete", config }],
  };
}

describe("pcRgbColor", () => {
  it("sem PC ou sem escolha, nenhuma cor: o azul padrão de sempre", () => {
    expect(pcRgbColor(createEmptyScene())).toBeNull();
    expect(pcRgbColor(withPc({ cor: "#ffffff" }, { cor: "#ff3d3d", intensidade: 1 }))).toBeNull();
  });

  it("a cor escolhida, com ou sem luz do quarto", () => {
    expect(pcRgbColor(withPc({ rgb: "#33d17a" }))).toBe("#33d17a");
    expect(pcRgbColor(withPc({ rgb: "#33d17a" }, { cor: "#ff3d3d", intensidade: 1 }))).toBe("#33d17a");
  });

  it("\"ambiente\" segue a cor da luz do quarto; sem ela, o roxo padrão da luz do quarto", () => {
    expect(pcRgbColor(withPc({ rgb: "ambiente" }, { cor: "#ff3d3d", intensidade: 0.4 }))).toBe("#ff3d3d");
    expect(pcRgbColor(withPc({ rgb: "ambiente" }))).toBe(DEFAULT_ROOM_LIGHT_COLOR);
  });
});
