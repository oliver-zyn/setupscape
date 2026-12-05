import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/catalog/categories";
import { cardName, describeProduct, displayName, registerGroupNames } from "@/lib/catalog/display";
import { visualLength } from "@/lib/catalog/display/card-name-words";
import { hasGenericName } from "@/lib/catalog/display/describe";
import { colorWord, foldWord, isColorModifier } from "@/lib/catalog/display/colors";
import { CATALOG_DIR } from "@/lib/catalog/files";
import { CATALOG_PRODUCT_FILES } from "@/lib/catalog/file-repository";
import { CatalogFileSchema, type Product } from "@/lib/catalog/product";
import { screenSizeText } from "@/lib/parts/specs";
import { PC_MAX_STORAGE_DRIVES, SLOTS } from "@/lib/scene/slots";
import { CARD_TYPEFACES, parseCardFont } from "./card-style";
import { readFontMetrics, textWidth } from "./font-metrics";
import { OG_CARD_FORMAT, SHARE_CARD_FORMATS, type CardFormat } from "./formats";
import { cardLabel, layoutShareCard } from "./layout";
import { MAX_OG_PARTS } from "./og-card";
import { ELLIPSIS, type MeasureText } from "./text";

/**
 * Varre o catálogo inteiro (data/catalog, já com os overrides aplicados pelo
 * seed): o nome de cada peça sai inteiro no card story, no card feed e na
 * imagem do link, e peças de grupos diferentes não viram o mesmo nome.
 *
 * A medida é a das próprias fontes: as instâncias estáticas da Archivo em
 * `src/app/fonts/` (as que a imagem do link desenha e mede, nas mesmas
 * larguras e pesos que o canvas do card usa na fonte variável), pela soma
 * dos avanços, sem kerning (que na Archivo só aperta). Os testes de
 * reticências medem com uma fonte `FONT_SLACK` mais larga, para sobrar
 * espaço para diferenças de desenho entre o canvas e o servidor.
 */
const FONT_SLACK = 1.05;

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const metricsByFile = new Map(
  CARD_TYPEFACES.map((face) => [
    face.ogFile,
    readFontMetrics(readFileSync(path.join(projectRoot, "src/app/fonts", face.ogFile))),
  ]),
);

const measure: MeasureText = (text, font) => {
  const parsed = parseCardFont(font);
  const metrics = parsed && metricsByFile.get(parsed.face.ogFile);
  if (!parsed || !metrics) throw new Error(`fonte sem instância: ${font}`);
  return textWidth(metrics, text, parsed.size);
};

/** Uma fonte `FONT_SLACK` mais larga que a medida. */
const wideMeasure: MeasureText = (text, font) => measure(text, font) * FONT_SLACK;

const dir = path.resolve(projectRoot, CATALOG_DIR);
const products: Product[] = CATALOG_PRODUCT_FILES.flatMap(
  (name) => CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(dir, name), "utf8"))).produtos,
);
/** O card não mostra o tapete; mostra todas as outras categorias. */
const onCard = products.filter((product) => CATEGORIES[product.categoria].slot !== "tapete");

/** O rótulo mais largo que o card pode ter (em caixa alta): deixa a coluna dos nomes no mínimo. */
const widestLabel = Object.values(CATEGORIES)
  .filter((category) => category.slot !== "tapete")
  .map((category) => category.label)
  .reduce((widest, label) =>
    measure(cardLabel(label), "semi-expanded 650 20px x") > measure(cardLabel(widest), "semi-expanded 650 20px x")
      ? label
      : widest,
  );

/** Com quantidade, o nome sai com "2× " (monitor) ou "4× " (armazenamento) na frente. */
function withQuantity(product: Product, name: string): string {
  if (product.categoria === "monitor") return `${SLOTS.monitor.maxItems}× ${name}`;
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

  it("o nome do card nunca é vazio nem mais longo que o nome curto (o monitor genérico ganha só o tamanho)", () => {
    const problems = onCard.flatMap((product) => {
      const name = cardName(product);
      if (name.trim() === "") return [`${product.id}: vazio`];
      // T94: "KTC Monitor" vira "KTC Monitor 27\"" no card, para dois genéricos não saírem iguais.
      const size = hasGenericName(product) ? screenSizeText(product.specs) : null;
      const allowed = size === null ? displayName(product) : `${displayName(product)} ${size}`;
      return visualLength(name) > visualLength(allowed)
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

  it("mouse, cadeira e fone: o tamanho do nome curto (Mini, Medium, Large…) fica no card", () => {
    const size = /^(?:mini|small|medium|large|xs|xl|xxl)$/iu;
    const sized = onCard.filter(
      (product) =>
        ["mouse", "chair", "headset"].includes(product.categoria) &&
        displayName(product).split(/\s+/u).some((word) => size.test(word)),
    );
    const problems = sized.flatMap((product) => {
      const kept = new Set(cardName(product).toLowerCase().split(/\s+/u));
      const lost = displayName(product)
        .split(/\s+/u)
        .filter((word) => size.test(word) && !kept.has(word.toLowerCase()));
      return lost.length > 0 ? [`"${displayName(product)}" -> "${cardName(product)}"`] : [];
    });
    expect(sized.length).toBeGreaterThan(100);
    expect(problems).toEqual([]);
  });

  it("SSD e memória: o card termina na capacidade dos specs, escrita uma vez", () => {
    const withCapacity = onCard.filter(
      (product) =>
        (product.categoria === "storage" || product.categoria === "ram") &&
        typeof product.specs.capacidade_gb === "number",
    );
    const problems = withCapacity.flatMap((product) => {
      const name = cardName(product, { capacity: true });
      const [, amount, unit] = /\s(\d+(?:,\d)?) (GB|TB)$/u.exec(name) ?? [];
      const written = name.split(/\s+/u).filter((word) => /^\d+(?:gb?|tb)$/iu.test(word));
      return amount === undefined || unit === undefined || written.length > 0 ? [`${product.id}: "${name}"`] : [];
    });
    expect(withCapacity.length).toBeGreaterThan(1_000);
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

  const FORMATS: CardFormat[] = [SHARE_CARD_FORMATS.story, SHARE_CARD_FORMATS.feed, OG_CARD_FORMAT];
  /** Cada formato monta mais de 10 mil cards: uns 2 s sozinho, bem mais com a suíte em paralelo. */
  const LAYOUT_SWEEP_TIMEOUT_MS = 30_000;

  it.each(FORMATS)("$id: nenhum nome nem rótulo termina em reticências", (format) => {
    const problems: string[] = [];
    // A lista toda diminui pelo nome mais longo: cada nome com outros curtos e com o rótulo mais largo.
    const filler = { label: widestLabel, group: "pc" as const, name: "Ryzen 5" };
    const others = format.id === "og" ? MAX_OG_PARTS - 1 : 4;
    for (const product of onCard) {
      // Como `cardParts` monta: com a capacidade do SSD e da memória no fim.
      const name = withQuantity(product, cardName(product, { capacity: true }));
      const layout = layoutShareCard(
        format,
        {
          title: "Meu canto de jogo com luz roxa",
          parts: [{ label: widestLabel, group: "pc", name }, ...Array.from({ length: others }, () => filler)],
          link: "setupscape.app/s/Ab3dE9xYz1",
        },
        wideMeasure,
      );
      const cut = layout.texts.filter(
        (text) => (text.role === "name" || text.role === "label") && text.text.endsWith(ELLIPSIS),
      );
      if (cut.length > 0) problems.push(`${product.id}: ${name}`);
      const shownNames = layout.texts.filter((text) => text.role === "name").length;
      if (shownNames < others + 1) problems.push(`${product.id}: peças a menos (${shownNames})`);
    }
    expect(problems).toEqual([]);
  }, LAYOUT_SWEEP_TIMEOUT_MS);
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
 * - cor, material, vidro, embalagem, descrição genérica e os recursos da
 *   peça que a base escreve como descrição (`VARIANT_WORDS`), listas de
 *   conexões ("Wired/Wireless/Bluetooth"; uma conexão sozinha separa
 *   modelos), specs e códigos de fábrica. A latência ("C16") não é spec
 *   aqui: quando está no nome curto, separa grupos e fica no card;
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
  // recursos que a base escreve como descrição ("Mechanical Gaming Keyboard", "Closed-Back
  // Gaming Headset", "Optical White"). Só os que de fato separam grupos com o mesmo nome no
  // card: "Mesh", "Office", "Racing", "Curved" e afins muitas vezes são o modelo e não entram.
  "mechanical", "optical", "backlit", "led", "low", "profile", "standard", "tactile", "linear",
  "clicky", "hotswap", "hotswappable", "ergonomic", "ambidextrous", "pc", "closed", "closedback",
  "nvme", "overclocked",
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
/** Specs numa palavra: unidades, kit, interface, soquete, plataforma. */
const SPEC =
  /^(?:\d+(?:\.\d+)?(?:k?hz|mhz|ghz|gb|tb|g|w|mm|dpi|ms|mt\/s|-?inch|-?pin|-core)|mt\/s|x\d{1,2}|ps\d|xb1|pcie\d?|pci|express|gen\d?|m\.2(?:-\d{4})?|\d\.\d|\d+gx\d+|ddr\d|am[45]|lga\d*|2230|2242|2260|2280|80\+?|dlss)$/iu;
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
