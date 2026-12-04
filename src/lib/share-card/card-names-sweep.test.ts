import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/catalog/categories";
import { cardName, describeProduct, displayName, registerGroupNames } from "@/lib/catalog/display";
import { visualLength } from "@/lib/catalog/display/card-name-words";
import { colorWord, foldWord, isColorModifier } from "@/lib/catalog/display/colors";
import { CATALOG_DIR } from "@/lib/catalog/files";
import { CATALOG_PRODUCT_FILES } from "@/lib/catalog/file-repository";
import { CatalogFileSchema, type Product } from "@/lib/catalog/product";
import { PC_MAX_STORAGE_DRIVES } from "@/lib/scene/slots";
import { MAX_MONITORS } from "@/lib/scene/monitors";
import { SHARE_CARD_FORMAT_IDS, SHARE_CARD_FORMATS } from "./formats";
import { layoutShareCard } from "./layout";
import { OG_NAME_WIDTH, OG_PARTS_LAYOUT } from "./og-card";
import { ELLIPSIS, fitsInLines, type MeasureText } from "./text";

/**
 * Varre o catálogo inteiro (data/catalog, já com os overrides aplicados pelo
 * seed): o nome de cada peça sai inteiro no card story, no card feed e na
 * imagem do link, e peças de grupos diferentes não viram o mesmo nome.
 *
 * Hipótese da medida: o card usa a fonte do sistema (Segoe UI, SF Pro,
 * Roboto) e a imagem do link, a Geist do `next/og`; o teste não tem nenhuma
 * delas. A medida abaixo é por classe de caractere, em ems. No Chromium do
 * Windows, o `measureText` em Segoe UI Semibold dá minúsculas 0,51 em,
 * maiúsculas 0,63, algarismos 0,54, espaço 0,27 e pontuação 0,42 em média;
 * nos nomes do catálogo esta medida fica de 9% a 31% acima da real. Na Geist
 * Regular, nomes de maiúsculas largas ("GameMax GM") ficam até 7% acima dela.
 *
 * Folga real: o card diminui a fonte até o nome caber numa linha, então o
 * pior nome fica encostado na medida; a margem de 9% sobre a Segoe UI não
 * sobra ali. Quem garante é o que sobra no tamanho mínimo, em duas linhas:
 * os testes de reticências medem com uma fonte 10% mais larga que a medida
 * (`FONT_SLACK`). Com a medida pura, a fonte dos nomes ainda poderia crescer
 * 36% no feed, 21% no story e 38% na imagem do link antes de algum nome do
 * catálogo terminar em "…".
 */
const EM = { upper: 0.72, lower: 0.58, digit: 0.64, space: 0.3, other: 0.6 } as const;
const FONT_SLACK = 1.1;

function charEm(char: string): number {
  if (/\s/u.test(char)) return EM.space;
  if (/\p{Lu}/u.test(char)) return EM.upper;
  if (/\p{Ll}/u.test(char)) return EM.lower;
  if (/\p{N}/u.test(char)) return EM.digit;
  return EM.other;
}

const measure: MeasureText = (text, font) => {
  const size = Number(/(\d+)px/u.exec(font)?.[1]);
  return Array.from(text).reduce((total, char) => total + charEm(char), 0) * size;
};

/** Uma fonte `FONT_SLACK` mais larga que a medida. */
const wideMeasure: MeasureText = (text, font) => measure(text, font) * FONT_SLACK;

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const dir = path.resolve(projectRoot, CATALOG_DIR);
const products: Product[] = CATALOG_PRODUCT_FILES.flatMap(
  (name) => CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(dir, name), "utf8"))).produtos,
);
/** O card não mostra o tapete; mostra todas as outras categorias. */
const onCard = products.filter((product) => CATEGORIES[product.categoria].slot !== "tapete");

/** O rótulo mais largo que o card pode ter: deixa a coluna dos nomes no mínimo. */
const widestLabel = Object.values(CATEGORIES)
  .filter((category) => category.slot !== "tapete")
  .map((category) => category.label)
  .reduce((widest, label) =>
    measure(label, "500 26px") > measure(widest, "500 26px") ? label : widest,
  );

/** Com quantidade, o nome sai com "2× " (monitor) ou "4× " (armazenamento) na frente. */
function withQuantity(product: Product, name: string): string {
  if (product.categoria === "monitor") return `${MAX_MONITORS}× ${name}`;
  if (product.categoria === "storage") return `${PC_MAX_STORAGE_DRIVES}× ${name}`;
  return name;
}

beforeAll(() => registerGroupNames(products));

describe("nomes do card com o catálogo inteiro", () => {
  it("varre milhares de peças, e o nome do card encurta só parte delas", () => {
    expect(onCard.length).toBeGreaterThan(10_000);
    const changed = onCard.filter((product) => cardName(product) !== displayName(product));
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.length).toBeLessThan(onCard.length / 2);
  });

  it("o nome do card nunca é vazio nem mais longo que o nome curto", () => {
    const problems = onCard.flatMap((product) => {
      const name = cardName(product);
      if (name.trim() === "") return [`${product.id}: vazio`];
      return visualLength(name) > visualLength(displayName(product))
        ? [`${product.id}: "${name}" mais longo que "${displayName(product)}"`]
        : [];
    });
    expect(problems).toEqual([]);
  });

  it("nenhum nome do card tem ' - ', '|' nem vírgula de lista", () => {
    const withSeparator = (name: string): boolean =>
      /(?:^|\s)[-–—|]+(?:\s|$)/u.test(name) || /(?<!\d),|,(?!\d)/u.test(name);
    // Há nomes curtos com " - " no catálogo: a regra tem o que cortar.
    expect(onCard.filter((product) => withSeparator(displayName(product))).length).toBeGreaterThan(50);
    const problems = onCard
      .map((product) => cardName(product))
      .filter(withSeparator);
    expect(problems).toEqual([]);
  });

  it("peças que só diferem em Ti, SUPER, XT, XTX, GRE, OC ou Pro têm nomes diferentes no card", () => {
    const modifiers = new Set(["ti", "super", "xt", "xtx", "gre", "oc", "pro"]);
    const words = (name: string): string[] => name.toLowerCase().split(/\s+/u).filter(Boolean);
    /** Nomes curtos distintos por categoria e pela série sem os sufixos. */
    const groups = new Map<string, Map<string, string>>();
    for (const product of onCard) {
      const shortName = displayName(product);
      const key = `${product.categoria}|${words(shortName).filter((word) => !modifiers.has(word)).join(" ")}`;
      const group = groups.get(key) ?? new Map<string, string>();
      group.set(shortName, cardName(product));
      groups.set(key, group);
    }
    let gpuPairs = 0;
    const problems: string[] = [];
    for (const [key, group] of groups) {
      const entries = [...group];
      entries.forEach(([nameA, cardA], index) => {
        for (const [nameB, cardB] of entries.slice(index + 1)) {
          if (key.startsWith("gpu|")) gpuPairs += 1;
          if (cardA === cardB) problems.push(`"${nameA}" e "${nameB}" viram "${cardA}"`);
        }
      });
    }
    // RTX 4070 / Ti / SUPER / Ti SUPER, RX 7900 XT / XTX / GRE…: centenas de pares.
    expect(gpuPairs).toBeGreaterThan(300);
    expect(problems).toEqual([]);
  });

  it("placa de vídeo: Ti, SUPER, XT, XTX e GRE do nome curto ficam no nome do card", () => {
    const suffix = /^(?:ti|super|xt|xtx|gre)$/iu;
    const gpus = onCard.filter((product) => product.categoria === "gpu");
    const problems = gpus.flatMap((product) => {
      const kept = new Set(cardName(product).split(" "));
      const lost = displayName(product)
        .split(" ")
        .filter((word) => suffix.test(word) && !kept.has(word));
      return lost.length > 0 ? [`${displayName(product)} -> ${cardName(product)}`] : [];
    });
    expect(gpus.filter((product) => /\b(?:Ti|SUPER|XTX?|GRE)\b/u.test(displayName(product))).length)
      .toBeGreaterThan(500);
    expect(problems).toEqual([]);
  });

  it("grupos diferentes da mesma categoria só dividem o nome do card se diferem na variante", () => {
    /** Nome do card (na categoria, que o card mostra ao lado) → grupos que o usam. */
    const byCardName = new Map<string, Map<string, Product>>();
    for (const product of onCard) {
      const key = `${product.categoria}|${cardName(product).toLowerCase()}`;
      const groups = byCardName.get(key) ?? new Map<string, Product>();
      groups.set(describeProduct(product).groupKey, product);
      byCardName.set(key, groups);
    }
    let sharedPairs = 0;
    const problems: string[] = [];
    for (const groups of byCardName.values()) {
      const list = [...groups.values()];
      list.forEach((a, index) => {
        for (const b of list.slice(index + 1)) {
          sharedPairs += 1;
          const left = identityDifference(a, b);
          if (left.length > 0) {
            problems.push(`"${displayName(a)}" e "${displayName(b)}" viram "${cardName(a)}" [${left.join(" ")}]`);
          }
        }
      });
    }
    // As variantes da base existem (cadeira em tecido e couro, teclado em cada switch).
    expect(sharedPairs).toBeGreaterThan(300);
    expect(problems).toEqual([]);
  });

  it("o primeiro código de modelo do nome curto sobrevive no nome do card", () => {
    let withCode = 0;
    const problems = onCard.flatMap((product) => {
      const code = firstModelCode(product);
      if (code === undefined) return [];
      withCode += 1;
      const card = foldWord(cardName(product).replace(/\s+/gu, ""));
      const parts = code.split(/[-/,]+/u).filter((part) => /\d/u.test(part));
      return parts.every((part) => card.includes(foldWord(part)))
        ? []
        : [`${code}: "${displayName(product)}" -> "${cardName(product)}"`];
    });
    expect(withCode).toBeGreaterThan(5_000);
    expect(problems).toEqual([]);
  });

  it.each(SHARE_CARD_FORMAT_IDS)("card %s: nenhum nome termina em reticências", (format) => {
    const problems: string[] = [];
    for (const product of onCard) {
      const name = withQuantity(product, cardName(product));
      const layout = layoutShareCard(
        SHARE_CARD_FORMATS[format],
        { parts: [{ label: widestLabel, name }], link: "setupscape.app/s/Ab3dE9xYz1" },
        wideMeasure,
      );
      const names = layout.texts.filter((text) => text.font.startsWith("600 "));
      if (names.some((text) => text.text.endsWith(ELLIPSIS))) problems.push(`${product.id}: ${name}`);
    }
    expect(problems).toEqual([]);
  });

  it("imagem do link: todo nome cabe nas linhas da coluna dos nomes", () => {
    const font = `400 ${OG_PARTS_LAYOUT.nameSize}px sans-serif`;
    const labelFont = `400 ${OG_PARTS_LAYOUT.labelSize}px sans-serif`;
    expect(wideMeasure(widestLabel, labelFont)).toBeLessThan(OG_PARTS_LAYOUT.labelWidth);
    const problems = onCard
      .map((product) => withQuantity(product, cardName(product)))
      .filter(
        (name) => !fitsInLines(name, OG_NAME_WIDTH, OG_PARTS_LAYOUT.nameMaxLines, font, wideMeasure),
      );
    expect(problems).toEqual([]);
  });
});

// --- Variante e modelo, lidos do nome curto -----------------------------------

/**
 * O que pode separar dois grupos da base e mesmo assim sumir do card: a
 * variante, não o modelo. A lista, com o motivo de cada item:
 * - o que vem depois de " - ", "|", vírgula, "with", "w/", "for" e "+": na
 *   base é cor, material, edição, acessório ou plataforma ("TC100 RELAXED -
 *   Leatherette", "Thresher For PS4", "MP600 ELITE w/Heatsink");
 * - no teclado, o switch, do fabricante em diante ("Cherry MX Brown", "GL
 *   Tactile"), e o que vem depois de outra menção da marca ("Corsair K70
 *   CORE Corsair MLX Red");
 * - o que vem depois do nome da categoria ("Gaming Mouse Lilac"), menos o
 *   número de modelo ("Mouse 3", "Mouse 4500"; dois algarismos são polegadas:
 *   "Office chair 28");
 * - parceiro ou dona antes da marca repetida ("HyperX HP HyperX Cloud",
 *   "Ducky PowerColor x Ducky One 2");
 * - cor, material, vidro, embalagem, descrição genérica e tipo da peça
 *   (`VARIANT_WORDS`), listas de conexões ("Wired/Wireless/Bluetooth"; uma
 *   conexão sozinha separa modelos), specs e códigos de fábrica;
 * - palavras repetidas e as que estão no próprio nome do card.
 */
const VARIANT_WORDS: ReadonlySet<string> = new Set([
  // descrição genérica e palavras soltas
  "gaming", "edition", "limited", "special", "series", "version", "certified", "esports",
  "of", "the", "and", "in", "on", "by", "x",
  // material, acabamento, vidro e embalagem
  "fabric", "leather", "leatherette", "pu", "velvet", "suede", "faux", "vegan", "matte", "glossy",
  "frosted", "tg", "tempered", "glass", "tint", "tinted", "clear", "light", "dark", "steel",
  "window", "panel", "oem", "tray", "box", "boxed", "copper", "graphite", "multicolor", "charcoal",
  // tipo e recursos da peça
  "mechanical", "membrane", "optical", "hybrid", "backlit", "led", "low", "profile", "standard",
  "switch", "switches", "tactile", "linear", "clicky", "hotswap", "hotswappable", "qmk", "via",
  "laser", "ergonomic", "ambidextrous", "pc", "closed", "closedback", "open", "openback",
  "semiopen", "stereo", "surround", "usb", "multiplatform", "mesh", "office", "racing", "recliner",
  "curved", "flat", "ultrawide", "nvme", "sata", "internal", "heatsink", "processor", "cpu",
  "desktop", "graphics", "video", "card", "cards", "dram", "overclocked",
]);

const CATEGORY_WORDS: Partial<Record<Product["categoria"], readonly string[]>> = {
  keyboard: ["keyboard", "keyboards"],
  mouse: ["mouse", "mice"],
  headset: ["headset", "headphones", "headphone", "earbuds", "earphones"],
  chair: ["chair"],
  monitor: ["monitor"],
  pc_case: ["case", "chassis"],
  storage: ["ssd"],
};

const SWITCH_MAKERS: ReadonlySet<string> = new Set([
  "cherry", "gateron", "kailh", "outemu", "ttc", "huano", "jwk", "leobog", "omnipoint", "romerg",
  "nx", "gl", "gx", "ktt",
]);
const CLAUSES: ReadonlySet<string> = new Set([
  "with", "for", "featuring", "feat", "incl", "including", "bundle",
]);
const CONNECTIONS: ReadonlySet<string> = new Set(["wired", "wireless", "bluetooth"]);

/** Specs em mais de uma palavra: "DLSS 3", "288 Pin", "PCIe 4.0 x4". */
const SPEC_PHRASES =
  /\bdlss\s*\d\b|\b288[- ]?pin\b|\bpci(?:e|\s*express)\s*(?:gen\s*)?\d(?:\.\d)?(?:\s*x\d+)?/giu;
/** Specs numa palavra: unidades, latência, kit, interface, soquete, plataforma. */
const SPEC =
  /^(?:\d+(?:\.\d+)?(?:k?hz|mhz|ghz|gb|tb|g|w|mm|dpi|ms|mt\/s|-?inch|-?pin|-core)|mt\/s|cl?\d{2}|x\d{1,2}|ps\d|xb1|pcie\d?|pci|express|gen\d?|m\.2(?:-\d{4})?|\d\.\d|\d+gx\d+|ddr\d|am[45]|lga\d*|2230|2242|2260|2280|80\+?|dlss)$/iu;
/** Medida depois de um número: fração, marca de polegada, unidade. */
const MEASURE = /^(?:\d+\/\d+["\\″]?|["\\″]+|inch(?:es)?|in|cm|mm|channel)$/iu;

/** Código de fábrica: palavra longa com letras e muitos números ("CC-9011098-WW"). */
function isFactoryCode(word: string): boolean {
  const fold = foldWord(word);
  return fold.length >= 9 && (fold.match(/\d/gu) ?? []).length >= 3 && (fold.match(/\p{L}/gu) ?? []).length >= 2;
}

function isModelNumber(word: string | undefined, next: string | undefined): boolean {
  if (!word || !/\d/u.test(word)) return false;
  if (/\p{L}/u.test(word)) return true;
  if (!/^(?:\d|\d{3,})$/u.test(word)) return false;
  return !next || !MEASURE.test(next);
}

/** As palavras do modelo no nome curto, sem a marca e sem o que é variante. */
function modelWords(product: Product): string[] {
  const brand = foldWord(product.marca);
  let words = displayName(product)
    .replace(SPEC_PHRASES, " ")
    .split(/\s+/u)
    .filter(Boolean)
    .slice(product.marca.trim().split(/\s+/u).length);
  const again = words.findIndex(
    (word, index) => (index < 2 || words[index - 1] === "x") && foldWord(word) === brand,
  );
  const partnerOnly = words
    .slice(0, Math.max(again, 0))
    .every((word) => !/\d/u.test(word) || foldWord(word).endsWith("tech"));
  if (again >= 0 && partnerOnly) words = words.slice(again + 1);
  const nouns = CATEGORY_WORDS[product.categoria] ?? [];
  const kept: string[] = [];
  for (const [index, word] of words.entries()) {
    const fold = foldWord(word);
    if (kept.length > 0) {
      if (/^[-–—|]+$/u.test(word) || CLAUSES.has(fold) || /^w\//iu.test(word)) break;
      if (word === "+" && index < words.length - 1) break;
      if (fold === brand || (product.categoria === "keyboard" && SWITCH_MAKERS.has(fold))) break;
      if (nouns.includes(fold) && !isModelNumber(words[index + 1], words[index + 2])) break;
    }
    const comma = /(?<!\d),|,(?!\d)/u.exec(word);
    if (comma) {
      const head = word.slice(0, comma.index);
      if (head !== "") kept.push(head);
      if (kept.length > 0) break;
      continue;
    }
    kept.push(word);
  }
  return kept;
}

function isVariantWord(product: Product, word: string): boolean {
  const fold = foldWord(word);
  if (fold === "" || VARIANT_WORDS.has(fold) || isColorModifier(word)) return true;
  if ((CATEGORY_WORDS[product.categoria] ?? []).includes(fold)) return true;
  if (SPEC.test(word) || isFactoryCode(word)) return true;
  const links = word.split("/").map(foldWord);
  if (links.length > 1 && links.every((link) => CONNECTIONS.has(link))) return true;
  const parts = word.split(/[/&-]+/u).filter(Boolean);
  return (
    parts.length > 0 &&
    parts.every((part) => colorWord(part) !== undefined || VARIANT_WORDS.has(foldWord(part)) || SPEC.test(part))
  );
}

/** As palavras de modelo que separam `a` de `b` e não estão no nome do card. */
function identityDifference(a: Product, b: Product): string[] {
  const inCard = new Set(cardName(a).toLowerCase().split(/\s+/u));
  const wordsA = new Set(modelWords(a).map((word) => word.toLowerCase()));
  const wordsB = new Set(modelWords(b).map((word) => word.toLowerCase()));
  const differing = [
    ...[...wordsA].filter((word) => !wordsB.has(word)),
    ...[...wordsB].filter((word) => !wordsA.has(word)),
  ];
  return differing.filter((word) => !inCard.has(word) && !isVariantWord(a, word));
}

/** A primeira palavra do modelo com letra e número, ou três algarismos, que não é spec. */
function firstModelCode(product: Product): string | undefined {
  return modelWords(product).find(
    (word) =>
      /\d/u.test(word) &&
      (/\p{L}/u.test(word) || /\d{3}/u.test(word)) &&
      !word.split(/[-/]/u).every((part) => part === "" || SPEC.test(part)),
  );
}
