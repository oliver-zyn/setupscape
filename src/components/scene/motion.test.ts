import { describe, expect, it } from "vitest";
import { QUALITY_PREFERENCES, type QualityLevel } from "@/lib/scene/quality";
import { easeInOut, shouldAnimateSceneChange, springStep } from "./motion";

function samples(curve: (progress: number) => number, count = 200): number[] {
  return Array.from({ length: count + 1 }, (_, index) => curve(index / count));
}

describe("springStep", () => {
  it("sai de 0 e termina exatamente em 1, também depois do fim", () => {
    expect(springStep(-0.5)).toBe(0);
    expect(springStep(0)).toBe(0);
    expect(springStep(1)).toBe(1);
    expect(springStep(3)).toBe(1);
  });

  it("passa um pouco do alvo, sem pico exagerado", () => {
    const peak = Math.max(...samples(springStep));
    expect(peak).toBeGreaterThan(1.05);
    expect(peak).toBeLessThanOrEqual(1.2);
  });

  it("nunca fica abaixo de 0 e sai devagar, parada", () => {
    const values = samples(springStep);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(springStep(0.01)).toBeLessThan(0.01);
  });

  it("já assentou perto do fim: o corte para 1 no último quadro não aparece", () => {
    for (const progress of [0.85, 0.9, 0.95, 0.99]) {
      expect(Math.abs(springStep(progress) - 1)).toBeLessThan(0.01);
    }
  });
});

describe("easeInOut", () => {
  it("vai de 0 a 1 sempre avançando, com o meio na metade", () => {
    const values = samples(easeInOut, 20);
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]).toBeGreaterThan(values[index - 1] ?? 1);
    }
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 9);
    expect(easeInOut(1)).toBe(1);
  });

  it("fica entre 0 e 1 fora do intervalo", () => {
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(2)).toBe(1);
  });
});

describe("shouldAnimateSceneChange", () => {
  const levels = QUALITY_PREFERENCES.filter(
    (preference): preference is QualityLevel => preference !== "auto",
  );

  it("anima a edição de quem usa no alto e no médio", () => {
    for (const quality of ["high", "medium"] as const) {
      expect(shouldAnimateSceneChange({ sceneChanged: true, reducedMotion: false, quality })).toBe(
        true,
      );
    }
  });

  it("não anima peça que só chegou do catálogo (montagem inicial, setup salvo, link)", () => {
    for (const quality of levels) {
      expect(shouldAnimateSceneChange({ sceneChanged: false, reducedMotion: false, quality })).toBe(
        false,
      );
    }
  });

  it("com menos movimento pedido pelo sistema, troca direto em qualquer nível", () => {
    for (const quality of levels) {
      expect(shouldAnimateSceneChange({ sceneChanged: true, reducedMotion: true, quality })).toBe(
        false,
      );
    }
  });

  it("na qualidade baixa, troca direto", () => {
    expect(
      shouldAnimateSceneChange({ sceneChanged: true, reducedMotion: false, quality: "low" }),
    ).toBe(false);
  });

  it("todas as combinações: só anima a edição, sem menos movimento e fora do baixo", () => {
    expect([...levels].sort()).toEqual(["high", "low", "medium"]);
    const table = levels.flatMap((quality) =>
      [true, false].flatMap((sceneChanged) =>
        [true, false].map((reducedMotion) => ({
          combination: `${quality} cena ${sceneChanged ? "mudada" : "igual"}${reducedMotion ? " menos movimento" : ""}`,
          animates: shouldAnimateSceneChange({ sceneChanged, reducedMotion, quality }),
        })),
      ),
    );
    expect(table.filter((row) => row.animates).map((row) => row.combination).sort()).toEqual([
      "high cena mudada",
      "medium cena mudada",
    ]);
    expect(table).toHaveLength(levels.length * 4);
  });
});
