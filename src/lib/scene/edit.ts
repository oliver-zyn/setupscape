import { KEYBOARD_FORMATS, type KeyboardFormat } from "../models/keyboard-layouts";
import type { ExtraCategoryId } from "../pieces/categories";
import { fitInterior } from "../pieces/interior";
import {
  CASE_FAN_COUNTS,
  CASE_SIDES,
  CASE_SIZES,
  CASE_STYLES,
  caseHasFans,
  caseHasSideChoice,
  CHAIR_TYPES,
  DEFAULT_CASE_FANS,
  DEFAULT_CHAIR_TYPE,
  DEFAULT_DESKMAT_SIZE,
  DEFAULT_GPU_FANS,
  DEFAULT_KEYBOARD_FORMAT,
  DEFAULT_MONITOR_FORMAT,
  DEFAULT_MONITOR_SIZES,
  DESKMAT_SIZES,
  EXTRA_TYPE_INFO,
  EXTRA_TYPES,
  extraVariantOf,
  formatAllowsPortrait,
  GPU_FAN_COUNTS,
  hasVariants,
  MONITOR_FORMAT_LABELS,
  MONITOR_FORMATS,
  MONITOR_SIZES,
  variantIdsOf,
  type CaseFanCount,
  type CaseSide,
  type CaseSize,
  type CaseStyle,
  type ChairType,
  type DeskmatSize,
  type ExtraType,
  type GpuFanCount,
  type MonitorFormat,
} from "../pieces/options";
import { DESK_MODEL_IDS, DRAWERS_DESK, isDeskModelId, resolveDeskModel, type DeskModelId } from "./desks";
import { isLedStripPlace, ledStripsOn, type LedStripPlace } from "./led-strips";
import { monitorItems, type MonitorIndex, type MonitorItem } from "./monitors";
import {
  DEFAULT_ROOM_LIGHT_INTENSITY,
  LIGHT_BAR_FOLLOWS_ROOM,
  PC_RGB_FOLLOWS_ROOM,
  ROOM_DECOR_PIECES,
  ROOM_LIGHT_INTENSITY_RANGE,
  SCENE_LIGHTS,
  type ItemOf,
  type LightBarColor,
  type PcRgb,
  type RoomDecorPiece,
  type Scene,
  type SceneItem,
  type SceneLight,
  type SceneWallShelf,
} from "./schema";
import {
  DESKMAT_PATTERNS,
  DRAWER_SIDES,
  MONITOR_ORIENTATIONS,
  MONITOR_STANDS,
  MONITOR_WALLPAPERS,
  PC_POSITIONS,
  SCENE_SURFACES,
  SECOND_MONITOR_SIDES,
  SLOTS,
  type DeskmatPattern,
  type DrawerSide,
  type MonitorOrientation,
  type MonitorStand,
  type MonitorWallpaper,
  type PcPosition,
  type SceneSurface,
  type SecondMonitorSide,
  type SlotId,
} from "./slots";

/**
 * Edição da cena por funções puras: cada uma recebe uma cena válida e devolve
 * outra, sem mexer na entrada. O resultado sempre passa em `parseScene`.
 * Argumento inválido (opção ou cor fora do formato, item que não existe)
 * lança `SceneEditError`. Edição sem efeito (remover o que não existe,
 * repetir o valor atual) devolve a própria `scene`, o mesmo objeto. A opção
 * padrão de um campo opcional tira o campo: a cena fica como sem a escolha.
 */
export class SceneEditError extends Error {
  override name = "SceneEditError";
}

/** Slots de um item só, escolhidos direto no painel. */
export type MainSlotId = Exclude<SlotId, "extra">;
/** Slots de um item só com uma cor (a dos monitores é de cada um, `setMonitorColor`). */
export type ColorableSlotId = Exclude<MainSlotId, "monitor">;

/**
 * Como o extra se apoia: `topo`, em cima da mesa ou da prateleira (e de pé
 * no chão, se o chão é permitido); `pendurado`, sob a prateleira; `parede`,
 * na parede de fundo; `chao`, só no chão. Os acessórios da rodada 3b têm
 * lugares próprios: `par`, uma caixa de som de cada lado dos monitores;
 * `borda`, preso na borda de trás do tampo, ao lado dos monitores; `monitor`,
 * no topo do monitor 1; `pendente`, num encaixe de cima da prateleira, com
 * os ramos caindo à frente da borda; `prego`, pendurado num prego na parede
 * de fundo (ou na da esquerda, se a de fundo não tem lugar), na altura
 * própria, como o apanhador de sonhos.
 */
export type ExtraMount =
  | "topo"
  | "pendurado"
  | "parede"
  | "chao"
  | "par"
  | "borda"
  | "monitor"
  | "pendente"
  | "prego";

export interface ExtraPlacementRule {
  /** Onde o extra entra sem escolha, e onde fica a cena sem `superficie`. */
  padrao: SceneSurface;
  /** Onde a pessoa pode pôr, a padrão primeiro: a ordem das opções de "Onde fica". */
  permitidas: readonly SceneSurface[];
  encaixe: ExtraMount;
}

const ON_TOP = { padrao: "mesa", permitidas: ["mesa", "prateleira"], encaixe: "topo" } as const;

/**
 * Onde cada categoria de extra pode ficar. Uma categoria nova de extra entra
 * aqui (e em `pieces/categories.ts`, e nas caixas de `assembly-body.ts`).
 * Cabe ou não pelo tamanho, a montagem decide (`assembly-extras.ts`). Caixas
 * de som, microfone e webcam ficam "na mesa", mas num lugar próprio
 * (`encaixe`), sem superfície nova gravada na cena.
 */
export const EXTRA_PLACEMENTS = {
  headset: ON_TOP,
  lamp: ON_TOP,
  plant: { padrao: "chao", permitidas: ["chao", "mesa", "prateleira"], encaixe: "topo" },
  poster: { padrao: "parede", permitidas: ["parede"], encaixe: "parede" },
  clock: ON_TOP,
  speaker: { padrao: "mesa", permitidas: ["mesa"], encaixe: "par" },
  mic_arm: { padrao: "mesa", permitidas: ["mesa"], encaixe: "borda" },
  webcam: { padrao: "mesa", permitidas: ["mesa"], encaixe: "monitor" },
  headset_stand: ON_TOP,
  gamepad: ON_TOP,
  figure: ON_TOP,
  dreamcatcher: { padrao: "parede", permitidas: ["parede"], encaixe: "prego" },
  star_projector: ON_TOP,
} as const satisfies Readonly<Record<ExtraCategoryId, ExtraPlacementRule>>;

/**
 * Modelos que ficam num lugar diferente do resto da categoria: o cacto
 * (`plant_shelf`) é pequeno, de mesa ou prateleira; a planta pendente, só na
 * prateleira, com os ramos caindo. A luminária cogumelo (`lamp_small`) fica
 * onde as outras luminárias ficam.
 */
const EXTRA_MODEL_PLACEMENTS: Readonly<Record<string, { categoria: ExtraCategoryId; rule: ExtraPlacementRule }>> = {
  plant_shelf: { categoria: "plant", rule: ON_TOP },
  plant_hanging: { categoria: "plant", rule: { padrao: "prateleira", permitidas: ["prateleira"], encaixe: "pendente" } },
};

/** O tipo e a variante de um extra (o da cena ou o que vai entrar): o que decide o modelo e o lugar. */
export interface ExtraChoice {
  tipo: ExtraType;
  variante?: string;
}

const MAIN_SLOT_IDS: readonly MainSlotId[] = ["pc", "monitor", "teclado", "mouse", "tapete", "cadeira"];
const COLORABLE_SLOT_IDS: readonly ColorableSlotId[] = ["pc", "teclado", "mouse", "tapete", "cadeira"];
/** Limite do editor: até 12 extras. O schema da cena aceita mais (`SCENE_SLOT_LIMITS.extra`). */
const MAX_EXTRAS = SLOTS.extra.maxItems;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

/**
 * A regra de lugar do extra: a do modelo (`modelId`), se ele tem regra
 * própria nessa categoria; senão a da categoria.
 */
export function extraRuleOf(categoria: ExtraCategoryId, modelId?: string | null): ExtraPlacementRule {
  const own = modelId ? EXTRA_MODEL_PLACEMENTS[modelId] : undefined;
  return own && own.categoria === categoria ? own.rule : EXTRA_PLACEMENTS[categoria];
}

/** A regra de lugar do extra pelo tipo e pela variante (o modelo dela). */
export function extraRule({ tipo, variante }: ExtraChoice): ExtraPlacementRule {
  return extraRuleOf(EXTRA_TYPE_INFO[tipo].categoria, extraVariantOf(tipo, variante).modelId);
}

/**
 * Onde o extra fica: a `superficie` gravada, se a regra dele aceita; senão (sem
 * o campo, ou um valor que a regra não aceita) a padrão da regra.
 */
export function extraSurfaceOf(
  categoria: ExtraCategoryId,
  superficie: SceneSurface | undefined,
  modelId?: string | null,
): SceneSurface {
  const rule = extraRuleOf(categoria, modelId);
  return superficie !== undefined && rule.permitidas.includes(superficie) ? superficie : rule.padrao;
}

/** Onde o extra da cena fica (`extraSurfaceOf` pelo tipo e pela variante). */
export function extraSurface(extra: ExtraChoice & { superficie?: SceneSurface }): SceneSurface {
  const rule = extraRule(extra);
  return extra.superficie !== undefined && rule.permitidas.includes(extra.superficie) ? extra.superficie : rule.padrao;
}

/** Os extras da cena, na ordem: a posição de cada um nesta lista é o índice dele. */
export function extraItems(scene: Scene): ItemOf<"extra">[] {
  return scene.itens.filter((item): item is ItemOf<"extra"> => item.slot === "extra");
}

/**
 * O item novo de cada slot, nas opções padrão: o que "Adicionar" põe. O
 * gabinete é a torre média clássica, com a placa de vídeo de 2 ventoinhas e
 * o interior padrão (sem o campo: `pieces/interior.ts`); o monitor, o plano de 27"; o teclado,
 * o completo; o tapete, o desk mat de 90 × 40 cm; a cadeira, a gamer. A cor
 * fica sem escolha (a padrão da peça).
 */
export function defaultItem(slot: MainSlotId): SceneItem {
  switch (slot) {
    case "pc":
      // O PC novo acende na cor da luz do quarto; a cor própria fica em "Mais opções".
      return { slot, tamanho: "medio", rgb: PC_RGB_FOLLOWS_ROOM, placa_de_video: { ventoinhas: DEFAULT_GPU_FANS } };
    case "monitor":
      return {
        slot,
        formato: DEFAULT_MONITOR_FORMAT,
        tamanho: DEFAULT_MONITOR_SIZES[DEFAULT_MONITOR_FORMAT],
        orientacao: "paisagem",
      };
    case "teclado":
      return { slot, formato: DEFAULT_KEYBOARD_FORMAT };
    case "mouse":
      return { slot };
    case "tapete":
      return { slot, tamanho: DEFAULT_DESKMAT_SIZE };
    case "cadeira":
      return { slot, tipo: DEFAULT_CHAIR_TYPE };
  }
}

/** Põe a peça padrão do slot (`defaultItem`); com o slot já ocupado, não muda nada. */
export function addSlotItem(scene: Scene, slot: MainSlotId): Scene {
  checkOneOf(slot, MAIN_SLOT_IDS, "slot inválido");
  if (findItem(scene, slot)) {
    return scene;
  }
  return { ...scene, itens: [...scene.itens, defaultItem(slot)] };
}

/** Tira o item do slot; tirar os monitores leva a barra de luz junto (`withoutLightBarIfNoMonitor`). */
export function removeSlotItem(scene: Scene, slot: MainSlotId): Scene {
  checkOneOf(slot, MAIN_SLOT_IDS, "slot inválido");
  return withoutLightBarIfNoMonitor(withoutItems(scene, (item) => item.slot === slot));
}

/** Cor do item do slot (`null` volta à cor padrão da peça). No PC, a do gabinete. */
export function setSlotColor(scene: Scene, slot: ColorableSlotId, cor: string | null): Scene {
  checkOneOf(slot, COLORABLE_SLOT_IDS, "slot sem cor");
  const item = findItem(scene, slot);
  if (!item) {
    throw new SceneEditError(`ponha a peça do slot "${slot}" antes da cor`);
  }
  return replaceItem(scene, item, withColor(item, cor));
}

// --- Gabinete e placa de vídeo ---------------------------------------------------------

/**
 * O gabinete sem as escolhas que o modelo dele não tem: o estilo fora da
 * torre média, a lateral fechada no panorâmico, as ventoinhas no gabinete
 * sem ventoinhas à mostra e o interior que não cabe nele (`fitInterior`).
 */
function fittingCase(pc: ItemOf<"pc">): ItemOf<"pc"> {
  const next = { ...pc };
  if (next.tamanho !== "medio") delete next.estilo;
  if (!caseHasSideChoice(next)) delete next.lateral;
  if (!caseHasFans(next)) delete next.ventoinhas;
  return fitInterior(next);
}

/** O tamanho do gabinete. Fora da torre média, o estilo sai; o que o modelo novo não tem também. */
export function setCaseSize(scene: Scene, tamanho: CaseSize): Scene {
  checkOneOf(tamanho, CASE_SIZES, "tamanho do gabinete inválido");
  const pc = requirePc(scene);
  return pc.tamanho === tamanho ? scene : replaceItem(scene, pc, fittingCase({ ...pc, tamanho }));
}

/** O estilo da torre média; "classico" tira o campo. */
export function setCaseStyle(scene: Scene, estilo: CaseStyle): Scene {
  checkOneOf(estilo, CASE_STYLES, "estilo do gabinete inválido");
  const pc = requirePc(scene);
  if (pc.tamanho !== "medio") {
    throw new SceneEditError("o estilo só existe na torre média");
  }
  if ((pc.estilo ?? "classico") === estilo) {
    return scene;
  }
  const next = { ...pc };
  delete next.estilo;
  return replaceItem(scene, pc, fittingCase(estilo === "classico" ? next : { ...next, estilo }));
}

/** A lateral do gabinete; "vidro" tira o campo. O panorâmico só tem vidro. */
export function setCaseSide(scene: Scene, lateral: CaseSide): Scene {
  checkOneOf(lateral, CASE_SIDES, "lateral do gabinete inválida");
  const pc = requirePc(scene);
  if ((pc.lateral ?? "vidro") === lateral) {
    return scene;
  }
  if (!caseHasSideChoice(pc)) {
    throw new SceneEditError("o panorâmico só tem a lateral de vidro");
  }
  const next = { ...pc };
  delete next.lateral;
  return replaceItem(scene, pc, lateral === "vidro" ? next : { ...next, lateral });
}

/** Quantas ventoinhas aparecem na frente (0 a 3); 3 tira o campo. Só nos gabinetes que as têm. */
export function setCaseFans(scene: Scene, ventoinhas: CaseFanCount): Scene {
  checkOneOf(ventoinhas, CASE_FAN_COUNTS, "ventoinhas do gabinete inválidas");
  const pc = requirePc(scene);
  if ((pc.ventoinhas ?? DEFAULT_CASE_FANS) === ventoinhas) {
    return scene;
  }
  if (!caseHasFans(pc)) {
    throw new SceneEditError("este gabinete não tem ventoinhas à mostra");
  }
  const next = { ...pc };
  delete next.ventoinhas;
  return replaceItem(scene, pc, ventoinhas === DEFAULT_CASE_FANS ? next : { ...next, ventoinhas });
}

/** Põe (com 2 ventoinhas) ou tira a placa de vídeo do PC. Tirar leva a cor dela. */
export function setGpu(scene: Scene, on: boolean): Scene {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se a placa de vídeo entra (true) ou sai (false)");
  }
  const pc = requirePc(scene);
  if ((pc.placa_de_video !== undefined) === on) {
    return scene;
  }
  const next = { ...pc };
  delete next.placa_de_video;
  return replaceItem(scene, pc, on ? { ...next, placa_de_video: { ventoinhas: DEFAULT_GPU_FANS } } : next);
}

/** O PC e a placa de vídeo dele; sem um dos dois, `SceneEditError`. */
export function requireGpu(scene: Scene): { pc: ItemOf<"pc">; gpu: NonNullable<ItemOf<"pc">["placa_de_video"]> } {
  const pc = requirePc(scene);
  if (!pc.placa_de_video) {
    throw new SceneEditError("o PC está sem placa de vídeo: ponha a placa antes");
  }
  return { pc, gpu: pc.placa_de_video };
}

/** As ventoinhas da placa de vídeo: 1, 2 ou 3 (a de turbina vira a de ventoinhas). */
export function setGpuFans(scene: Scene, ventoinhas: GpuFanCount): Scene {
  checkOneOf(ventoinhas, GPU_FAN_COUNTS, "ventoinhas da placa de vídeo inválidas");
  const { pc, gpu } = requireGpu(scene);
  if (gpu.ventoinhas === ventoinhas && !gpu.turbina) {
    return scene;
  }
  const next = { ...gpu, ventoinhas };
  delete next.turbina;
  return replaceItem(scene, pc, { ...pc, placa_de_video: next });
}

/** Cor da placa de vídeo (`null` volta à padrão). */
export function setGpuColor(scene: Scene, cor: string | null): Scene {
  const { pc, gpu } = requireGpu(scene);
  const next = withColor(gpu, cor);
  return next === gpu ? scene : replaceItem(scene, pc, { ...pc, placa_de_video: next });
}

/**
 * Onde fica o gabinete (`null`: o automático, sem o campo). A posição na mesa
 * que não cabe fica gravada: a montagem põe o gabinete no automático até ela
 * voltar a caber.
 */
export function setPcPosition(scene: Scene, posicao: PcPosition | null): Scene {
  if (posicao !== null) checkOneOf(posicao, PC_POSITIONS, "posição do gabinete inválida");
  const pc = requirePc(scene);
  if ((pc.posicao ?? null) === posicao) {
    return scene;
  }
  const next: ItemOf<"pc"> = { ...pc };
  delete next.posicao;
  return replaceItem(scene, pc, posicao === null ? next : { ...next, posicao });
}

/**
 * Cor do RGB das ventoinhas e das faixas do gabinete: uma cor `#rrggbb`,
 * `ambiente` (segue a luz do quarto) ou `null` (o azul padrão, sem o campo).
 * Trocar o tamanho ou o estilo do gabinete mantém a escolha.
 */
export function setPcRgb(scene: Scene, rgb: PcRgb | null): Scene {
  const normalized = rgb === null || rgb === PC_RGB_FOLLOWS_ROOM ? rgb : normalizeColor(rgb);
  const pc = requirePc(scene);
  if ((pc.rgb ?? null) === normalized) {
    return scene;
  }
  const next = { ...pc };
  delete next.rgb;
  return replaceItem(scene, pc, normalized === null ? next : { ...next, rgb: normalized });
}

// --- Monitores ----------------------------------------------------------------------

/**
 * O formato do monitor `index`; sem monitor nenhum, o 0 entra nesse formato.
 * As polegadas ficam se o formato novo as tem; senão, as padrão dele. Fora
 * do plano, o retrato volta para paisagem.
 */
export function setMonitorFormat(scene: Scene, index: MonitorIndex, formato: MonitorFormat): Scene {
  checkOneOf(formato, MONITOR_FORMATS, "formato do monitor inválido");
  const current = monitorAt(scene, index);
  if (!current) {
    if (index === 0) {
      const added: SceneItem = {
        slot: "monitor",
        formato,
        tamanho: DEFAULT_MONITOR_SIZES[formato],
        orientacao: "paisagem",
      };
      return { ...scene, itens: [...scene.itens, added] };
    }
    throw new SceneEditError("adicione o segundo monitor antes de escolher o formato dele");
  }
  if (current.formato === formato) {
    return scene;
  }
  const tamanho = MONITOR_SIZES[formato].includes(current.tamanho) ? current.tamanho : DEFAULT_MONITOR_SIZES[formato];
  const orientacao = formatAllowsPortrait(formato) ? current.orientacao : "paisagem";
  return replaceItem(scene, current, { ...current, formato, tamanho, orientacao });
}

/** As polegadas do monitor `index`, entre as do formato dele. */
export function setMonitorSize(scene: Scene, index: MonitorIndex, tamanho: number): Scene {
  const monitor = monitorAt(scene, index);
  if (!monitor) {
    throw new SceneEditError("escolha o monitor antes do tamanho");
  }
  if (!MONITOR_SIZES[monitor.formato].includes(tamanho)) {
    const label = MONITOR_FORMAT_LABELS[monitor.formato].toLowerCase();
    throw new SceneEditError(
      `tamanho inválido para o monitor ${label}: use ${MONITOR_SIZES[monitor.formato].join(", ")} polegadas`,
    );
  }
  return monitor.tamanho === tamanho ? scene : replaceItem(scene, monitor, { ...monitor, tamanho });
}

/** Cor do monitor `index` (`null` volta à padrão). */
export function setMonitorColor(scene: Scene, index: MonitorIndex, cor: string | null): Scene {
  const monitor = monitorAt(scene, index);
  if (!monitor) {
    throw new SceneEditError("escolha o monitor antes da cor");
  }
  return replaceItem(scene, monitor, withColor(monitor, cor));
}

/**
 * O segundo monitor entra logo depois do principal, como uma cópia dele em
 * paisagem (o formato, as polegadas e a cor), no mesmo suporte (no braço, o
 * principal e ele dividem o duplo) e com o mesmo papel de parede (o par
 * começa combinando; cada um troca o seu). Com dois, não muda nada.
 */
export function addSecondMonitor(scene: Scene): Scene {
  const monitors = monitorItems(scene);
  const [first] = monitors;
  if (!first) {
    throw new SceneEditError("escolha um monitor antes do segundo");
  }
  if (monitors.length > 1) {
    return scene;
  }
  const second: SceneItem = {
    slot: "monitor",
    formato: first.formato,
    tamanho: first.tamanho,
    ...(first.cor === undefined ? {} : { cor: first.cor }),
    orientacao: "paisagem",
    ...standOf(first),
    ...wallpaperOf(first),
  };
  const at = scene.itens.indexOf(first) + 1;
  return { ...scene, itens: [...scene.itens.slice(0, at), second, ...scene.itens.slice(at)] };
}

/**
 * Tira o monitor `index`; sem o principal, o segundo passa a ser o principal
 * (e a barra de luz vai com ele), sem o `lado`, que é só do segundo. Tirar o
 * último leva a barra junto.
 */
export function removeMonitor(scene: Scene, index: MonitorIndex): Scene {
  const monitor = monitorAt(scene, index);
  if (!monitor) {
    return scene;
  }
  const without = withoutItems(scene, (item) => item === monitor);
  const [main] = monitorItems(without);
  return withoutLightBarIfNoMonitor(main?.lado === undefined ? without : replaceItem(without, main, withoutSide(main)));
}

/**
 * De que lado do principal fica o segundo monitor. "direita" tira o campo: a
 * cena fica igual à de antes da escolha. Só com o segundo na cena.
 */
export function setSecondMonitorSide(scene: Scene, lado: SecondMonitorSide): Scene {
  checkOneOf(lado, SECOND_MONITOR_SIDES, "lado do segundo monitor inválido");
  const second = monitorAt(scene, 1);
  if (!second) {
    throw new SceneEditError("adicione o segundo monitor antes de escolher o lado dele");
  }
  if (lado === "direita" ? second.lado === undefined : second.lado === lado) {
    return scene;
  }
  return replaceItem(scene, second, lado === "direita" ? withoutSide(second) : { ...withoutSide(second), lado });
}

/** O monitor sem o campo `lado`. */
function withoutSide(monitor: MonitorItem): MonitorItem {
  const next = { ...monitor };
  delete next.lado;
  return next;
}

/** Paisagem ou retrato no monitor `index`; só o plano vai para retrato. */
export function setMonitorOrientation(
  scene: Scene,
  index: MonitorIndex,
  orientacao: MonitorOrientation,
): Scene {
  checkOneOf(orientacao, MONITOR_ORIENTATIONS, "orientação inválida");
  const monitor = monitorAt(scene, index);
  if (!monitor) {
    throw new SceneEditError("escolha o monitor antes da orientação");
  }
  if (monitor.orientacao === orientacao) {
    return scene;
  }
  if (orientacao === "retrato" && !formatAllowsPortrait(monitor.formato)) {
    throw new SceneEditError("só o monitor plano fica em retrato");
  }
  return replaceItem(scene, monitor, { ...monitor, orientacao });
}

// --- Teclado, tapete e cadeira -----------------------------------------------------------

/** Formato do teclado: o modelo 3D, a largura e o lugar do mouse seguem ele. */
export function setKeyboardFormat(scene: Scene, formato: KeyboardFormat): Scene {
  checkOneOf(formato, KEYBOARD_FORMATS, "formato inválido");
  const keyboard = findItem(scene, "teclado");
  if (!keyboard) {
    throw new SceneEditError("ponha um teclado antes do formato");
  }
  return keyboard.formato === formato ? scene : replaceItem(scene, keyboard, { ...keyboard, formato });
}

/** Tamanho do tapete: a cor e o desenho ficam (é o mesmo tapete, maior ou menor). */
export function setDeskmatSize(scene: Scene, tamanho: DeskmatSize): Scene {
  checkOneOf(tamanho, DESKMAT_SIZES, "tamanho do tapete inválido");
  const deskmat = findItem(scene, "tapete");
  if (!deskmat) {
    throw new SceneEditError("ponha um mousepad ou desk mat antes do tamanho");
  }
  return deskmat.tamanho === tamanho ? scene : replaceItem(scene, deskmat, { ...deskmat, tamanho });
}

/** Gamer ou ergonômica; a cor escolhida fica. */
export function setChairType(scene: Scene, tipo: ChairType): Scene {
  checkOneOf(tipo, CHAIR_TYPES, "tipo de cadeira inválido");
  const chair = findItem(scene, "cadeira");
  if (!chair) {
    throw new SceneEditError("ponha uma cadeira antes do tipo");
  }
  return chair.tipo === tipo ? scene : replaceItem(scene, chair, { ...chair, tipo });
}

// --- Extras -------------------------------------------------------------------------

/**
 * Acrescenta um extra do tipo (na variante, sem ela a padrão) na
 * `superficie` (sem ela, a padrão dele), no fim da lista: os que já estão
 * ficam onde estão. O mesmo tipo pode entrar de novo. A variante e a
 * superfície padrão não são gravadas; o extra novo ganha um `id` próprio
 * (`nextExtraId`). Passar de 12 extras é recusado. Se cabe
 * no lugar, quem decide é a montagem: quem chama confere antes
 * (`addExtraWhereItFits`).
 */
export function addExtra(scene: Scene, extra: ExtraChoice, superficie?: SceneSurface): Scene {
  if (typeof extra !== "object" || extra === null) {
    throw new SceneEditError("extra inválido: informe o tipo");
  }
  checkOneOf(extra.tipo, EXTRA_TYPES, "tipo de extra inválido");
  const variante = checkVariant(extra.tipo, extra.variante);
  const choice: ExtraChoice = { tipo: extra.tipo, ...variantField(extra.tipo, variante) };
  const rule = extraRule(choice);
  const target = checkSurface(choice, superficie ?? rule.padrao);
  if (extraItems(scene).length >= MAX_EXTRAS) {
    throw new SceneEditError(`a cena já tem ${MAX_EXTRAS} decorações: tire uma antes de pôr outra`);
  }
  const added: SceneItem = { slot: "extra", id: nextExtraId(scene), ...choice, ...surfaceField(rule, target) };
  return { ...scene, itens: [...scene.itens, added] };
}

/**
 * Id do extra novo: `e` mais um número acima do maior já usado na cena (o
 * `id` é a chave estável do extra; os sem id ficam com a chave antiga).
 */
export function nextExtraId(scene: Scene): string {
  const ids = new Set(extraItems(scene).map((extra) => extra.id));
  const used = [...ids].map((id) => /^e(\d+)$/.exec(id ?? "")?.[1]);
  const highest = used.reduce((max, digits) => (digits === undefined ? max : Math.max(max, Number(digits))), 0);
  const next = `e${highest + 1}`;
  if (Number.isSafeInteger(highest + 1) && next.length <= MAX_EXTRA_ID_LENGTH) return next;
  // Um id importado no limite: o menor `eN` livre (são no máximo 12 extras).
  let n = 1;
  while (ids.has(`e${n}`)) n++;
  return `e${n}`;
}

/** O `id` do extra tem até 16 caracteres (o schema). */
const MAX_EXTRA_ID_LENGTH = 16;

/** Tira o extra na posição `index` da lista de extras; fora da lista, não muda nada. */
export function removeExtra(scene: Scene, index: number): Scene {
  const extra = extraItems(scene)[index];
  return extra ? withoutItems(scene, (item) => item === extra) : scene;
}

/**
 * A variante do extra `index` (a padrão tira o campo). A superfície fica se a
 * variante nova a aceita; senão vai para a padrão dela.
 */
export function setExtraVariant(scene: Scene, index: number, variante: string): Scene {
  const extra = extraAt(scene, index);
  if (!hasVariants(extra.tipo)) {
    throw new SceneEditError(`o extra "${extra.tipo}" não tem variante`);
  }
  checkVariant(extra.tipo, variante);
  if (extraVariantOf(extra.tipo, extra.variante).id === variante) {
    return scene;
  }
  const choice: ExtraChoice = { tipo: extra.tipo, ...variantField(extra.tipo, variante) };
  const rule = extraRule(choice);
  const current = extraSurface(extra);
  const target = rule.permitidas.includes(current) ? current : rule.padrao;
  const next: ItemOf<"extra"> = {
    slot: "extra",
    ...(extra.id === undefined ? {} : { id: extra.id }),
    ...choice,
    ...surfaceField(rule, target),
  };
  return replaceItem(scene, extra, extra.cor === undefined ? next : { ...next, cor: extra.cor });
}

/** Cor do extra `index` (`null` volta à padrão da variante). */
export function setExtraColor(scene: Scene, index: number, cor: string | null): Scene {
  const extra = extraAt(scene, index);
  return replaceItem(scene, extra, withColor(extra, cor));
}

/**
 * Leva o extra `index` para outra superfície da regra dele, no mesmo lugar da
 * lista. A padrão tira o campo. Se cabe lá, quem chama confere antes
 * (`moveExtraWhereItFits`).
 */
export function setExtraSurface(scene: Scene, index: number, superficie: SceneSurface): Scene {
  const extra = extraAt(scene, index);
  const rule = extraRule(extra);
  const target = checkSurface(extra, superficie);
  const field = surfaceField(rule, target);
  if (extra.superficie === field.superficie) {
    return scene;
  }
  const next = { ...extra };
  delete next.superficie;
  return replaceItem(scene, extra, { ...next, ...field });
}

function extraAt(scene: Scene, index: number): ItemOf<"extra"> {
  const extra = Number.isInteger(index) ? extraItems(scene)[index] : undefined;
  if (!extra) {
    throw new SceneEditError(`a cena não tem o extra ${describeValue(index)}`);
  }
  return extra;
}

/** A variante, se o tipo a tem; `undefined` passa (a padrão). */
function checkVariant(tipo: ExtraType, variante: string | undefined): string | undefined {
  if (variante === undefined) return undefined;
  if (!variantIdsOf(tipo).includes(variante) || !hasVariants(tipo)) {
    throw new SceneEditError(`variante inválida para o extra "${tipo}": ${describeValue(variante)}`);
  }
  return variante;
}

/** O campo `variante` a gravar: nenhum na padrão (a primeira). */
function variantField(tipo: ExtraType, variante: string | undefined): { variante?: string } {
  return variante === undefined || variante === EXTRA_TYPE_INFO[tipo].variants[0].id ? {} : { variante };
}

/** A superfície, se a regra do extra aceita; senão `SceneEditError`. */
function checkSurface(extra: ExtraChoice, superficie: SceneSurface): SceneSurface {
  checkOneOf(superficie, SCENE_SURFACES, "superfície inválida");
  if (!extraRule(extra).permitidas.includes(superficie)) {
    throw new SceneEditError(`o extra "${extra.tipo}" não fica na superfície "${superficie}"`);
  }
  return superficie;
}

/** O campo `superficie` a gravar: nenhum na padrão da regra. */
function surfaceField(rule: ExtraPlacementRule, superficie: SceneSurface): { superficie?: SceneSurface } {
  return superficie === rule.padrao ? {} : { superficie };
}

// --- Apoio de pulso e tapete -----------------------------------------------------------

/**
 * Liga ou tira o apoio de pulso do teclado. Tirar leva a cor dele. Se cabe
 * na mesa, quem decide é a montagem (`wristRestFit`): o apoio que não cabe
 * fica guardado e o painel avisa.
 */
export function setWristRest(scene: Scene, on: boolean): Scene {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se o apoio de pulso entra (true) ou sai (false)");
  }
  const keyboard = findItem(scene, "teclado");
  if (!keyboard) {
    throw new SceneEditError("ponha um teclado antes do apoio de pulso");
  }
  if ((keyboard.apoio_pulso !== undefined) === on) {
    return scene;
  }
  const next = { ...keyboard };
  delete next.apoio_pulso;
  return replaceItem(scene, keyboard, on ? { ...next, apoio_pulso: {} } : next);
}

/** Cor do apoio de pulso; só com ele ligado. */
export function setWristRestColor(scene: Scene, cor: string): Scene {
  const normalized = normalizeColor(cor);
  const keyboard = findItem(scene, "teclado");
  if (keyboard?.apoio_pulso === undefined) {
    throw new SceneEditError("o teclado está sem apoio de pulso: ligue o apoio antes de escolher a cor");
  }
  return normalized === keyboard.apoio_pulso.cor
    ? scene
    : replaceItem(scene, keyboard, { ...keyboard, apoio_pulso: { ...keyboard.apoio_pulso, cor: normalized } });
}

/** "Cor original": o apoio de pulso volta à cor padrão. */
export function resetWristRestColor(scene: Scene): Scene {
  const keyboard = findItem(scene, "teclado");
  if (keyboard?.apoio_pulso?.cor === undefined) {
    return scene;
  }
  return replaceItem(scene, keyboard, { ...keyboard, apoio_pulso: withColor(keyboard.apoio_pulso, null) });
}

/**
 * Desenho na face de cima do tapete. "liso" tira o campo: a cena fica igual
 * à de antes do desenho.
 */
export function setDeskmatPattern(scene: Scene, desenho: DeskmatPattern): Scene {
  checkOneOf(desenho, DESKMAT_PATTERNS, "desenho do tapete inválido");
  const deskmat = findItem(scene, "tapete");
  if (!deskmat) {
    throw new SceneEditError("ponha um mousepad ou desk mat antes do desenho");
  }
  const target = desenho === "liso" ? undefined : desenho;
  if (deskmat.desenho === target) {
    return scene;
  }
  const next = { ...deskmat };
  delete next.desenho;
  return replaceItem(scene, deskmat, target === undefined ? next : { ...next, desenho: target });
}

// --- Quarto, mesa e luzes ------------------------------------------------------------

/** A luz em que o setup abre (`luz`): de dia ou de noite. */
export function setSceneLight(scene: Scene, luz: SceneLight): Scene {
  checkOneOf(luz, SCENE_LIGHTS, "luz da cena inválida");
  return scene.luz === luz ? scene : { ...scene, luz };
}

export function setWallColor(scene: Scene, cor: string): Scene {
  const corParede = normalizeColor(cor);
  return corParede === scene.quarto.cor_parede
    ? scene
    : { ...scene, quarto: { ...scene.quarto, cor_parede: corParede } };
}

/**
 * Cor da luz do quarto. Sem luz colorida ainda, liga com a intensidade
 * padrão; com uma, troca só a cor e mantém a intensidade escolhida.
 */
export function setRoomLightColor(scene: Scene, cor: string): Scene {
  const normalized = normalizeColor(cor);
  if (normalized === scene.ambiente?.cor) {
    return scene;
  }
  const intensidade = scene.ambiente?.intensidade ?? DEFAULT_ROOM_LIGHT_INTENSITY;
  return { ...scene, ambiente: { cor: normalized, intensidade } };
}

/** Intensidade da luz do quarto, de 0 a 1; só existe com uma cor escolhida. */
export function setRoomLightIntensity(scene: Scene, intensidade: number): Scene {
  const { min, max } = ROOM_LIGHT_INTENSITY_RANGE;
  if (typeof intensidade !== "number" || !(intensidade >= min && intensidade <= max)) {
    throw new SceneEditError(`intensidade da luz do quarto inválida: use um número de ${min} a ${max}`);
  }
  if (!scene.ambiente) {
    throw new SceneEditError("o quarto está sem luz colorida: escolha uma cor antes da intensidade");
  }
  return intensidade === scene.ambiente.intensidade
    ? scene
    : { ...scene, ambiente: { ...scene.ambiente, intensidade } };
}

/** "Sem luz colorida": tira o campo, e a cena volta a ser como antes dele. */
export function removeRoomLight(scene: Scene): Scene {
  if (!scene.ambiente) {
    return scene;
  }
  const next = { ...scene };
  delete next.ambiente;
  return next;
}

/**
 * Liga ou apaga a fita de LED de um lugar (sob a mesa, atrás do monitor ou
 * na borda da prateleira). A de trás do monitor só liga com um monitor na
 * cena; a da prateleira, com a prateleira. Apagar a última tira o campo, com
 * a cor junto: a cena volta a ser como sem fitas.
 */
export function setLedStrip(scene: Scene, place: LedStripPlace, on: boolean): Scene {
  if (!isLedStripPlace(place)) {
    throw new SceneEditError(`lugar da fita inválido: "${String(place)}"`);
  }
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se a fita liga (true) ou apaga (false)");
  }
  const current = scene.fitas ?? {};
  if ((current[place] === true) === on) {
    return scene;
  }
  if (on && place === "monitor" && monitorItems(scene).length === 0) {
    throw new SceneEditError("a cena está sem monitor: escolha um monitor antes da fita atrás dele");
  }
  if (on && place === "prateleira" && scene.prateleira === undefined) {
    throw new SceneEditError("a cena está sem prateleira: ponha a prateleira antes da fita na borda dela");
  }
  const fitas = { ...current };
  if (on) {
    fitas[place] = true;
  } else {
    delete fitas[place];
  }
  if (fitas.mesa !== true && fitas.monitor !== true && fitas.prateleira !== true) {
    const next = { ...scene };
    delete next.fitas;
    return next;
  }
  return { ...scene, fitas };
}

/** Cor própria das fitas; só com alguma fita acesa. */
export function setLedStripColor(scene: Scene, cor: string): Scene {
  const normalized = normalizeColor(cor);
  if (!scene.fitas || !ledStripsOn(scene)) {
    throw new SceneEditError("a cena está sem fitas de LED: ligue uma fita antes de escolher a cor");
  }
  return normalized === scene.fitas.cor ? scene : { ...scene, fitas: { ...scene.fitas, cor: normalized } };
}

/** "Seguir a luz do quarto": tira a cor própria das fitas. */
export function followRoomLightWithStrips(scene: Scene): Scene {
  if (scene.fitas?.cor === undefined) {
    return scene;
  }
  const fitas = { ...scene.fitas };
  delete fitas.cor;
  return { ...scene, fitas };
}

/**
 * Põe ou tira a prateleira da parede de fundo. Tirar leva junto o painel
 * hexagonal, as cores e a fita da borda dela (se era a última fita, as fitas
 * saem da cena): a cena volta a ser como sem prateleira.
 */
export function setWallShelf(scene: Scene, on: boolean): Scene {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se a prateleira entra (true) ou sai (false)");
  }
  if ((scene.prateleira !== undefined) === on) {
    return scene;
  }
  if (on) {
    return { ...scene, prateleira: {} };
  }
  const next = { ...scene };
  delete next.prateleira;
  return next.fitas?.prateleira === true ? setLedStrip(next, "prateleira", false) : next;
}

function requireWallShelf(scene: Scene): SceneWallShelf {
  if (!scene.prateleira) {
    throw new SceneEditError("a cena está sem prateleira: ponha a prateleira antes");
  }
  return scene.prateleira;
}

/** Cor da tábua da prateleira; só com a prateleira na cena. */
export function setWallShelfColor(scene: Scene, cor: string): Scene {
  const normalized = normalizeColor(cor);
  const shelf = requireWallShelf(scene);
  return normalized === shelf.cor ? scene : { ...scene, prateleira: { ...shelf, cor: normalized } };
}

/** "Cor original": a prateleira volta ao branco padrão. */
export function resetWallShelfColor(scene: Scene): Scene {
  if (scene.prateleira?.cor === undefined) {
    return scene;
  }
  const prateleira = { ...scene.prateleira };
  delete prateleira.cor;
  return { ...scene, prateleira };
}

/**
 * Liga ou apaga o painel hexagonal sob a prateleira (só com ela na cena).
 * Apagar tira a cor do painel junto.
 */
export function setHexPanel(scene: Scene, on: boolean): Scene {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se o painel liga (true) ou apaga (false)");
  }
  if ((scene.prateleira?.painel === true) === on) {
    return scene;
  }
  const shelf = requireWallShelf(scene);
  if (on) {
    return { ...scene, prateleira: { ...shelf, painel: true } };
  }
  const prateleira = { ...shelf };
  delete prateleira.painel;
  delete prateleira.cor_painel;
  return { ...scene, prateleira };
}

/** Cor própria do painel hexagonal; só com o painel ligado. */
export function setHexPanelColor(scene: Scene, cor: string): Scene {
  const normalized = normalizeColor(cor);
  if (scene.prateleira?.painel !== true) {
    throw new SceneEditError("a cena está sem o painel hexagonal: ligue o painel antes de escolher a cor");
  }
  return normalized === scene.prateleira.cor_painel
    ? scene
    : { ...scene, prateleira: { ...scene.prateleira, cor_painel: normalized } };
}

/** "Seguir a luz do quarto": tira a cor própria do painel. */
export function followRoomLightWithHexPanel(scene: Scene): Scene {
  if (scene.prateleira?.cor_painel === undefined) {
    return scene;
  }
  const prateleira = { ...scene.prateleira };
  delete prateleira.cor_painel;
  return { ...scene, prateleira };
}

/**
 * Põe ou tira uma peça do quarto vestido (o tapete felpudo, o banquinho, o
 * painel ripado). Tirar leva a cor dela; tirar a última tira o campo
 * `decoracao`: a cena volta a ser como sem ele.
 */
export function setRoomDecor(scene: Scene, piece: RoomDecorPiece, on: boolean): Scene {
  requireDecorPiece(piece);
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se a peça entra (true) ou sai (false)");
  }
  if ((scene.decoracao?.[piece] !== undefined) === on) {
    return scene;
  }
  const decoracao = { ...scene.decoracao };
  if (on) {
    return { ...scene, decoracao: { ...decoracao, [piece]: {} } };
  }
  delete decoracao[piece];
  const next: Scene = { ...scene, decoracao };
  if (ROOM_DECOR_PIECES.every((name) => decoracao[name] === undefined)) {
    delete next.decoracao;
  }
  return next;
}

/** Cor de uma peça do quarto vestido; só com ela na cena. */
export function setRoomDecorColor(scene: Scene, piece: RoomDecorPiece, cor: string): Scene {
  requireDecorPiece(piece);
  const normalized = normalizeColor(cor);
  const current = scene.decoracao?.[piece];
  if (current === undefined || scene.decoracao === undefined) {
    throw new SceneEditError("a cena está sem essa peça: ponha a peça antes de escolher a cor");
  }
  return normalized === current.cor
    ? scene
    : { ...scene, decoracao: { ...scene.decoracao, [piece]: { ...current, cor: normalized } } };
}

/** "Cor original": a peça do quarto vestido volta à cor padrão. */
export function resetRoomDecorColor(scene: Scene, piece: RoomDecorPiece): Scene {
  requireDecorPiece(piece);
  const current = scene.decoracao?.[piece];
  if (current?.cor === undefined || scene.decoracao === undefined) {
    return scene;
  }
  const own = { ...current };
  delete own.cor;
  return { ...scene, decoracao: { ...scene.decoracao, [piece]: own } };
}

function requireDecorPiece(piece: unknown): asserts piece is RoomDecorPiece {
  if (!(ROOM_DECOR_PIECES as readonly unknown[]).includes(piece)) {
    throw new SceneEditError(`peça do quarto desconhecida: use ${ROOM_DECOR_PIECES.map((name) => `"${name}"`).join(", ")}`);
  }
}

export function setDeskColor(scene: Scene, cor: string): Scene {
  const corMesa = normalizeColor(cor);
  return corMesa === scene.mesa.cor ? scene : { ...scene, mesa: { ...scene.mesa, cor: corMesa } };
}

/**
 * O lado do gaveteiro da `desk_120_drawers`. "esquerda" tira o campo: a mesa
 * fica igual à de antes da escolha. Só a mesa com gaveteiro aceita "direita".
 */
export function setDrawerSide(scene: Scene, lado: DrawerSide): Scene {
  checkOneOf(lado, DRAWER_SIDES, "lado do gaveteiro inválido");
  if (lado === "direita" && resolveDeskModel(scene.mesa.modelo) !== DRAWERS_DESK) {
    throw new SceneEditError("só a mesa com gaveteiro escolhe o lado dele");
  }
  const current = scene.mesa.gaveteiro;
  if (lado === "esquerda" ? current === undefined : current === lado) {
    return scene;
  }
  const mesa = { ...scene.mesa };
  delete mesa.gaveteiro;
  return { ...scene, mesa: lado === "esquerda" ? mesa : { ...mesa, gaveteiro: lado } };
}

/**
 * Troca o modelo da mesa, mantendo a cor; as peças vão para os encaixes da
 * mesa nova na montagem. Repetir a mesa atual devolve a mesma cena.
 */
export function setDeskModel(scene: Scene, modelo: DeskModelId): Scene {
  if (!isDeskModelId(modelo)) {
    throw new SceneEditError(`mesa inválida: use uma de ${DESK_MODEL_IDS.join(", ")}`);
  }
  return modelo === scene.mesa.modelo ? scene : { ...scene, mesa: { ...scene.mesa, modelo } };
}

/**
 * Põe ou tira a barra de luz no topo do monitor 1 (só com monitor na cena).
 * Tirar leva a cor junto: a cena volta a ser como sem barra.
 */
export function setLightBar(scene: Scene, on: boolean): Scene {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se a barra de luz entra (true) ou sai (false)");
  }
  if ((scene.barra_luz !== undefined) === on) {
    return scene;
  }
  if (!on) {
    return withoutLightBar(scene);
  }
  if (monitorItems(scene).length === 0) {
    throw new SceneEditError("a cena está sem monitor: escolha um monitor antes da barra de luz");
  }
  return { ...scene, barra_luz: {} };
}

/**
 * Cor da barra de luz: uma cor `#rrggbb`, `ambiente` (segue a luz do
 * quarto) ou `null` (a branca quente padrão, sem o campo). Só com a barra.
 */
export function setLightBarColor(scene: Scene, cor: LightBarColor | null): Scene {
  const normalized = cor === null || cor === LIGHT_BAR_FOLLOWS_ROOM ? cor : normalizeColor(cor);
  const bar = scene.barra_luz;
  if (!bar) {
    throw new SceneEditError("a cena está sem barra de luz: ligue a barra antes de escolher a cor");
  }
  if ((bar.cor ?? null) === normalized) {
    return scene;
  }
  return { ...scene, barra_luz: normalized === null ? {} : { cor: normalized } };
}

function withoutLightBar(scene: Scene): Scene {
  if (scene.barra_luz === undefined) return scene;
  const next = { ...scene };
  delete next.barra_luz;
  return next;
}

/** Sem monitor, a barra de luz não tem onde ficar: sai da cena. */
function withoutLightBarIfNoMonitor(scene: Scene): Scene {
  return monitorItems(scene).length === 0 ? withoutLightBar(scene) : scene;
}


/**
 * Pé ou braço para todos os monitores da cena (o suporte vale para o grupo).
 * "pe" tira o campo: a cena fica igual à de antes do braço.
 */
export function setMonitorStand(scene: Scene, suporte: MonitorStand): Scene {
  checkOneOf(suporte, MONITOR_STANDS, "suporte inválido");
  const monitors = monitorItems(scene);
  if (monitors.length === 0) {
    throw new SceneEditError("escolha o monitor antes do suporte");
  }
  const changed = monitors.filter((monitor) => monitor.suporte !== (suporte === "pe" ? undefined : suporte));
  if (changed.length === 0) {
    return scene;
  }
  return {
    ...scene,
    itens: scene.itens.map((item) => {
      if (item.slot !== "monitor" || !changed.includes(item)) return item;
      const next: MonitorItem = { ...item };
      delete next.suporte;
      return suporte === "pe" ? next : { ...next, suporte };
    }),
  };
}

/**
 * O papel de parede do monitor `index`; `null` tira o campo e a tela volta à
 * de sempre (a cena fica igual à de antes do papel).
 */
export function setMonitorWallpaper(
  scene: Scene,
  index: MonitorIndex,
  papel: MonitorWallpaper | null,
): Scene {
  if (papel !== null) checkOneOf(papel, MONITOR_WALLPAPERS, "papel de parede inválido");
  const monitor = monitorAt(scene, index);
  if (!monitor) {
    throw new SceneEditError("escolha o monitor antes do papel de parede");
  }
  if ((monitor.papel_de_parede ?? null) === papel) {
    return scene;
  }
  const next: MonitorItem = { ...monitor };
  delete next.papel_de_parede;
  return replaceItem(scene, monitor, papel === null ? next : { ...next, papel_de_parede: papel });
}

/** O papel de parede do monitor para copiar num item novo: só o campo que existe. */
function wallpaperOf(monitor: MonitorItem): Pick<MonitorItem, "papel_de_parede"> {
  return monitor.papel_de_parede === undefined ? {} : { papel_de_parede: monitor.papel_de_parede };
}

/** O suporte do monitor para copiar num item novo: só o campo que existe. */
function standOf(monitor: MonitorItem): Pick<MonitorItem, "suporte"> {
  return monitor.suporte === undefined ? {} : { suporte: monitor.suporte };
}

function findItem<S extends MainSlotId>(scene: Scene, slot: S): ItemOf<S> | undefined {
  return scene.itens.find((item): item is ItemOf<S> => item.slot === slot);
}

function monitorAt(scene: Scene, index: MonitorIndex): MonitorItem | undefined {
  if (index !== 0 && index !== 1) {
    throw new SceneEditError(`monitor inválido: ${describeValue(index)}`);
  }
  return monitorItems(scene)[index];
}

/** O PC da cena; sem ele, `SceneEditError`. */
export function requirePc(scene: Scene): ItemOf<"pc"> {
  const pc = findItem(scene, "pc");
  if (!pc) {
    throw new SceneEditError("ponha o gabinete antes de configurar o PC");
  }
  return pc;
}

/** A cena com `previous` trocado por `next`; o mesmo item devolve a própria cena. */
export function replaceItem(scene: Scene, previous: SceneItem, next: SceneItem): Scene {
  if (next === previous) {
    return scene;
  }
  return { ...scene, itens: scene.itens.map((item) => (item === previous ? next : item)) };
}

function withoutItems(scene: Scene, matches: (item: SceneItem) => boolean): Scene {
  const itens = scene.itens.filter((item) => !matches(item));
  return itens.length === scene.itens.length ? scene : { ...scene, itens };
}

/**
 * Cópia com a cor trocada, ou sem a chave `cor` quando `null`. Se a cor já é
 * essa (ou já não há cor), devolve o próprio `target`.
 */
export function withColor<T extends { cor?: string }>(target: T, cor: string | null): T {
  if (cor === null) {
    if (target.cor === undefined) return target;
    const copy = { ...target };
    delete copy.cor;
    return copy;
  }
  const normalized = normalizeColor(cor);
  return normalized === target.cor ? target : { ...target, cor: normalized };
}

/** Confere em tempo de execução o que o tipo já restringe (chamadas vindas de JS). */
export function checkOneOf<T extends string | number>(value: T, allowed: readonly T[], message: string): void {
  if (!allowed.includes(value)) {
    throw new SceneEditError(`${message}: ${describeValue(value)}`);
  }
}

/** Valor curto para a mensagem de erro, seja qual for o tipo. */
function describeValue(value: unknown): string {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? JSON.stringify(value.slice(0, 64)) : typeof value;
}

function normalizeColor(cor: string): string {
  if (typeof cor !== "string" || !COLOR_PATTERN.test(cor)) {
    throw new SceneEditError("cor inválida: use hexadecimal no formato #rrggbb");
  }
  return cor.toLowerCase();
}
