import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BREAKPOINTS, MEDIA } from "@/lib/ui/breakpoints";

const GLOBALS = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");
const SRC = fileURLToPath(new URL("../../", import.meta.url));

/** Todas as folhas de estilo do site: o globals.css e os módulos. */
function stylesheets(): { file: string; css: string }[] {
  return readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".css"))
    .map((file) => ({ file, css: readFileSync(`${SRC}/${file}`, "utf8") }));
}

/** As condições de largura das media queries de uma folha. */
function widthQueries(css: string): string[] {
  return [...css.matchAll(/@media\s+([^{]*width[^{]*?)\s*\{/g)].map(([, query]) => query?.trim() ?? "");
}

/** Corpo da media query no CSS (só o primeiro bloco de dentro). */
function mediaBody(query: string): string {
  const start = GLOBALS.indexOf(`@media ${query} {`);
  return start === -1 ? "" : GLOBALS.slice(start, GLOBALS.indexOf("}", start));
}

describe("pontos de quebra", () => {
  it("gaveta e mesa dividem a largura no mesmo número, sem buraco nem sobreposição", () => {
    expect(MEDIA.drawer).toBe(`(width < ${BREAKPOINTS.desk}px)`);
    expect(MEDIA.desk).toBe(`(width >= ${BREAKPOINTS.desk}px)`);
    expect(MEDIA.sheet).toBe(`(width < ${BREAKPOINTS.sheet}px)`);
    expect(MEDIA.floating).toBe(`(width >= ${BREAKPOINTS.sheet}px)`);
    expect(BREAKPOINTS.desk).toBeGreaterThan(BREAKPOINTS.sheet);
    expect(BREAKPOINTS.wide).toBeGreaterThan(BREAKPOINTS.desk);
  });

  it("as media queries saem com os números da direção", () => {
    expect(MEDIA).toEqual({
      sheet: "(width < 720px)",
      floating: "(width >= 720px)",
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

  /*
   * O JavaScript (`useMediaQuery(MEDIA.drawer)`, a medida da casca) e o CSS
   * precisam trocar de gaveta para painéis na mesma largura: se um usasse
   * `max-width: 899.98px` e o outro `width < 900px`, uma janela no limite
   * ficaria com a câmera num modo e a interface no outro.
   */
  it("todas as folhas trocam de modo nas mesmas media queries do JavaScript", () => {
    const sheets = stylesheets();
    expect(sheets.length).toBeGreaterThan(10);
    const allowed = new Set<string>(Object.values(MEDIA));
    const strays = sheets.flatMap(({ file, css }) =>
      widthQueries(css)
        .filter((query) => !allowed.has(query))
        .map((query) => `${file}: ${query}`),
    );
    expect(strays).toEqual([]);
    expect(sheets.some(({ css }) => widthQueries(css).includes(MEDIA.drawer))).toBe(true);
    expect(sheets.some(({ css }) => widthQueries(css).includes(MEDIA.desk))).toBe(true);
  });
});
