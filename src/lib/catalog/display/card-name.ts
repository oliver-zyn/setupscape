import { capacityText, screenSizeText } from "@/lib/parts/specs";
import type { CategoryId } from "../categories";
import {
  COMPANY_WORDS, FINISH_WORDS, KEYBOARD_FEATURES, MIDDLE_WORDS, SPEC_PHRASES, SPEC_WORDS, codeParts,
  hasDigit, isCapacityWord, isCategoryNoun, isClauseStart, isCode, isColorWord, isConnectionList,
  isDangling, isDescription, isListed, isLoosePunctuation, isModelNumber, isSeparator, isSizeWord,
  isSlash, isSwitch, repeatKey, tailWords, toWord, toWords, visualLength, type Word,
} from "./card-name-words";
import { foldWord, isColorModifier } from "./colors";
import { displayName, hasGenericName, isHandmade, type DisplayableProduct } from "./describe";
import { parseProductName } from "./parse";

/**
 * Nome da peça no card de imagem e na prévia do link: o nome curto do grupo
 * (`displayName`) sem o que ainda sobra de variante e descrição. Só leitura
 * do texto, como o resto da camada de exibição; a lista de peças da página
 * continua com o `displayName`.
 *
 * Identidade vale mais que caber numa linha: só sai o que não separa uma
 * peça da outra (as listas de card-name-words.ts), e o primeiro código de
 * modelo nunca sai. Nome que não cabe numa linha diminui a fonte ou quebra
 * em duas no card (`layoutShareCard`).
 *
 * Sempre:
 * - o nome para no primeiro separador (" - ", "|", vírgula): o que vem depois
 *   é cor, material ou edição ("Corsair TC100 RELAXED Gaming Chair -
 *   Leatherette Black/Black" vira "Corsair TC100 RELAXED");
 * - para também em "with", "w/", "for" e "+ outra peça" (acessórios e
 *   versões), no nome da categoria ("Keyboard", "Mouse", "Chair"…), numa
 *   segunda menção da marca e no switch do teclado ("Cherry MX Red");
 * - saem a marca repetida, o nome da empresa ("SilverStone Technology"),
 *   palavras repetidas, o chip colado ("RTX3080") e specs de interface
 *   ("PCIe 4.0", "M.2-2280");
 * - saem do fim cores, materiais, acabamentos e descrições da categoria;
 * - o tamanho que o corte tirou volta no fim ("Pulsar ZywOo The Chosen
 *   Mouse Gen.2 - Mini" vira "… Gen.2 Mini").
 *
 * Com `capacity`, o SSD e a memória saem com a capacidade total da peça no
 * fim ("32 GB", "1 TB"), lida dos specs, e a capacidade ou o kit escritos no
 * nome saem ("KINGBANK Soarblade RGB 16GX2 DDR5" vira "… DDR5 32 GB"). O card
 * de imagem usa; a lista de peças, que mostra a capacidade ao lado, não.
 *
 * Se o nome ainda passa de `CARD_NAME_BUDGET`, saem também do meio as
 * descrições genéricas ("Gaming", "Edition"), cores, specs de memória e os
 * códigos de fábrica que vêm depois do modelo ("Crystal 570X RGB
 * CC-9011098-WW"). A série nunca é cortada no fim.
 */
export function cardName(product: DisplayableProduct, options: CardNameOptions = {}): string {
  const name = displayName(product);
  if (isHandmade(product.categoria)) return name;
  // Monitor sem modelo ("KTC Monitor"): o tamanho no fim separa um do outro no card.
  if (hasGenericName(product)) return [name, ...genericSize(product)].join(" ");
  const { brand, rest } = splitBrand(toWords(name), product.marca);
  const { series, chip } = splitChip(rest, chipOf(product));
  const capacity = options.capacity ? capacityOf(product) : [];
  if (series.length === 0) return [name, ...capacity.map((word) => word.text)].join(" ");
  const frame: Frame = {
    category: product.categoria,
    brand: withoutCompany(brand),
    chip,
    capacity,
    budget: CARD_NAME_BUDGET - (REPEATABLE.has(product.categoria) ? QUANTITY_RESERVE : 0),
  };
  return shorten(frame, series)
    .map((word) => word.text)
    .join(" ");
}

export interface CardNameOptions {
  /** Põe no fim a capacidade do SSD ou da memória ("1 TB", "32 GB"). */
  capacity?: boolean;
}

/** Só o SSD e a memória têm capacidade no nome do card. */
const WITH_CAPACITY: ReadonlySet<CategoryId> = new Set(["storage", "ram"]);

/**
 * Até onde o nome fica só com as regras de sempre, medido por
 * `visualLength`: cabe numa linha do card feed no tamanho cheio da fonte.
 */
const CARD_NAME_BUDGET = 40;

/** Monitor e armazenamento podem sair com "2× " na frente: o nome deixa espaço para isso. */
const REPEATABLE: ReadonlySet<CategoryId> = new Set(["monitor", "storage"]);
const QUANTITY_RESERVE = 3;

/** O que fica em volta da série: a marca no começo, o chip e a capacidade no fim. */
interface Frame {
  category: CategoryId;
  brand: readonly Word[];
  chip: readonly Word[];
  /** "32 GB", "1 TB", só com a opção `capacity`. */
  capacity: readonly Word[];
  /** `CARD_NAME_BUDGET`, menos o espaço do "2× " nas peças que se repetem. */
  budget: number;
}

function fullName(frame: Frame, series: readonly Word[]): Word[] {
  return [...frame.brand, ...series, ...frame.chip, ...frame.capacity];
}

function fits(frame: Frame, series: readonly Word[]): boolean {
  const text = fullName(frame, series)
    .map((word) => word.text)
    .join(" ");
  return visualLength(text) <= frame.budget;
}

// --- Marca e chip -------------------------------------------------------------

/** A marca no começo do nome, como escrita nele, e o resto. */
function splitBrand(words: readonly Word[], marca: string): { brand: Word[]; rest: Word[] } {
  const brandFold = foldWord(marca);
  if (brandFold !== "") {
    let joined = "";
    for (let count = 1; count <= words.length; count += 1) {
      joined += words[count - 1]?.fold ?? "";
      if (joined === brandFold) return { brand: words.slice(0, count), rest: words.slice(count) };
      if (!brandFold.startsWith(joined)) break;
    }
  }
  return { brand: [], rest: [...words] };
}

/** "SilverStone Technology" vira "SilverStone"; "Tt eSports by Thermaltake", "Tt eSports". */
function withoutCompany(brand: readonly Word[]): Word[] {
  const by = brand.findIndex((word, index) => index > 0 && word.fold === "by");
  const kept = by > 0 ? brand.slice(0, by) : [...brand];
  return kept.filter((word, index) => index === 0 || !COMPANY_WORDS.has(word.fold));
}

/** O chip que o nome curto põe no fim (placa de vídeo e memória). */
function chipOf(product: DisplayableProduct): Word[] {
  if (product.categoria !== "gpu" && product.categoria !== "ram") return [];
  return toWords(parseProductName(product).chip ?? "");
}

/** O tamanho do monitor genérico ("27\""); o gabinete genérico não tem medida curta. */
function genericSize(product: DisplayableProduct): string[] {
  const size = product.categoria === "monitor" ? screenSizeText(product.specs) : null;
  return size === null ? [] : [size];
}

/** A capacidade total dos specs, em palavras ("32", "GB"); vazio fora do SSD e da memória. */
function capacityOf(product: DisplayableProduct): Word[] {
  if (!WITH_CAPACITY.has(product.categoria)) return [];
  return toWords(capacityText(product.specs) ?? "");
}

function splitChip(words: readonly Word[], chip: readonly Word[]): { series: Word[]; chip: Word[] } {
  const start = words.length - chip.length;
  const endsWithChip =
    chip.length > 0 &&
    start >= 0 &&
    chip.every((word, index) => words[start + index]?.fold === word.fold);
  return endsWithChip
    ? { series: words.slice(0, start), chip: words.slice(start) }
    : { series: [...words], chip: [] };
}

function isSameBrand(word: Word, brand: readonly Word[]): boolean {
  const brandFold = brand.map((part) => part.fold).join("");
  return brandFold !== "" && word.fold === brandFold;
}

/** O chip de novo, colado, dentro da série: "RTX3080" antes de "RTX 3080". */
function isGluedChip(word: Word, chip: readonly Word[]): boolean {
  return chip.length > 1 && word.fold === chip.map((part) => part.fold).join("");
}

// --- As regras, em ordem ------------------------------------------------------

/** O nome inteiro (marca, série, chip e capacidade) depois das regras. */
function shorten(frame: Frame, series: readonly Word[]): Word[] {
  let words = dropCompanyWords(dropRepeatedBrand(series, frame.brand));
  words = withoutPhrases(words)
    .filter((word) => !isSlash(word))
    .flatMap((word) => splitDescribedCode(frame.category, word))
    .filter((word) => !isGluedChip(word, frame.chip));
  const listed = words;
  words = cutAtSeparator(words);
  const sizes = droppedSizes(listed, words);
  words = cutAt(words, (word, index, all) => isClauseStart(word, all[index + 1]));
  const named = words;
  words = cutAt(words, (_, index, all) => isNounCut(frame.category, all, index));
  sizes.push(...droppedSizes(named, words));
  words = cutAt(words, (word) => isSameBrand(word, frame.brand) || isSwitch(frame.category, word));
  words = stripTail(withoutRepeats(frame, words), frame.category);
  words = [...withoutWrittenCapacity(frame, words), ...sizes];
  if (fits(frame, words)) return fullName(frame, words);
  words = compact(frame, words);
  if (fits(frame, words) || frame.brand.length < 3) return fullName(frame, words);
  // Marca de três palavras ou mais fica só com a primeira ("FFF Smart Life Connected").
  return fullName({ ...frame, brand: frame.brand.slice(0, 1) }, words);
}

/** Corta na primeira palavra que atende `test`, se sobra pelo menos uma antes. */
function cutAt(
  words: readonly Word[],
  test: (word: Word, index: number, all: readonly Word[]) => boolean,
): Word[] {
  const index = words.findIndex((word, position, all) => position > 0 && test(word, position, all));
  return index > 0 ? words.slice(0, index) : [...words];
}

// --- Regras de sempre ---------------------------------------------------------

/**
 * A marca de novo logo no começo ou depois do "x" de parceria sai junto do
 * que vem antes dela ("HyperX HP HyperX Cloud", "Bloody A4Tech Bloody",
 * "Ducky PowerColor x Ducky One 2"). Se o que vem antes é o modelo
 * ("Logitech G915 Logitech GL Tactile"), `shorten` corta na marca.
 */
function dropRepeatedBrand(words: readonly Word[], brand: readonly Word[]): Word[] {
  const index = words.findIndex(
    (word, position) =>
      (position < 2 || words[position - 1]?.text === "x") && isSameBrand(word, brand),
  );
  if (index < 0 || index === words.length - 1) return [...words];
  const before = words.slice(0, index);
  return before.every((word) => !hasDigit(word) || word.fold.endsWith("tech"))
    ? words.slice(index + 1)
    : [...words];
}

/** "Technology Co. Ltd." logo depois da marca. */
function dropCompanyWords(words: readonly Word[]): Word[] {
  let start = 0;
  while (start < words.length - 1 && COMPANY_WORDS.has(words[start]?.fold ?? "")) start += 1;
  return words.slice(start);
}

/** Tira as specs de `SPEC_PHRASES`. */
function withoutPhrases(words: readonly Word[]): Word[] {
  let text = words.map((word) => word.text).join(" ");
  for (const phrase of SPEC_PHRASES) text = text.replace(phrase, " ");
  const kept = toWords(text);
  return kept.length > 0 ? kept : [...words];
}

/**
 * Para no primeiro separador que tem palavra antes: " - ", "|" ou vírgula
 * ("Monitor, 170Hz", "MMO,24000"), menos a de número ("3,5"). Separador logo
 * no começo só sai ("WD - BLACK SN750").
 */
function cutAtSeparator(words: readonly Word[]): Word[] {
  const kept: Word[] = [];
  for (const word of words) {
    if (isSeparator(word)) {
      if (kept.length > 0) return kept;
      continue;
    }
    const comma = /(?<!\d),|,(?!\d)/u.exec(word.text);
    if (comma) {
      const head = word.text.slice(0, comma.index);
      if (head !== "") kept.push(toWord(head));
      if (kept.length > 0) return kept;
      continue;
    }
    kept.push(word);
  }
  return kept;
}

/**
 * Corta no nome da categoria, menos em "Das Keyboard" (marca), quando antes
 * dele só há descrição ("Razer Gaming Mouse Bungee": a peça é o suporte) e
 * quando o modelo vem depois dele e não antes ("Microsoft Comfort Mouse
 * 4500", "Xiaomi Wireless Mouse 3").
 */
function isNounCut(category: CategoryId, words: readonly Word[], index: number): boolean {
  const word = words[index] as Word;
  if (!isCategoryNoun(category, word) || words[index - 1]?.fold === "das") return false;
  const before = words.slice(0, index);
  if (before.every((other) => isDescription(category, other))) return false;
  return before.some(hasDigit) || !isModelNumber(words[index + 1], words[index + 2]);
}

/**
 * Com a capacidade dos specs no fim, a escrita no nome sai ("Inland 1TB
 * Performance", "Soarblade RGB 16GX2"; "Silicon Power 1TB" vira "Silicon
 * Power 1 TB"). Sem marca, o nome nunca fica só com a capacidade.
 */
function withoutWrittenCapacity(frame: Frame, words: readonly Word[]): Word[] {
  if (frame.capacity.length === 0) return [...words];
  const kept = words.filter((word) => !isCapacityWord(word));
  return kept.length > 0 || frame.brand.length > 0 ? kept : [...words];
}

/** As palavras de tamanho que um corte tirou ("Mouse - Medium"), uma vez cada. */
function droppedSizes(before: readonly Word[], after: readonly Word[]): Word[] {
  const kept = new Set(after.map((word) => word.fold));
  return before.filter((word) => {
    if (!isSizeWord(word) || kept.has(word.fold)) return false;
    kept.add(word.fold);
    return true;
  });
}

/** Palavra repetida ("QD-OLED QD-OLED", "1TB Performance 1TB"), também a marca. */
function withoutRepeats(frame: Frame, words: readonly Word[]): Word[] {
  const seen = new Set(frame.brand.map(repeatKey));
  return words.filter((word) => {
    if (word.fold === "") return true;
    const key = repeatKey(word);
    const repeated = seen.has(key);
    seen.add(key);
    return !repeated;
  });
}

/**
 * Tira do fim cores, acabamentos e descrições. Modificador de cor só sai
 * junto da cor ("Matte Black"). Sobra sempre uma palavra: "Western Digital
 * Black" não vira só a marca.
 */
function stripTail(words: readonly Word[], category: CategoryId): Word[] {
  const tail = tailWords(category);
  const kept = [...words];
  let strippedColor = false;
  while (kept.length > 1) {
    const last = kept.at(-1) as Word;
    if (isColorWord(last)) strippedColor = true;
    else if (
      !isDangling(last) &&
      !isListed(last, tail) &&
      !FINISH_WORDS.has(last.fold) &&
      !(strippedColor && isColorModifier(last.text))
    ) {
      break;
    }
    kept.pop();
  }
  return kept;
}

/**
 * Código que traz descrição ou cor vira palavras, para as regras tirarem a
 * descrição ("ATX3-FOCUS-GX-750-WHITE"); os outros só no nome longo demais
 * ("KB-PIZ-KBBLUS-01" fica).
 */
function splitDescribedCode(category: CategoryId, word: Word): Word[] {
  const parts = codeParts(word);
  const described = parts?.some(
    (part) =>
      isListed(part, MIDDLE_WORDS) || isListed(part, tailWords(category)) || isColorWord(part),
  );
  return parts && described ? parts : [word];
}

// --- Para nomes que ainda não cabem -------------------------------------------

/**
 * Tira do meio descrições genéricas, cores, acabamentos, specs, listas de
 * conexões, recursos do teclado e códigos de fábrica que vêm depois do
 * modelo; código com palavras vira palavras. Nunca tira o primeiro código de
 * modelo nem o nome da categoria que sobrou ("Razer Mouse Bungee").
 */
function compact(frame: Frame, words: readonly Word[]): Word[] {
  const spec = SPEC_WORDS[frame.category];
  const kept = words
    .filter((word, index) => !isPartNumberAfterModel(words, index))
    .flatMap((word) => codeParts(word) ?? [word])
    .filter(
      (word) =>
        !isListed(word, MIDDLE_WORDS) &&
        !FINISH_WORDS.has(word.fold) &&
        !isColorWord(word) &&
        !isLoosePunctuation(word) &&
        !(spec?.test(word.text.toLowerCase()) ?? false) &&
        !isGluedChip(word, frame.chip) &&
        !isConnectionList(word) &&
        !(frame.category === "keyboard" && isListed(word, KEYBOARD_FEATURES)),
    );
  if (kept.length === 0 && frame.chip.length === 0) return [...words];
  return stripTail(withoutRepeats(frame, kept), frame.category);
}

/** O código de fábrica só sai se antes dele já há o modelo ("Crystal 570X RGB CC-9011098-WW"). */
function isPartNumberAfterModel(words: readonly Word[], index: number): boolean {
  const word = words[index] as Word;
  return isCode(word) && words.slice(0, index).some((other) => hasDigit(other) && !isCode(other));
}
