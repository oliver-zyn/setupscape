import { describe, expect, it } from "vitest";
import { closesOnFocusLeave, qualityTriggerLabel } from "./quality-menu";

describe("foco saindo do menu de qualidade", () => {
  const inside = { id: "radio" } as unknown as EventTarget;
  const outside = { id: "link" } as unknown as EventTarget;
  const isInside = (target: EventTarget) => target === inside;

  it("foco para outro ponto da página fecha", () => {
    expect(closesOnFocusLeave(outside, isInside)).toBe(true);
  });

  it("foco que fica no menu (outro rádio, a engrenagem) não fecha", () => {
    expect(closesOnFocusLeave(inside, isInside)).toBe(false);
  });

  it("foco para lugar nenhum não fecha: o clique na engrenagem do Safari fecha pelo clique", () => {
    expect(closesOnFocusLeave(null, isInside)).toBe(false);
  });
});

describe("rótulo da engrenagem", () => {
  it("no automático, diz o nível escolhido", () => {
    expect(qualityTriggerLabel("auto", "medium")).toBe("Qualidade da cena: Automática, Média");
  });

  it("com um nível fixo, só ele", () => {
    expect(qualityTriggerLabel("high", "high")).toBe("Qualidade da cena: Alta");
  });

  it("depois de uma falha, diz que caiu para a Baixa", () => {
    expect(qualityTriggerLabel("high", "low")).toBe("Qualidade da cena: Alta, Baixa");
  });
});
