import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MARKER_ACCENT } from "@/components/scene/markers";
import { ROOM_FLOOR_FINISH } from "@/lib/scene/room-surfaces";
import { createEmptyScene } from "@/lib/scene/schema";
import { SYSTEM_DARK_QUERY } from "@/lib/theme/theme";
import { ACCENT_ZONES } from "@/store/accent-zone";

/**
 * Confere os tokens do `globals.css` contra a direção visual
 * (`docs/UI_DIRECTION.md`): contraste (WCAG 2.x) dos pares de cor nos dois
 * temas, em cada camada (lisa, hover, pressionado, tintas) de cada superfície
 * e na faixa do palco, os dois blocos do tema escuro iguais (o do sistema só dentro da media
 * query do sistema), todo token do claro com valor no escuro, todo token da
 * direção definido, a luz por zona ligada a `data-accent` (e o neutro valendo
 * no <html>), o ícone do botão de tema trocando com o tema e toda variável
 * usada definida. As checagens rodam sobre o texto do CSS, então dá para
 * provar que estragar o CSS reprova.
 */
const SRC_DIR = fileURLToPath(new URL("../../", import.meta.url));
const GLOBALS_PATH = path.join(SRC_DIR, "app", "globals.css");
const GLOBALS = readFileSync(GLOBALS_PATH, "utf8");
const DIRECTION = readFileSync(path.join(SRC_DIR, "..", "docs", "UI_DIRECTION.md"), "utf8");

const LIGHT = ":root";
const DARK = ':root[data-theme="escuro"]';
const SYSTEM_DARK = ":root:not([data-theme])";
/** Bloco que declara o acento e os derivados em cada elemento com zona. */
const ACCENT_BLOCK = "[data-accent]";
const REDUCED_MOTION = "@media (prefers-reduced-motion: reduce)";
/** Comentário do `:root` que separa os tokens do tema dos que não mudam. */
const SHARED_MARKER = "Daqui para baixo";
/** Seção da direção com os apelidos antigos, que saem quando as telas forem refeitas. */
const ALIASES_HEADING = "## Do token antigo para o novo";

/**
 * Zonas da luz por zona (`data-accent`), as mesmas que a casca do editor põe
 * (`accent-zone.ts`); `neutro` é a de quando nada está escolhido.
 */
const ZONES = ACCENT_ZONES;

type Rgba = [number, number, number, number];
type Tokens = Map<string, string>;

const WHITE: Rgba = [255, 255, 255, 1];
const BLACK: Rgba = [0, 0, 0, 1];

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

/** Tokens que a direção nomeia, fora a tabela dos apelidos antigos. */
function directionTokens(doc: string): string[] {
  const cut = doc.indexOf(ALIASES_HEADING);
  const text = cut === -1 ? doc : doc.slice(0, cut);
  return [...new Set([...text.matchAll(/`(--[a-z0-9-]+)`/g)].map(([, name]) => name ?? ""))];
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

/** Quanto do acento entra numa tinta (`--tint-amount`, por tema). */
function tintAmount(tokens: Tokens, name: string): number {
  const amount = /^(\d+)%$/.exec(tokens.get(name) ?? "")?.[1];
  if (amount === undefined) {
    throw new Error(`${name} não é uma porcentagem`);
  }
  return Number(amount) / 100;
}

/** Cores sobre as quais o palco aparece atrás da faixa: os extremos e o quarto padrão. */
const STAGE_UNDERLAYS: [string, Rgba][] = [
  ["branco", WHITE],
  ["preto", BLACK],
  ["parede padrão", parseColor(createEmptyScene().quarto.cor_parede)],
  ["chão", parseColor(ROOM_FLOOR_FINISH.color)],
];

interface Palette {
  color: (name: string) => Rgba;
  /** Onde texto e controles moram: superfície elevada, fundo e vidro. */
  surfaces: [string, Rgba][];
  zones: [string, Rgba][];
  /** Tinta da seleção e tinta forte (botão secundário), em fração do acento. */
  tint: number;
  tintStrong: number;
}

/** Cores de um tema: o claro mais o que o bloco do escuro troca. */
function themePalette(light: Tokens, overrides: Tokens): Palette {
  const tokens = new Map([...light, ...overrides]);
  const color = (name: string) => parseColor(tokens.get(`--color-${name}`));
  const bg = color("bg");
  const surfaces: [string, Rgba][] = [
    ["raised", color("raised")],
    ["bg", bg],
    ["bg com brilho", over(color("bg-glow"), bg)],
  ];
  for (const glass of ["glass-tint", "glass-strong-tint"]) {
    const tint = color(glass);
    surfaces.push(
      [`${glass} sobre branco`, over(tint, WHITE)],
      [`${glass} sobre preto`, over(tint, BLACK)],
      [`${glass} sobre o bg`, over(tint, bg)],
    );
  }
  const zones = ZONES.map((zone): [string, Rgba] => [`zona ${zone}`, color(`zone-${zone}`)]);
  return {
    color,
    surfaces,
    zones,
    tint: tintAmount(tokens, "--tint-amount"),
    tintStrong: tintAmount(tokens, "--tint-amount-strong"),
  };
}

type Layer = [string, Rgba];

/**
 * As camadas de uma superfície. Lisa, hover e a tinta da seleção recebem
 * texto e secundário; pressionado, tinta forte (botão secundário) e tinta
 * forte pressionada, só o texto.
 */
function surfaceLayers(palette: Palette, [name, surface]: Layer) {
  const { color, zones, tint, tintStrong } = palette;
  const press = (layer: Rgba) => over(color("press"), layer);
  const plain: Layer[] = [
    [name, surface],
    [`${name} + hover`, over(color("hover"), surface)],
  ];
  const tints: Layer[] = zones.map(([zone, accent]) => [
    `tinta de ${zone} sobre ${name}`,
    over(accent, surface, tint),
  ]);
  const strong: Layer[] = zones.flatMap(([zone, accent]): Layer[] => {
    const layer = over(accent, surface, tintStrong);
    return [
      [`tinta forte de ${zone} sobre ${name}`, layer],
      [`tinta forte de ${zone} + press sobre ${name}`, press(layer)],
    ];
  });
  return {
    plain,
    forMuted: [...plain, ...tints],
    forText: [...plain, [`${name} + press`, press(surface)] as Layer, ...tints, ...strong],
  };
}

interface Pair {
  fg: string;
  bg: string;
  ratio: number;
  minimum: number;
}

/** Os pares de contraste da direção, em grupos; 4,5:1 para texto e 3:1 para contornos. */
function contrastGroups(palette: Palette): Record<string, Pair[]> {
  const { color, surfaces, zones, tint, tintStrong } = palette;
  const pair = (fg: string, front: Rgba, bg: string, back: Rgba, minimum: number): Pair => ({
    fg,
    bg,
    ratio: contrast(front, back),
    minimum,
  });
  const against = (fg: string, layers: Layer[], minimum = 4.5) =>
    layers.map(([name, layer]) => pair(fg, color(fg), name, layer, minimum));
  const layers = surfaces.map((surface) => surfaceLayers(palette, surface));
  const onAccent = color("on-accent");
  const warningSurfaces: [string, Rgba][] = [...surfaces, ["warning-bg", color("warning-bg")]];
  const stageFade = STAGE_UNDERLAYS.map(([name, under]): Layer => [
    `faixa do palco sobre ${name}`,
    over(color("stage-fade"), under),
  ]);
  return {
    "texto em toda camada (lisa, hover, press e tintas) a 4,5:1": layers.flatMap(({ forText }) =>
      against("text", forText),
    ),
    "secundário na lisa, no hover e na tinta a 4,5:1": layers.flatMap(({ forMuted }) =>
      against("text-muted", forMuted),
    ),
    "erro e sucesso a 4,5:1": ["error", "success"].flatMap((fg) => against(fg, surfaces)),
    "contorno forte a 3:1 na lisa e no hover": layers.flatMap(({ plain }) =>
      against("line-strong", plain, 3),
    ),
    "acento de cada zona como texto a 4,5:1": surfaces.flatMap(([name, surface]) =>
      zones.map(([zone, accent]) => pair(zone, accent, name, surface, 4.5)),
    ),
    "texto sobre o acento a 4,5:1": zones.map(([zone, accent]) =>
      pair("on-accent", onAccent, zone, accent, 4.5),
    ),
    "acento sobre a própria tinta a 3:1": surfaces.flatMap(([name, surface]) =>
      zones.flatMap(([zone, accent]) => [
        pair(zone, accent, `tinta de ${zone} sobre ${name}`, over(accent, surface, tint), 3),
        pair(zone, accent, `tinta forte de ${zone} sobre ${name}`, over(accent, surface, tintStrong), 3),
      ]),
    ),
    "texto e secundário na faixa do palco a 4,5:1": [
      ...against("text", stageFade),
      ...against("text-muted", stageFade),
    ],
    "texto no aviso a 4,5:1": [pair("text", color("text"), "warning-bg", color("warning-bg"), 4.5)],
    // A faixa e o triângulo âmbar do aviso não são texto, mas carregam sentido: 3:1.
    "faixa e ícone de aviso a 3:1": warningSurfaces.map(([name, surface]) =>
      pair("warning", color("warning"), name, surface, 3),
    ),
  };
}

function failures(pairs: Pair[], theme: string): string[] {
  return pairs
    .filter(({ ratio, minimum }) => ratio < minimum)
    .map(({ fg, bg, ratio, minimum }) => `${theme}: ${fg} sobre ${bg} dá ${ratio.toFixed(2)}:1 (mínimo ${minimum}:1)`);
}

/** Os outros CSS do site (módulos), que usam os tokens do `globals.css`. */
const OTHER_CSS_FILES = readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".css") && path.join(SRC_DIR, file) !== GLOBALS_PATH)
  .map((file) => ({ file, text: readFileSync(path.join(SRC_DIR, file), "utf8") }));
const OTHER_CSS = OTHER_CSS_FILES.map(({ text }) => text);

/**
 * Variáveis que o TSX define: as do `style` (ex.: `"--marker-accent": ...`) e
 * as das fontes do `next/font` (ex.: `variable: "--font-archivo"`).
 */
const TSX_VARS = new Set(
  readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .flatMap((file) => {
      const text = readFileSync(path.join(SRC_DIR, file), "utf8");
      return [
        ...text.matchAll(/["'](--[\w-]+)["']\s*:/g),
        ...text.matchAll(/\bvariable:\s*["'](--[\w-]+)["']/g),
      ];
    })
    .map(([, name]) => name ?? ""),
);

/**
 * Variáveis que a Base UI põe no estilo do elemento, em tempo de execução:
 * o arrasto da folha do celular (`Drawer.Popup`).
 */
const BASE_UI_VARS = ["--drawer-swipe-movement-y"];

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

/** O `--accent` registrado como cor herdável, para poder transicionar. */
function accentRegistered(css: string): boolean {
  const rule = /@property --accent \{([^}]*)\}/.exec(css)?.[1] ?? "";
  const descriptors = declarations(rule);
  return descriptors.get("syntax") === '"<color>"' && descriptors.get("inherits") === "true";
}

/** Seletores da regra do acento neutro e dos derivados (ex.: `:root, [data-accent]`). */
function accentBaseSelectors(css: string): string[] {
  const open = css.indexOf(`${ACCENT_BLOCK} {`);
  const start = css.lastIndexOf("}", open) + 1;
  return css
    .slice(start, open + ACCENT_BLOCK.length)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(",")
    .map((selector) => selector.trim());
}

/**
 * Cada zona põe no `--accent` a própria cor; sem zona (ou zona desconhecida), o
 * neutro. O neutro e os derivados valem também no <html>: sem isso, links e
 * foco fora de uma zona ficariam com o `initial-value` do `@property`, a cor
 * do texto do claro, quase invisível no escuro.
 */
function zoneProblems(css: string): string[] {
  const found: string[] = [];
  const expected = (zone: string) => `var(--color-zone-${zone})`;
  const fallback = declarations(blockBody(css, ACCENT_BLOCK)).get("--accent");
  if (fallback !== expected("neutro")) found.push(`sem zona, o --accent vale ${fallback}`);
  if (!accentBaseSelectors(css).includes(LIGHT)) {
    found.push("o acento neutro e os derivados não valem no <html>");
  }
  for (const zone of ZONES.filter((name) => name !== "neutro")) {
    const selector = `[data-accent="${zone}"]`;
    const value = css.includes(`${selector} {`)
      ? declarations(blockBody(css, selector)).get("--accent")
      : undefined;
    if (value !== expected(zone)) found.push(`${selector} põe ${value} no --accent`);
  }
  return found;
}

/**
 * Variável que usa o acento (ou um derivado) só no bloco `:root,
 * [data-accent]`: fora dele, ela seria resolvida uma vez, no elemento da
 * regra, e ficaria com o neutro dentro das zonas. Propriedades comuns, como
 * `color: var(--accent)`, resolvem no próprio elemento e valem em qualquer regra.
 */
function accentOutsideBlock(css: string): string[] {
  const open = css.indexOf(`${ACCENT_BLOCK} {`);
  const start = css.lastIndexOf("}", open) + 1;
  const end = css.indexOf("}", open) + 1;
  const outside = (css.slice(0, start) + css.slice(end)).replace(/\/\*[\s\S]*?\*\//g, "");
  const derived = [...declarations(blockBody(css, ACCENT_BLOCK)).keys()];
  const usesAccent = new RegExp(`var\\(\\s*(?:${derived.join("|")})\\s*[,)]`);
  return [...outside.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)]
    .filter(([, , value]) => usesAccent.test(value ?? ""))
    .map(([, name]) => `${name} usa o acento fora do bloco :root, [data-accent]`);
}

/** As duas tintas misturam o acento na fração do tema (`--tint-amount*`). */
function tintProblems(css: string): string[] {
  const block = declarations(blockBody(css, ACCENT_BLOCK));
  return (
    [
      ["--accent-tint", "--tint-amount"],
      ["--accent-tint-strong", "--tint-amount-strong"],
    ] as const
  )
    .filter(([tint, amount]) => !block.get(tint)?.includes(`var(--accent) var(${amount})`))
    .map(([tint, amount]) => `${tint} não mistura o --accent na fração ${amount}`);
}

/** Com menos movimento, toda duração vai a 0 e todo deslocamento também. */
function reducedMotionProblems(css: string, light: Tokens): string[] {
  const reduced = css.includes(`${REDUCED_MOTION} {`)
    ? declarations(blockBody(css.slice(css.indexOf(`${REDUCED_MOTION} {`)), ":root"))
    : new Map<string, string>();
  return [...light.keys()]
    .filter((name) => /^--(dur|motion)-/.test(name) || name.endsWith("shift"))
    .filter((name) => /ms$|px$/.test(light.get(name) ?? ""))
    .filter((name) => !/^0(ms|px)$/.test(reduced.get(name) ?? ""))
    .map((name) => `${name} não vai a zero com menos movimento`);
}

/** O botão de tema mostra só o ícone do tema da vez: o outro fica com `none`. */
function themeToggleProblems(light: Tokens, dark: Tokens): string[] {
  const shown = (tokens: Tokens) =>
    ["--display-if-light", "--display-if-dark"].filter((name) => tokens.get(name) !== "none");
  return (
    [
      ["claro", light, "--display-if-light"],
      ["escuro", new Map([...light, ...dark]), "--display-if-dark"],
    ] as const
  )
    .filter(([, tokens, expected]) => shown(tokens).join() !== expected)
    .map(([theme, tokens]) => `no ${theme}, o botão de tema mostra [${shown(tokens).join(", ")}]`);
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
    found.push(...zoneProblems(globals), ...accentOutsideBlock(globals), ...tintProblems(globals));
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
  if (!accentRegistered(globals)) found.push("--accent não está registrado como <color> herdável");
  found.push(...reducedMotionProblems(globals, light));
  found.push(...themeToggleProblems(light, dark));

  for (const [theme, overrides] of [
    ["claro", new Map()],
    ["escuro", dark],
  ] as const) {
    try {
      const groups = contrastGroups(themePalette(light, overrides));
      found.push(...Object.values(groups).flatMap((pairs) => failures(pairs, theme)));
    } catch (error) {
      found.push(`${theme}: ${String(error)}`);
    }
  }

  const allCss = [globals, ...OTHER_CSS];
  const defined = new Set([...allCss.flatMap(definedNames), ...TSX_VARS, ...BASE_UI_VARS]);
  for (const name of new Set(allCss.flatMap(usedNames))) {
    if (!defined.has(name)) found.push(`${name} é usada e não está definida`);
  }
  const inGlobals = new Set(definedNames(globals));
  for (const name of directionTokens(DIRECTION)) {
    if (!inGlobals.has(name)) found.push(`${name} está na direção e falta no globals.css`);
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
  claro: contrastGroups(themePalette(lightTokens, new Map())),
  escuro: contrastGroups(themePalette(lightTokens, darkTokens)),
};

describe("tokens do tema", () => {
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

  it("todo token da direção visual está no globals.css", () => {
    const tokens = directionTokens(DIRECTION);
    expect(tokens.length).toBeGreaterThan(50);
    const defined = new Set(definedNames(GLOBALS));
    expect(tokens.filter((name) => !defined.has(name))).toEqual([]);
  });

  it("cada zona tem cor nos dois temas e põe a própria cor no --accent", () => {
    for (const zone of ZONES) {
      expect(lightTokens.has(`--color-zone-${zone}`), zone).toBe(true);
      expect(darkTokens.has(`--color-zone-${zone}`), zone).toBe(true);
    }
    expect(zoneProblems(GLOBALS)).toEqual([]);
  });

  it("o --accent é uma cor registrada e herdável, para poder transicionar", () => {
    expect(accentRegistered(GLOBALS)).toBe(true);
  });

  it("toda variável que usa o acento fica no bloco :root, [data-accent]", () => {
    expect(accentOutsideBlock(GLOBALS)).toEqual([]);
  });

  it("as tintas misturam o acento na fração de cada tema", () => {
    expect(tintProblems(GLOBALS)).toEqual([]);
    expect(tintAmount(lightTokens, "--tint-amount")).toBe(0.12);
    expect(tintAmount(darkTokens, "--tint-amount")).toBe(0.14);
  });

  it("com menos movimento, durações e deslocamentos vão a zero", () => {
    expect(reducedMotionProblems(GLOBALS, lightTokens)).toEqual([]);
  });

  it("os apelidos da rodada 2 que nenhuma tela usa mais saíram do globals.css", () => {
    const removed = [
      "--font-size-xs",
      "--font-size-small",
      "--font-size-body",
      "--font-size-base",
      "--font-size-heading",
      "--font-size-title",
      "--color-hover-tint",
      "--color-swatch-outline",
      "--control-height-compact",
      "--motion-shift",
      "--motion-ease-out",
      "--color-accent-hover",
    ];
    const defined = new Set(definedNames(GLOBALS));
    expect(removed.filter((name) => defined.has(name))).toEqual([]);
  });

  it("o brilho do filete de LED mora no bloco do acento", () => {
    const block = declarations(blockBody(GLOBALS, ACCENT_BLOCK));
    for (const name of ["--glow-led"]) {
      expect(block.get(name), name).toMatch(/var\(--(accent|glow-primary)/);
    }
  });

  it("o botão de tema mostra só o ícone do tema da vez", () => {
    expect(themeToggleProblems(lightTokens, darkTokens)).toEqual([]);
  });

  it("toda variável usada no CSS está definida (no globals, no módulo ou no TSX)", () => {
    const allCss = [GLOBALS, ...OTHER_CSS];
    const defined = new Set([...allCss.flatMap(definedNames), ...TSX_VARS, ...BASE_UI_VARS]);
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

  for (const [theme, groups] of Object.entries(THEMES)) {
    it.each(Object.entries(groups))(`${theme}: %s`, (_, pairs) => {
      expect(pairs.length).toBeGreaterThan(0);
      expect(failures(pairs, theme)).toEqual([]);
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
    expect(found.some((problem) => problem.startsWith("escuro: text-muted sobre raised"))).toBe(
      true,
    );
  });

  it("sem a superfície elevada no claro, a cor some e a checagem reprova", () => {
    const found = problems(withoutDeclaration(GLOBALS, "--color-raised", "claro"));
    expect(found).toContain("--color-raised só existe no escuro");
    expect(found).toContain("claro: Error: cor não reconhecida: undefined");
  });

  it("um contraste fraco reprova mesmo com todas as variáveis presentes", () => {
    const weak = GLOBALS.replaceAll("--color-text-muted: #bdbcd0;", "--color-text-muted: #6a6a72;");
    expect(weak).not.toBe(GLOBALS);
    expect(problems(weak).some((problem) => problem.startsWith("escuro: text-muted"))).toBe(true);
  });

  it("um acento de zona apagado demais reprova como texto e sobre a tinta", () => {
    const weak = GLOBALS.replaceAll("--color-zone-pc: #8c9dff;", "--color-zone-pc: #3d4fd0;");
    expect(weak).not.toBe(GLOBALS);
    const found = problems(weak);
    expect(found.some((problem) => problem.startsWith("escuro: zona pc sobre raised"))).toBe(true);
    expect(found.some((problem) => problem.includes("sobre tinta de zona pc"))).toBe(true);
  });

  it("um pressionado claro demais no escuro reprova o texto sobre ele", () => {
    const strong = GLOBALS.replaceAll(
      "--color-press: rgb(255 255 255 / 0.09);",
      "--color-press: rgb(255 255 255 / 0.5);",
    );
    expect(strong).not.toBe(GLOBALS);
    const found = problems(strong);
    expect(found.some((problem) => problem.startsWith("escuro: text sobre raised + press"))).toBe(
      true,
    );
  });

  it("uma faixa do palco transparente demais reprova o texto sobre o palco", () => {
    const thin = GLOBALS.replaceAll(
      "--color-stage-fade: rgb(20 21 31 / 0.88);",
      "--color-stage-fade: rgb(20 21 31 / 0.3);",
    );
    expect(thin).not.toBe(GLOBALS);
    expect(problems(thin)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^escuro: text sobre faixa do palco sobre branco/)]),
    );
  });

  it("uma tinta com a fração escrita à mão reprova", () => {
    const changed = GLOBALS.replace("var(--accent) var(--tint-amount),", "var(--accent) 16%,");
    expect(changed).not.toBe(GLOBALS);
    expect(problems(changed)).toContain("--accent-tint não mistura o --accent na fração --tint-amount");
  });

  it("um derivado do acento fora do bloco :root, [data-accent] reprova", () => {
    const changed = GLOBALS.replace(
      "--hit-min: 44px;",
      "--hit-min: 44px;\n  --accent-solto: var(--accent-tint);",
    );
    expect(changed).not.toBe(GLOBALS);
    expect(problems(changed)).toContain("--accent-solto usa o acento fora do bloco :root, [data-accent]");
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
      GLOBALS.slice(darkStart).replace("--color-bg: #14151f;", "--color-bg: #101010;");
    expect(problems(changed)).toContain("os dois blocos do escuro diferem");
  });

  it("uma zona com a cor de outra reprova", () => {
    const changed = GLOBALS.replace(
      "--accent: var(--color-zone-cadeira);",
      "--accent: var(--color-zone-pc);",
    );
    expect(changed).not.toBe(GLOBALS);
    expect(problems(changed)).toContain('[data-accent="cadeira"] põe var(--color-zone-pc) no --accent');
  });

  it("o acento neutro só nas zonas, sem valer no <html>, reprova", () => {
    const changed = GLOBALS.replace(/:root,\s*\[data-accent\] \{/, `${ACCENT_BLOCK} {`);
    expect(changed).not.toBe(GLOBALS);
    expect(problems(changed)).toContain("o acento neutro e os derivados não valem no <html>");
  });

  it("um âmbar de aviso apagado demais reprova a faixa e o ícone", () => {
    const weak = GLOBALS.replaceAll("--color-warning: #8a5a00;", "--color-warning: #d9b46a;");
    expect(weak).not.toBe(GLOBALS);
    const found = problems(weak);
    expect(found.some((problem) => problem.startsWith("claro: warning sobre raised"))).toBe(true);
    expect(found.some((problem) => problem.startsWith("claro: warning sobre warning-bg"))).toBe(true);
  });

  it("os dois ícones do botão de tema à mostra no escuro reprova", () => {
    const changed = GLOBALS.replaceAll(/(--display-if-light:) none;/g, "$1 block;");
    expect(changed).not.toBe(GLOBALS);
    expect(problems(changed)).toContain(
      "no escuro, o botão de tema mostra [--display-if-light, --display-if-dark]",
    );
  });

  it("o --accent sem registro reprova", () => {
    const changed = GLOBALS.replace("@property --accent", "@property --accent-solto");
    expect(problems(changed)).toContain("--accent não está registrado como <color> herdável");
  });

  it("um token da direção que falta reprova", () => {
    const changed = withoutDeclaration(GLOBALS, "--z-toast", "todos");
    expect(problems(changed)).toContain("--z-toast está na direção e falta no globals.css");
  });

  it("uma duração que não zera com menos movimento reprova", () => {
    const start = GLOBALS.indexOf(`${REDUCED_MOTION} {`);
    const changed =
      GLOBALS.slice(0, start) + GLOBALS.slice(start).replace(/\n\s*--dur-panel: 0ms;/, "");
    expect(problems(changed)).toContain("--dur-panel não vai a zero com menos movimento");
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
