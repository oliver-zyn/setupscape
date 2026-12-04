/**
 * Cores sólidas aplicadas no material `paint_main` dos modelos. Os tons de
 * preto, branco e cinza seguem a paleta do STYLE_KIT.md. É um Map porque a
 * chave vem da base: num objeto, "constructor" herdaria de Object.prototype.
 */
const COLOR_BY_NAME: ReadonlyMap<string, string> = new Map([
  ["black", "#1e1f24"],
  ["white", "#f1f1f1"],
  ["grey", "#8a8d93"],
  ["gray", "#8a8d93"],
  ["silver", "#c4c7cc"],
  ["red", "#c0392b"],
  ["blue", "#2f5fd0"],
  ["green", "#3a8f5a"],
  ["yellow", "#e8c547"],
  ["gold", "#c9a227"],
  ["orange", "#e67e22"],
  ["pink", "#ec8fb0"],
  ["purple", "#7e57c2"],
  ["brown", "#7b5a43"],
]);

/** Nome em inglês de cada cor da paleta (o primeiro, se dois nomes dão a mesma cor). */
const NAME_BY_COLOR: ReadonlyMap<string, string> = new Map(
  [...COLOR_BY_NAME].reverse().map(([name, hex]) => [hex, name]),
);

function hexForName(name: string): string | undefined {
  return COLOR_BY_NAME.get(name.toLowerCase());
}

/** Primeira cor reconhecida de uma lista da base (ex.: `["BLACK", "RGB"]`). */
export function colorFromNames(names: readonly string[] | null | undefined): string | undefined {
  for (const name of names ?? []) {
    const hex = hexForName(name);
    if (hex) return hex;
  }
  return undefined;
}

/** Primeira palavra de cor no nome do produto (ex.: "... Mouse White"). */
export function colorFromText(text: string): string | undefined {
  for (const word of text.split(/[^A-Za-z]+/)) {
    const hex = hexForName(word);
    if (hex) return hex;
  }
  return undefined;
}

/** Nome da cor da paleta, como nos nomes da base ("Black"); fora da paleta, `undefined`. */
export function colorNameFromHex(hex: string | undefined): string | undefined {
  const name = hex === undefined ? undefined : NAME_BY_COLOR.get(hex.toLowerCase());
  return name && `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

const COLOR_WORDS = [...COLOR_BY_NAME.keys(), "clear"].join("|");
const SWITCH_BRANDS = String.raw`mx|gateron|g\s+pro|k\s+pro|kailh|box|outemu|akko|ttc|jwk|huano|optical|razer|hyperx|mlx|flaretech|rog\s+[nr]x|low[- ]profile`;

/** "Cherry MX Red", "Kailh Box White", "ROG NX Brown", "Gateron Low-Profile Brown" etc. */
const BRAND_SWITCH_COLOR = new RegExp(
  String.raw`\b(?:${SWITCH_BRANDS})\s+(?:speed\s+|silent\s+)?(?:${COLOR_WORDS})\b`,
  "gi",
);
/** "Red Switches", "Silent Black Tactile", "Blue LED", "Red Cherry MX" etc. */
const COLOR_SWITCH = new RegExp(
  String.raw`\b(?:speed\s+|silent\s+)?(?:${COLOR_WORDS})\s+(?:switch(?:es)?|linear|tactile|clicky|led|backlit|cherry)\b`,
  "gi",
);

/** Cor de um teclado pelo nome, ignorando a cor do switch. */
export function keyboardColorFromText(name: string): string | undefined {
  return colorFromText(name.replace(BRAND_SWITCH_COLOR, " ").replace(COLOR_SWITCH, " "));
}
