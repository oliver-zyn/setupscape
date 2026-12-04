import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MARKER_ACCENT } from "@/components/scene/markers";
import { SYSTEM_DARK_QUERY } from "@/lib/theme/theme";

/**
 * Confere os tokens de cor do `globals.css` nos dois temas: contraste AA
 * (WCAG) dos pares principais, os dois blocos do tema escuro iguais (o do
 * sistema só dentro da media query do sistema), todo
 * token do claro com valor no escuro e toda variável usada definida. As
 * checagens rodam sobre o texto do CSS, então dá para provar que tirar uma
 * variável reprova.
 */
const SRC_DIR = fileURLToPath(new URL("../../", import.meta.url));
const GLOBALS_PATH = path.join(SRC_DIR, "app", "globals.css");
const GLOBALS = readFileSync(GLOBALS_PATH, "utf8");

const LIGHT = ":root";
const DARK = ':root[data-theme="escuro"]';
const SYSTEM_DARK = ":root:not([data-theme])";
/** Comentário do `:root` que separa os tokens do tema dos que não mudam. */
const SHARED_MARKER = "Daqui para baixo";

type Rgba = [number, number, number, number];
type Tokens = Map<string, string>;

/** Corpo do primeiro bloco `seletor { ... }` (sem blocos aninhados). */
function blockBody(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`bloco ${selector} não encontrado`);
  }
  const open = css.indexOf("{", start);
  return css.slice(open + 1, css.indexOf("}", open));
}

function declarations(body: string): Tokens {
  const withoutComments = body.replace(/\/\*[\s\S]*?\*\//g, "");
  const entries = [...withoutComments.matchAll(/([\w-]+):\s*([^;]+);/g)].map(
    ([, name, value]) => [name ?? "", (value ?? "").replace(/\s+/g, " ").trim()] as const,
  );
  return new Map(entries);
}

/** Tokens que mudam com o tema: os do `:root` antes do comentário-marco. */
function themedNames(css: string): string[] {
  const body = blockBody(css, LIGHT);
  const cut = body.indexOf(SHARED_MARKER);
  if (cut === -1) {
    throw new Error(`comentário "${SHARED_MARKER}" não encontrado no ${LIGHT}`);
  }
  return [...declarations(body.slice(0, cut)).keys()];
}

function parseColor(value: string | undefined): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value ?? "");
  if (hex?.[1]) {
    const digits = hex[1];
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)).concat(1) as Rgba;
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(value ?? "");
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)];
  }
  throw new Error(`cor não reconhecida: ${value}`);
}

/** Cor por cima de um fundo opaco, com a transparência dela. */
function over(top: Rgba, under: Rgba, alpha = top[3]): Rgba {
  return [0, 1, 2].map((i) => top[i]! * alpha + under[i]! * (1 - alpha)).concat(1) as Rgba;
}

function luminance([r, g, b]: Rgba): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** Cores de um tema: o claro mais o que o bloco do escuro troca. */
function themeColors(light: Tokens, overrides: Tokens): Record<string, Rgba> {
  const tokens = new Map([...light, ...overrides]);
  const color = (name: string) => parseColor(tokens.get(`--color-${name}`));
  const bg = color("bg");
  const glowingBg = over(color("bg-glow"), bg);
  const glass = color("glass-tint");
  const accent = color("accent");
  return {
    ...Object.fromEntries(
      [
        "surface",
        "text",
        "text-muted",
        "border-strong",
        "swatch-outline",
        "accent",
        "on-accent",
        "error",
        "success",
        "warning-bg",
      ].map((name) => [name, color(name)]),
    ),
    glowingBg,
    glassOnBg: over(glass, glowingBg),
    glassOnWhite: over(glass, [255, 255, 255, 1]),
    glassOnBlack: over(glass, [0, 0, 0, 1]),
    accentHover: over(accent, bg, 0.85),
  };
}

/** [frente, fundo, mínimo]: 4,5:1 para texto e 3:1 para contornos e foco. */
const PAIRS: [string, string, number][] = [
  ["text", "surface", 4.5],
  ["text", "glowingBg", 4.5],
  ["text", "glassOnBg", 4.5],
  ["text", "glassOnWhite", 4.5],
  ["text", "glassOnBlack", 4.5],
  ["text", "warning-bg", 4.5],
  ["text-muted", "surface", 4.5],
  ["text-muted", "glowingBg", 4.5],
  ["text-muted", "glassOnBg", 4.5],
  ["accent", "surface", 4.5],
  ["accent", "glowingBg", 4.5],
  ["accent", "glassOnBg", 4.5],
  ["on-accent", "accent", 4.5],
  ["on-accent", "accentHover", 4.5],
  ["error", "surface", 4.5],
  ["error", "glassOnBg", 4.5],
  ["success", "surface", 4.5],
  ["success", "glassOnBg", 4.5],
  ["border-strong", "surface", 3],
  ["border-strong", "glassOnBg", 3],
  ["swatch-outline", "surface", 3],
  ["swatch-outline", "glassOnBg", 3],
  ["swatch-outline", "glowingBg", 3],
];

/** Os outros CSS do site (módulos), que usam os tokens do `globals.css`. */
const OTHER_CSS_FILES = readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".css") && path.join(SRC_DIR, file) !== GLOBALS_PATH)
  .map((file) => ({ file, text: readFileSync(path.join(SRC_DIR, file), "utf8") }));
const OTHER_CSS = OTHER_CSS_FILES.map(({ text }) => text);

/** Variáveis que o TSX põe no `style` (ex.: `"--marker-accent": ...`). */
const INLINE_VARS = new Set(
  readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .flatMap((file) => [
      ...readFileSync(path.join(SRC_DIR, file), "utf8").matchAll(/["'](--[\w-]+)["']\s*:/g),
    ])
    .map(([, name]) => name ?? ""),
);

function definedNames(css: string): string[] {
  return [...css.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name ?? "");
}

function usedNames(css: string): string[] {
  return [...css.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name ?? "");
}

/**
 * O bloco do escuro do sistema aparece uma vez só, logo dentro da media query
 * do sistema; fora dela, o site ficaria escuro para todo mundo sem escolha.
 */
function systemDarkInsideMedia(css: string): boolean {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const nested = new RegExp(`@media ${escape(SYSTEM_DARK_QUERY)} \\{\\s*${escape(SYSTEM_DARK)} \\{`);
  return nested.test(css) && css.split(`${SYSTEM_DARK} {`).length === 2;
}

/** Tudo o que está errado nos tokens de um `globals.css`; vazio se nada. */
function problems(globals: string): string[] {
  const found: string[] = [];
  let light: Tokens;
  let dark: Tokens;
  let systemDark: Tokens;
  let themed: string[];
  try {
    light = declarations(blockBody(globals, LIGHT));
    dark = declarations(blockBody(globals, DARK));
    systemDark = declarations(blockBody(globals, SYSTEM_DARK));
    themed = themedNames(globals);
  } catch (error) {
    return [String(error)];
  }

  if (light.get("color-scheme") !== "light") found.push("claro sem color-scheme: light");
  if (dark.get("color-scheme") !== "dark") found.push("escuro sem color-scheme: dark");
  if (!systemDarkInsideMedia(globals)) {
    found.push("o escuro do sistema está fora da media query do sistema");
  }
  if (JSON.stringify([...systemDark]) !== JSON.stringify([...dark])) {
    found.push("os dois blocos do escuro diferem");
  }
  for (const name of dark.keys()) {
    if (!light.has(name)) found.push(`${name} só existe no escuro`);
  }
  for (const name of themed) {
    if (!dark.has(name)) found.push(`${name} não tem valor no escuro`);
  }

  for (const [theme, overrides] of [
    ["claro", new Map()],
    ["escuro", dark],
  ] as const) {
    let colors: Record<string, Rgba>;
    try {
      colors = themeColors(light, overrides);
    } catch (error) {
      found.push(`${theme}: ${String(error)}`);
      continue;
    }
    for (const [fg, bg, minimum] of PAIRS) {
      const ratio = contrast(colors[fg]!, colors[bg]!);
      if (ratio < minimum) found.push(`${theme}: ${fg} sobre ${bg} dá ${ratio.toFixed(2)}:1`);
    }
  }

  const allCss = [globals, ...OTHER_CSS];
  const defined = new Set([...allCss.flatMap(definedNames), ...INLINE_VARS]);
  for (const name of new Set(allCss.flatMap(usedNames))) {
    if (!defined.has(name)) found.push(`${name} é usada e não está definida`);
  }
  return found;
}

/** O CSS sem a declaração `nome`, só no claro, só no escuro ou nos dois. */
function withoutDeclaration(css: string, name: string, where: "claro" | "escuro" | "todos") {
  const declaration = new RegExp(`\\n\\s*${name}:[^;]*;`, "g");
  const darkStart = css.indexOf(`${DARK} {`);
  const head = css.slice(0, darkStart);
  const tail = css.slice(darkStart);
  if (where === "claro") return head.replace(declaration, "") + tail;
  if (where === "escuro") return head + tail.replace(declaration, "");
  return css.replace(declaration, "");
}

const lightTokens = declarations(blockBody(GLOBALS, LIGHT));
const darkTokens = declarations(blockBody(GLOBALS, DARK));
const systemDarkTokens = declarations(blockBody(GLOBALS, SYSTEM_DARK));

const THEMES = {
  claro: themeColors(lightTokens, new Map()),
  escuro: themeColors(lightTokens, darkTokens),
};

describe("tokens de cor do tema", () => {
  it("o escuro do sistema é cópia exata do escuro escolhido", () => {
    expect(darkTokens.size).toBeGreaterThan(10);
    expect([...systemDarkTokens]).toEqual([...darkTokens]);
  });

  it("o escuro do sistema só vale dentro de prefers-color-scheme: dark", () => {
    expect(SYSTEM_DARK_QUERY).toBe("(prefers-color-scheme: dark)");
    expect(systemDarkInsideMedia(GLOBALS)).toBe(true);
  });

  it("o escuro troca o color-scheme e as cores", () => {
    expect(lightTokens.get("color-scheme")).toBe("light");
    expect(darkTokens.get("color-scheme")).toBe("dark");
    for (const name of darkTokens.keys()) {
      expect(lightTokens.has(name), name).toBe(true);
    }
  });

  it("todo token do tema claro tem valor próprio no escuro", () => {
    const themed = themedNames(GLOBALS);
    expect(themed.length).toBeGreaterThan(10);
    expect(themed.filter((name) => !darkTokens.has(name))).toEqual([]);
  });

  it("toda variável usada no CSS está definida (no globals, no módulo ou no style do TSX)", () => {
    const allCss = [GLOBALS, ...OTHER_CSS];
    const defined = new Set([...allCss.flatMap(definedNames), ...INLINE_VARS]);
    const missing = [...new Set(allCss.flatMap(usedNames))].filter((name) => !defined.has(name));
    expect(missing).toEqual([]);
  });

  it("nenhum módulo CSS tem cor solta, que ficaria igual nos dois temas", () => {
    const looseColor = /:[^;{}]*(#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\()/i;
    const loose = OTHER_CSS_FILES.flatMap(({ file, text }) =>
      text
        // Comentários viram linhas vazias, para o número da linha continuar certo.
        .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ""))
        .split("\n")
        .flatMap((line, index) =>
          looseColor.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : [],
        ),
    );
    expect(loose).toEqual([]);
  });

  for (const [theme, colors] of Object.entries(THEMES)) {
    it.each(PAIRS)(`${theme}: %s sobre %s passa %d:1`, (fg, bg, minimum) => {
      expect(contrast(colors[fg]!, colors[bg]!)).toBeGreaterThanOrEqual(minimum);
    });
  }

  it("o texto do rótulo ativo contrasta com a cor do marcador", () => {
    const onMarker = parseColor(lightTokens.get("--color-on-marker"));
    expect(contrast(onMarker, parseColor(MARKER_ACCENT))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("as checagens dos tokens pegam o CSS estragado", () => {
  it("o globals.css de verdade passa em todas", () => {
    expect(problems(GLOBALS)).toEqual([]);
  });

  it("sem o texto secundário no escuro, ele herda o do claro e reprova no contraste", () => {
    const found = problems(withoutDeclaration(GLOBALS, "--color-text-muted", "escuro"));
    expect(found).toContain("--color-text-muted não tem valor no escuro");
    expect(found.some((problem) => problem.startsWith("escuro: text-muted sobre surface"))).toBe(
      true,
    );
  });

  it("sem a superfície no claro, a cor some e a checagem reprova", () => {
    const found = problems(withoutDeclaration(GLOBALS, "--color-surface", "claro"));
    expect(found).toContain("--color-surface só existe no escuro");
    expect(found).toContain("claro: Error: cor não reconhecida: undefined");
  });

  it("um contraste fraco reprova mesmo com todas as variáveis presentes", () => {
    const weak = GLOBALS.replaceAll("--color-text-muted: #a2a2aa;", "--color-text-muted: #6a6a72;");
    expect(problems(weak).some((problem) => problem.startsWith("escuro: text-muted"))).toBe(true);
  });

  it.each([
    ["sem a media query", ""],
    ["com outra media query", "@media (min-width: 0) {"],
    ["com a media query do claro", "@media (prefers-color-scheme: light) {"],
  ])("o escuro do sistema %s reprova", (_, replacement) => {
    const changed = GLOBALS.replace(`@media ${SYSTEM_DARK_QUERY} {`, replacement);
    expect(changed).not.toBe(GLOBALS);
    expect(problems(changed)).toContain("o escuro do sistema está fora da media query do sistema");
  });

  it("um bloco do escuro diferente do outro reprova", () => {
    const darkStart = GLOBALS.indexOf(`${DARK} {`);
    const changed =
      GLOBALS.slice(0, darkStart) +
      GLOBALS.slice(darkStart).replace("--color-bg: #131315;", "--color-bg: #101010;");
    expect(problems(changed)).toContain("os dois blocos do escuro diferem");
  });

  const removals = themedNames(GLOBALS).flatMap((name) =>
    (["claro", "escuro", "todos"] as const).map((where) => [name, where] as const),
  );

  it.each(removals)("tirar %s (%s) reprova", (name, where) => {
    const css = withoutDeclaration(GLOBALS, name, where);
    expect(css).not.toBe(GLOBALS);
    expect(problems(css)).not.toEqual([]);
  });
});
