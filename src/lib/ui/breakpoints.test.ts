import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BREAKPOINTS, MEDIA } from "@/lib/ui/breakpoints";

const GLOBALS = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");

/** Corpo da media query no CSS (só o primeiro bloco de dentro). */
function mediaBody(query: string): string {
  const start = GLOBALS.indexOf(`@media ${query} {`);
  return start === -1 ? "" : GLOBALS.slice(start, GLOBALS.indexOf("}", start));
}

describe("pontos de quebra", () => {
  it("gaveta e mesa dividem a largura no mesmo número, sem buraco nem sobreposição", () => {
    expect(MEDIA.drawer).toBe(`(width < ${BREAKPOINTS.desk}px)`);
    expect(MEDIA.desk).toBe(`(width >= ${BREAKPOINTS.desk}px)`);
    expect(BREAKPOINTS.wide).toBeGreaterThan(BREAKPOINTS.desk);
  });

  it("as media queries saem com os números da direção", () => {
    expect(MEDIA).toEqual({
      drawer: "(width < 900px)",
      desk: "(width >= 900px)",
      wide: "(width >= 1600px)",
    });
  });

  it("o globals.css troca os tamanhos nas mesmas media queries", () => {
    expect(mediaBody(MEDIA.drawer)).toContain("--header-height:");
    expect(mediaBody(MEDIA.wide)).toContain("--panel-left-width:");
    expect(mediaBody(MEDIA.wide)).toContain("--panel-right-width:");
  });

  it("o globals.css não usa a sintaxe antiga de largura mínima ou máxima", () => {
    expect(GLOBALS).not.toMatch(/\((?:min|max)-width:/);
  });
});
