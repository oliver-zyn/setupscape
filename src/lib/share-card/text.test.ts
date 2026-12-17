import { describe, expect, it } from "vitest";
import {
  collapseSpaces,
  ELLIPSIS,
  fitsInLines,
  fitText,
  wrapText,
  type MeasureText,
} from "./text";

/** 10 px por caractere, qualquer fonte. */
const measure: MeasureText = (text) => Array.from(text).length * 10;
const FONT = "600 40px sans-serif";

describe("collapseSpaces", () => {
  it("junta espaços, tabs e quebras e apara as pontas", () => {
    expect(collapseSpaces("  Placa \t de\n vídeo  ")).toBe("Placa de vídeo");
  });
});

describe("fitText", () => {
  it("devolve o texto inteiro quando cabe", () => {
    expect(fitText("Monitor", 70, FONT, measure)).toBe("Monitor");
  });

  it("corta com reticências o texto que não cabe, sem espaço antes delas", () => {
    expect(fitText("Placa de vídeo", 100, FONT, measure)).toBe(`Placa de${ELLIPSIS}`);
    expect(fitText("Placa de vídeo", 60, FONT, measure)).toBe(`Placa${ELLIPSIS}`);
  });

  it("o resultado sempre cabe na largura", () => {
    const text = "Gabinete torre média preto com frente de malha (lateral de vidro)";
    for (let width = 10; width <= 600; width += 7) {
      expect(measure(fitText(text, width, FONT, measure), FONT)).toBeLessThanOrEqual(width);
    }
  });

  it("conta caracteres fora do BMP como um só", () => {
    expect(fitText("😀😀😀😀", 30, FONT, measure)).toBe(`😀😀${ELLIPSIS}`);
  });

  it("devolve vazio quando nem as reticências cabem", () => {
    expect(fitText("Mouse", 5, FONT, measure)).toBe("");
  });
});

describe("fitsInLines", () => {
  it("diz se o texto cabe inteiro nas linhas, sem reticências", () => {
    expect(fitsInLines("abc def", 70, 1, FONT, measure)).toBe(true);
    expect(fitsInLines("abc def", 60, 1, FONT, measure)).toBe(false);
    expect(fitsInLines("abc def", 60, 2, FONT, measure)).toBe(true);
    expect(fitsInLines("abcdefgh", 30, 2, FONT, measure)).toBe(false);
    expect(fitsInLines("   ", 10, 1, FONT, measure)).toBe(true);
  });
});

describe("wrapText", () => {
  it("quebra nos espaços", () => {
    expect(wrapText("Teclado TKL preto com apoio", 100, 3, FONT, measure)).toEqual([
      "Teclado",
      "TKL preto",
      "com apoio",
    ]);
  });

  it("termina a última linha com reticências quando passa do limite", () => {
    expect(wrapText("Teclado TKL preto com apoio azul", 100, 2, FONT, measure)).toEqual([
      "Teclado",
      `TKL preto${ELLIPSIS}`,
    ]);
  });

  it("com uma linha só, é o mesmo que fitText", () => {
    const text = "Teclado TKL preto com apoio";
    expect(wrapText(text, 100, 1, FONT, measure)).toEqual([fitText(text, 100, FONT, measure)]);
  });

  it("corta palavra mais larga que a linha", () => {
    expect(wrapText("ABCDEFGHIJKLMNO xy", 50, 5, FONT, measure)).toEqual(["ABCDE", "FGHIJ", "KLMNO", "xy"]);
  });

  it("não põe espaço no meio da palavra cortada ao encurtar o resto", () => {
    expect(wrapText("ABCDEFGHIJKL", 50, 2, FONT, measure)).toEqual(["ABCDE", `FGHI${ELLIPSIS}`]);
  });

  it("toda linha cabe na largura e nunca passa do limite de linhas", () => {
    const text = "Monitor ULTRAWIDE CURVO de 34 polegadas no braço duplo com nome bem comprido";
    for (let width = 20; width <= 400; width += 13) {
      for (const maxLines of [1, 2, 3]) {
        const lines = wrapText(text, width, maxLines, FONT, measure);
        expect(lines.length).toBeLessThanOrEqual(maxLines);
        for (const line of lines) expect(measure(line, FONT)).toBeLessThanOrEqual(width);
      }
    }
  });

  it("texto vazio ou limite zero não dá linhas", () => {
    expect(wrapText("   ", 100, 2, FONT, measure)).toEqual([]);
    expect(wrapText("Mouse", 100, 0, FONT, measure)).toEqual([]);
  });

  it("nunca devolve linha vazia, nem com largura menor que um caractere", () => {
    expect(wrapText("abc", 5, 2, FONT, measure)).toEqual(["a"]);
    for (let width = -10; width <= 40; width += 3) {
      for (const maxLines of [1, 2, 3]) {
        const lines = wrapText("Mouse sem fio", width, maxLines, FONT, measure);
        expect(lines.length).toBeLessThanOrEqual(maxLines);
        expect(lines).not.toContain("");
      }
    }
  });
});

/** Nenhum surrogate solto: o texto não corta um emoji ao meio. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe("fitText: casos de borda", () => {
  it("texto vazio ou só com espaços vira vazio", () => {
    expect(fitText("", 100, FONT, measure)).toBe("");
    expect(fitText(" \t\n ", 100, FONT, measure)).toBe("");
  });

  it("largura zero ou negativa devolve vazio, sem travar", () => {
    expect(fitText("Mouse", 0, FONT, measure)).toBe("");
    expect(fitText("Mouse", -50, FONT, measure)).toBe("");
  });

  it("texto exatamente da largura sai inteiro", () => {
    expect(fitText("Mouse", 50, FONT, measure)).toBe("Mouse");
  });

  it("cabe só a reticência: devolve só ela", () => {
    expect(fitText("Mouse", 10, FONT, measure)).toBe(ELLIPSIS);
  });

  it("mantém acentos e ç e conta cada letra acentuada como uma", () => {
    expect(fitText("Ação Memória", 120, FONT, measure)).toBe("Ação Memória");
    expect(fitText("Ação Memória", 60, FONT, measure)).toBe(`Ação${ELLIPSIS}`);
  });

  it("nunca corta um emoji ao meio", () => {
    for (let width = 0; width <= 80; width += 5) {
      expect(fitText("🎮🎧🖱️⌨️ setup", width, FONT, measure)).not.toMatch(LONE_SURROGATE);
    }
  });
});

describe("wrapText: casos de borda", () => {
  it("texto vazio não dá linhas", () => {
    expect(wrapText("", 100, 2, FONT, measure)).toEqual([]);
    expect(wrapText("\n\t", 100, 2, FONT, measure)).toEqual([]);
  });

  it("máximo de uma linha: uma linha só, com reticências, para palavra maior que a largura", () => {
    expect(wrapText("ABCDEFGHIJ", 50, 1, FONT, measure)).toEqual([`ABCD${ELLIPSIS}`]);
  });

  it("com uma linha só, é o mesmo que fitText em qualquer largura (sem linha vazia)", () => {
    const text = "Gabinete torre média preto com frente de malha";
    for (let width = 0; width <= 500; width += 11) {
      const fitted = fitText(text, width, FONT, measure);
      expect(wrapText(text, width, 1, FONT, measure)).toEqual(fitted === "" ? [] : [fitted]);
    }
  });

  it("largura zero ou negativa termina e respeita o máximo de linhas", () => {
    for (const width of [0, -1, -100]) {
      for (const maxLines of [1, 2, 3]) {
        expect(wrapText("Mouse preto leve", width, maxLines, FONT, measure).length).toBeLessThanOrEqual(
          maxLines,
        );
      }
    }
  });

  it("não devolve linha vazia nem com espaço nas pontas", () => {
    const text = "Placa  de   vídeo PRETA-COM-TRÊS-VENTOINHAS 3x";
    for (let width = 10; width <= 300; width += 9) {
      for (const maxLines of [1, 2, 3, 4]) {
        for (const line of wrapText(text, width, maxLines, FONT, measure)) {
          expect(line.trim()).not.toBe("");
          expect(line).toBe(line.trim());
        }
      }
    }
  });

  it("mantém acentos, ç e emoji ao quebrar, sem cortar emoji ao meio", () => {
    expect(wrapText("Teclado mecânico ação", 80, 3, FONT, measure)).toEqual([
      "Teclado",
      "mecânico",
      "ação",
    ]);
    for (let width = 10; width <= 60; width += 10) {
      for (const line of wrapText("🎮🎮🎮🎮🎮🎮🎮 👍🏽", width, 2, FONT, measure)) {
        expect(line).not.toMatch(LONE_SURROGATE);
      }
    }
  });

  it("todo o texto aparece, na ordem, quando cabe no máximo de linhas", () => {
    const text = "Teclado TKL preto com apoio azul";
    const lines = wrapText(text, 100, 10, FONT, measure);
    expect(lines.join(" ")).toBe(text);
  });
});

describe("wrapText: nunca linha vazia, em qualquer largura", () => {
  /** Letras de 10 px e reticências de 25 px: há larguras em que a letra cabe e a "…" não. */
  const wideEllipsis: MeasureText = (text) =>
    Array.from(text).reduce((sum, char) => sum + (char === ELLIPSIS ? 25 : 10), 0);
  /** Larguras variadas por letra, reticências de 6 px (mais estreitas que a maioria das letras). */
  const variable: MeasureText = (text) =>
    Array.from(text).reduce((sum, char) => {
      if (char === ELLIPSIS) return sum + 6;
      if (char === " ") return sum + 4;
      if (/[MW@]/.test(char)) return sum + 16;
      if (/[il.,]/.test(char)) return sum + 4;
      return sum + 9;
    }, 0);
  const MEASURES: [string, MeasureText][] = [
    ["uniforme", measure],
    ["reticências largas", wideEllipsis],
    ["larguras variadas", variable],
  ];
  const TEXTS = [
    "Mouse",
    "Mouse sem fio",
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "a b c d e f g h",
    "  Placa \t de \n vídeo  ",
    "GABINETE TORRE MÉDIA COM RGB E LATERAL",
    "WWWW iiii MMMM llll",
    "Teclado mecânico ação ç",
    "🎮🎮🎮 👍🏽 setup",
    "x",
  ];

  it.each(MEASURES)("com medida %s: sem linha vazia ou só de espaço, sem passar do máximo", (_, measureFn) => {
    for (const text of TEXTS) {
      for (let width = -5; width <= 260; width += 1) {
        for (const maxLines of [0, 1, 2, 3, 5]) {
          const lines = wrapText(text, width, maxLines, FONT, measureFn);
          expect(lines.length).toBeLessThanOrEqual(maxLines);
          for (const line of lines) {
            expect(line.trim(), `${JSON.stringify(text)} largura ${width} linhas ${maxLines}`).not.toBe("");
            expect(line).toBe(line.trim());
            expect(line).not.toMatch(LONE_SURROGATE);
          }
        }
      }
    }
  });

  it("largura que cabe a letra mas não a \"…\": corta sem reticências e sem linha vazia", () => {
    expect(wrapText("abcdef", 15, 2, FONT, wideEllipsis)).toEqual(["a"]);
    expect(wrapText("abcdef", 15, 1, FONT, wideEllipsis)).toEqual([]);
    expect(wrapText("ab", 15, 2, FONT, wideEllipsis)).toEqual(["a", "b"]);
    expect(wrapText("Mouse sem fio", 24, 3, FONT, wideEllipsis)).toEqual(["Mo", "us"]);
  });

  it("largura menor que qualquer letra: no máximo uma letra por linha, nunca vazia", () => {
    for (const width of [-5, 0, 1, 5, 9]) {
      for (const maxLines of [1, 2, 3]) {
        const lines = wrapText("Mouse sem fio", width, maxLines, FONT, wideEllipsis);
        expect(lines.length).toBeLessThanOrEqual(maxLines);
        for (const line of lines) expect(Array.from(line)).toHaveLength(1);
      }
    }
  });

  it("com largura para a \"…\" e para a maior letra, toda linha cabe", () => {
    for (const [, measureFn] of MEASURES) {
      for (const text of TEXTS) {
        for (let width = 25; width <= 260; width += 1) {
          for (const maxLines of [1, 2, 3]) {
            for (const line of wrapText(text, width, maxLines, FONT, measureFn)) {
              expect(measureFn(line, FONT)).toBeLessThanOrEqual(width);
            }
          }
        }
      }
    }
  });

  it("quando corta, a última linha termina em \"…\" se ela couber", () => {
    for (const [, measureFn] of MEASURES) {
      for (let width = 25; width <= 120; width += 1) {
        const lines = wrapText("Teclado TKL preto com apoio de pulso azul", width, 2, FONT, measureFn);
        expect(lines).toHaveLength(2);
        expect(lines[1]?.endsWith(ELLIPSIS)).toBe(true);
      }
    }
  });
});
