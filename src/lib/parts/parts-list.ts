import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { cardName, displayName, officialName, productLine } from "@/lib/catalog/display";
import { keyboardFormatSpecs, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import { monitorArmOf, roomDecorShown, shownMonitors, wallShelfShown, wristRestShown } from "@/lib/scene/assembly";
import { LED_STRIP_PRODUCT_ID, ledStripColor, ledStripQuantity } from "@/lib/scene/led-strips";
import { LIGHT_BAR_PRODUCT_ID, lightBarAsked, lightBarColor } from "@/lib/scene/light-bar";
import { MONITOR_ARM_PRODUCT_IDS } from "@/lib/scene/monitor-arm";
import { monitorLines } from "@/lib/scene/monitors";
import { ROOM_DECOR_PRODUCT_IDS } from "@/lib/scene/room-decor";
import { ROOM_DECOR_PIECES, type Scene, type SceneItem } from "@/lib/scene/schema";
import { SLOTS } from "@/lib/scene/slots";
import { HEX_PANEL_PRODUCT_ID, hexPanelColor, WALL_SHELF_PRODUCT_ID } from "@/lib/scene/wall-shelf";
import { WRIST_REST_PRODUCT_ID } from "@/lib/scene/wrist-rest";

export type PartsGroupId = "pc" | "monitor" | "perifericos" | "cadeira" | "extras";

interface PartsLineBase {
  /** Chave estável da linha (serve de `key` no React). */
  key: string;
  /** Rótulo da categoria, de `CATEGORIES` ("Extra" se o extra não carregou). */
  categoryLabel: string;
  /** Unidades: monitores lado a lado ou o mesmo armazenamento repetido. */
  quantity: number;
}

export interface ReadyPartsLine extends PartsLineBase {
  status: "ready";
  /** Nome curto: marca + série + chip (veja `catalog/display`). Vai no texto de "Copiar lista". */
  name: string;
  /**
   * Nome da linha na página do setup: o do card (`cardName`, sem cor,
   * material nem descrição), com a nota do monitor ("(retrato)").
   */
  shortName: string;
  /** Nome inteiro, como está no catálogo, com a mesma nota: o detalhe e o `title` da linha. */
  fullName: string;
  /**
   * Nome oficial do catálogo, com o código do fabricante, no monitor e no
   * gabinete (onde o nome curto tira os códigos); `null` nas outras peças.
   * Vai no fim da linha de "Copiar lista", entre parênteses.
   */
  officialName: string | null;
  /** Segunda linha: variante (OC, cor) e até 3 specs curtos, já em pt-BR. */
  specs: readonly string[];
  /** Cor escolhida na cena (`#rrggbb`), ou `null` se ficou a do produto. */
  color: string | null;
}

/** Peça da cena que ainda não está no lookup. */
export interface LoadingPartsLine extends PartsLineBase {
  status: "loading";
}

export type PartsLine = ReadyPartsLine | LoadingPartsLine;

export interface PartsGroup {
  id: PartsGroupId;
  label: string;
  lines: readonly PartsLine[];
}

/** A peça pelo id, ou `undefined` se ainda não foi carregada. */
export type ProductLookup = (produtoId: string) => PublicProduct | undefined;

export const LOADING_TEXT = "carregando…";

/** Categorias cujo nome curto tira códigos de fabricante: o texto copiado leva o oficial. */
const WITH_OFFICIAL_NAME: ReadonlySet<CategoryId> = new Set(["monitor", "pc_case"]);

/** Uma peça da cena antes de olhar o catálogo. */
interface PartEntry {
  key: string;
  produtoId: string;
  /** Categoria que o lugar na cena pede; `null` nos extras (vem da peça). */
  expected: CategoryId | null;
  quantity: number;
  color?: string;
  /** Depois do nome, como " (retrato)". */
  note?: string;
  /** Formato escolhido para o teclado na cena; sem ele, o do catálogo ("Auto"). */
  keyboardFormat?: KeyboardFormat;
}

type ItemOf<S extends SceneItem["slot"]> = Extract<SceneItem, { slot: S }>;

/**
 * A lista das peças escolhidas, agrupada para mostrar: PC (gabinete,
 * processador, placa de vídeo, memória, armazenamento, fonte), Monitor,
 * Periféricos (teclado, mouse e tapete), Cadeira e Extras. Grupos vazios ficam de fora. Sem preço nem
 * link de loja: só o que a cena e o catálogo dizem.
 */
export function buildPartsList(scene: Scene, lookup: ProductLookup): PartsGroup[] {
  const groups: { id: PartsGroupId; label: string; entries: PartEntry[] }[] = [
    { id: "pc", label: "PC", entries: pcEntries(findItem(scene, "pc")) },
    { id: "monitor", label: "Monitor", entries: monitorEntries(scene, lookup) },
    {
      id: "perifericos",
      label: "Periféricos",
      entries: [
        ...colorableEntry(findItem(scene, "teclado"), "keyboard"),
        ...wristRestEntry(scene, lookup),
        ...colorableEntry(findItem(scene, "mouse"), "mouse"),
        ...colorableEntry(findItem(scene, "tapete"), "deskmat"),
      ],
    },
    { id: "cadeira", label: "Cadeira", entries: colorableEntry(findItem(scene, "cadeira"), "chair") },
    { id: "extras", label: "Extras", entries: [...extraEntries(scene), ...decorEntries(scene, lookup)] },
  ];
  return groups
    .filter((group) => group.entries.length > 0)
    .map(({ id, label, entries }) => ({
      id,
      label,
      lines: entries.map((entry) => toLine(entry, lookup)),
    }));
}

/**
 * A lista em texto simples, um grupo por bloco e uma peça por linha, com o
 * nome oficial no fim: "- Monitor: 2× Acer ED270R · 27\" · Full HD · 165 Hz
 * · VA (Acer ED270R Sbiipx 27\" 1080p 165Hz VA Curved Monitor)". Cena vazia
 * devolve "".
 */
export function partsListAsText(groups: readonly PartsGroup[]): string {
  return groups
    .map((group) => [group.label, ...group.lines.map((line) => `- ${lineAsText(line)}`)].join("\n"))
    .join("\n\n");
}

function lineAsText(line: PartsLine): string {
  if (line.status === "loading") {
    return `${line.categoryLabel}: ${LOADING_TEXT}`;
  }
  const quantity = line.quantity > 1 ? `${line.quantity}× ` : "";
  const color = line.color ? [`cor ${line.color}`] : [];
  const details = [...line.specs, ...color];
  const official = line.officialName === null ? "" : ` (${line.officialName})`;
  return `${line.categoryLabel}: ${quantity}${[line.name, ...details].join(" · ")}${official}`;
}

function toLine(entry: PartEntry, lookup: ProductLookup): PartsLine {
  const { key, quantity } = entry;
  const product = lookup(entry.produtoId);
  if (!product) {
    const categoryLabel = entry.expected ? CATEGORIES[entry.expected].label : SLOTS.extra.label;
    return { status: "loading", key, quantity, categoryLabel };
  }
  const note = entry.note ?? "";
  return {
    status: "ready",
    key,
    quantity,
    categoryLabel: CATEGORIES[product.categoria].label,
    name: `${displayName(product)}${note}`,
    shortName: `${cardName(product)}${note}`,
    fullName: `${product.nome.trim() || displayName(product)}${note}`,
    officialName: WITH_OFFICIAL_NAME.has(product.categoria) ? (officialName(product) ?? null) : null,
    specs: productLine(inChosenFormat(product, entry.keyboardFormat)),
    color: entry.color ?? null,
  };
}

/**
 * O teclado com o formato escolhido na cena no lugar do que o catálogo
 * inferiu, para a segunda linha dizer o que a cena desenha. Sem escolha, a
 * própria peça.
 */
function inChosenFormat(product: PublicProduct, formato: KeyboardFormat | undefined): PublicProduct {
  if (formato === undefined || product.categoria !== "keyboard") return product;
  return { ...product, specs: { ...product.specs, ...keyboardFormatSpecs(formato) } };
}

function findItem<S extends SceneItem["slot"]>(scene: Scene, slot: S): ItemOf<S> | undefined {
  return scene.itens.find((item): item is ItemOf<S> => item.slot === slot);
}

function pcEntries(pc: ItemOf<"pc"> | undefined): PartEntry[] {
  if (!pc) return [];
  const { config } = pc;
  return [
    { key: "pc", produtoId: pc.produto_id, expected: "pc_case", quantity: 1, color: config.cor },
    ...pcPartEntry("cpu", config.cpu),
    ...pcPartEntry("gpu", config.gpu),
    ...pcPartEntry("ram", config.ram),
    ...countRepeated(config.armazenamento ?? []).map(([produtoId, quantity]) => ({
      key: `pc:armazenamento:${produtoId}`,
      produtoId,
      expected: "storage" as const,
      quantity,
    })),
    ...pcPartEntry("psu", config.fonte),
  ];
}

function pcPartEntry(categoria: CategoryId, produtoId: string | undefined): PartEntry[] {
  return produtoId
    ? [{ key: `pc:${categoria}`, produtoId, expected: categoria, quantity: 1 }]
    : [];
}

/**
 * Os monitores como aparecem na cena: dois iguais desenhados numa linha com
 * "2×"; diferentes (peça ou orientação), um por linha. O que não coube na
 * mesa fica numa linha própria, avisando. Depois deles, o braço que a cena
 * monta ("Braço articulado duplo") e a barra de luz no monitor 1, com a cor
 * que ela acende.
 */
function monitorEntries(scene: Scene, lookup: ProductLookup): PartEntry[] {
  const lines = monitorLines(shownMonitors(scene, lookup), { byOrientation: true });
  const arm = monitorArmOf(scene, lookup);
  return [
    ...lines.map(({ produtoId, portrait, quantity, shown }, index) => ({
      key: index === 0 ? "monitor" : `monitor:${index}`,
      produtoId,
      expected: "monitor" as const,
      quantity,
      ...monitorNote(portrait, shown),
    })),
    ...(arm
      ? [{ key: "monitor:braco", produtoId: MONITOR_ARM_PRODUCT_IDS[arm], expected: "monitor_arm" as const, quantity: 1 }]
      : []),
    ...lightBarEntry(scene),
  ];
}

/** A barra de luz, quando a cena a mostra no monitor 1, com a cor que ela acende. */
function lightBarEntry(scene: Scene): PartEntry[] {
  if (!lightBarAsked(scene)) return [];
  const color = lightBarColor(scene) ?? undefined;
  return [{ key: "monitor:barra_luz", produtoId: LIGHT_BAR_PRODUCT_ID, expected: "monitor_light_bar", quantity: 1, color }];
}

function monitorNote(portrait: boolean, shown: boolean): Pick<PartEntry, "note"> {
  if (!shown) return { note: " (não coube na mesa)" };
  return portrait ? { note: " (retrato)" } : {};
}

function colorableEntry(
  item: ItemOf<"teclado" | "mouse" | "tapete" | "cadeira"> | undefined,
  expected: CategoryId,
): PartEntry[] {
  if (!item) return [];
  const entry: PartEntry = { key: item.slot, produtoId: item.produto_id, expected, quantity: 1, color: item.cor };
  return [item.slot === "teclado" && item.formato ? { ...entry, keyboardFormat: item.formato } : entry];
}

/** O apoio de pulso, logo depois do teclado, quando aparece na cena, com a cor escolhida. */
function wristRestEntry(scene: Scene, lookup: ProductLookup): PartEntry[] {
  if (!wristRestShown(scene, lookup)) return [];
  const color = findItem(scene, "teclado")?.apoio_pulso?.cor;
  return [{ key: "teclado:apoio_pulso", produtoId: WRIST_REST_PRODUCT_ID, expected: "wrist_rest", quantity: 1, color }];
}

function extraEntries(scene: Scene): PartEntry[] {
  return scene.itens
    .filter((item): item is ItemOf<"extra"> => item.slot === "extra")
    .map((item, index) => ({
      // Com a posição: uma cena vinda de fora pode repetir o mesmo extra.
      key: `extra:${index}:${item.produto_id}`,
      produtoId: item.produto_id,
      expected: null,
      quantity: 1,
      color: item.cor,
    }));
}

/**
 * No fim dos extras, o que a cena põe sozinha: a prateleira e o painel
 * hexagonal, quando aparecem na parede (com a cor da tábua e a luz do
 * painel), e as fitas de LED acesas numa linha só ("3× Fita de LED"),
 * contando a da mesa, uma atrás de cada monitor desenhado e a da prateleira,
 * com a cor que elas acendem.
 */
function decorEntries(scene: Scene, lookup: ProductLookup): PartEntry[] {
  const shelf = wallShelfShown(scene, lookup);
  const entries: PartEntry[] = [];
  if (shelf.shelf) {
    const color = scene.prateleira?.cor;
    entries.push({ key: "extra:prateleira", produtoId: WALL_SHELF_PRODUCT_ID, expected: "wall_shelf", quantity: 1, color });
  }
  const panelColor = hexPanelColor(scene);
  if (shelf.panel && panelColor !== null) {
    entries.push({
      key: "extra:painel-hexagonal",
      produtoId: HEX_PANEL_PRODUCT_ID,
      expected: "hex_panel",
      quantity: 1,
      color: panelColor,
    });
  }
  const color = ledStripColor(scene);
  const monitors = shownMonitors(scene, lookup).filter((monitor) => monitor.shown).length;
  const quantity = ledStripQuantity(scene, monitors, shelf.strip);
  if (color !== null && quantity > 0) {
    entries.push({ key: "extra:fitas", produtoId: LED_STRIP_PRODUCT_ID, expected: "led_strip", quantity, color });
  }
  return [...entries, ...roomDecorEntries(scene, lookup)];
}

const ROOM_DECOR_CATEGORIES = { tapete: "rug", banquinho: "stool", painel_ripado: "slat_panel" } as const;

/** O quarto vestido que aparece na cena (o tapete, o banquinho, o painel ripado), com a cor escolhida. */
function roomDecorEntries(scene: Scene, lookup: ProductLookup): PartEntry[] {
  const shown = roomDecorShown(scene, lookup);
  return ROOM_DECOR_PIECES.filter((piece) => shown[piece]).map((piece) => ({
    key: `extra:${piece}`,
    produtoId: ROOM_DECOR_PRODUCT_IDS[piece],
    expected: ROOM_DECOR_CATEGORIES[piece],
    quantity: 1,
    color: scene.decoracao?.[piece]?.cor,
  }));
}

/** Ids na ordem da primeira aparição, com quantas vezes aparecem. */
function countRepeated(ids: readonly string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts];
}
