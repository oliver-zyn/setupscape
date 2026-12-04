import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cubicBezier, parseCubicBezier, parseDurationMs, readMotionTiming } from "./motion-tokens";

const GLOBALS = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");

/** Valor do token no primeiro `:root` do globals.css. */
function token(name: string): string {
  return new RegExp(`${name}:\\s*([^;]+);`).exec(GLOBALS)?.[1] ?? "";
}

describe("parseDurationMs", () => {
  it("lê milissegundos e segundos", () => {
    expect(parseDurationMs("320ms")).toBe(320);
    expect(parseDurationMs(" 0.32s ")).toBe(320);
    expect(parseDurationMs("0ms")).toBe(0);
    expect(parseDurationMs(".5s")).toBe(500);
  });

  it("recusa o que não é duração", () => {
    for (const value of ["", "320", "fast", "-1ms", "1px", "calc(1ms)"]) {
      expect(parseDurationMs(value), value).toBeNull();
    }
  });

  it("os tokens do globals.css se leem", () => {
    expect(parseDurationMs(token("--dur-panel"))).toBe(320);
  });
});

describe("parseCubicBezier", () => {
  it("lê as curvas do globals.css", () => {
    for (const name of ["--ease-standard", "--ease-out", "--ease-in"]) {
      const ease = parseCubicBezier(token(name));
      expect(ease, name).not.toBeNull();
      expect(ease?.(0)).toBe(0);
      expect(ease?.(1)).toBe(1);
    }
  });

  it("recusa o que não é curva, ou x fora de 0 a 1", () => {
    for (const value of ["", "ease-out", "cubic-bezier(0.1, 0.2, 0.3)", "cubic-bezier(a, 0, 1, 1)", "cubic-bezier(1.2, 0, 1, 1)"]) {
      expect(parseCubicBezier(value), value).toBeNull();
    }
  });
});

describe("cubicBezier", () => {
  it("a reta (0, 0, 1, 1) é a identidade", () => {
    const linear = cubicBezier(0, 0, 1, 1);
    for (const t of [0.1, 0.25, 0.5, 0.9]) {
      expect(linear(t)).toBeCloseTo(t, 5);
    }
  });

  it("bate com a curva amostrada por força bruta", () => {
    const [x1, y1, x2, y2] = [0.25, 0.1, 0.25, 1];
    const ease = cubicBezier(x1, y1, x2, y2);
    const at = (a: number, b: number, t: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    for (let step = 1; step < 200; step += 7) {
      const t = step / 200;
      expect(ease(at(x1, x2, t))).toBeCloseTo(at(y1, y2, t), 5);
    }
    expect(ease(0.5)).toBeCloseTo(0.8024, 3);
  });

  it("a de chegada anda rápido no começo; a de saída, no fim", () => {
    const out = parseCubicBezier(token("--ease-out"))!;
    const into = parseCubicBezier(token("--ease-in"))!;
    expect(out(0.2)).toBeGreaterThan(0.5);
    expect(into(0.2)).toBeLessThan(0.1);
    expect(into(0.9)).toBeGreaterThan(0.75);
  });

  it("sempre avança, sem voltar", () => {
    for (const name of ["--ease-standard", "--ease-out", "--ease-in"]) {
      const ease = parseCubicBezier(token(name))!;
      let previous = 0;
      for (let step = 1; step <= 100; step += 1) {
        const value = ease(step / 100);
        expect(value, `${name} em ${step}%`).toBeGreaterThanOrEqual(previous - 1e-9);
        previous = value;
      }
    }
  });

  it("fora de 0 a 1, fica presa nas pontas", () => {
    const ease = cubicBezier(0.4, 0, 1, 1);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
  });
});

describe("readMotionTiming", () => {
  const style = (values: Record<string, string>) => ({
    getPropertyValue: (name: string) => values[name] ?? "",
  });

  it("lê a duração e a curva dos tokens", () => {
    const timing = readMotionTiming(
      style({ "--dur-panel": "320ms", "--ease-out": token("--ease-out") }),
      "--dur-panel",
      "--ease-out",
    );
    expect(timing?.durationMs).toBe(320);
    expect(timing?.ease(1)).toBe(1);
  });

  it("com menos movimento (duração zero) a troca é direta", () => {
    expect(
      readMotionTiming(style({ "--dur-panel": "0ms", "--ease-out": token("--ease-out") }), "--dur-panel", "--ease-out"),
    ).toBeNull();
  });

  it("token que falta também dá troca direta", () => {
    expect(readMotionTiming(style({ "--dur-panel": "320ms" }), "--dur-panel", "--ease-out")).toBeNull();
    expect(readMotionTiming(style({}), "--dur-panel", "--ease-out")).toBeNull();
  });
});
