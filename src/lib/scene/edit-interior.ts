import {
  BOARD_SIZES,
  COOLER_TYPES,
  coolerTypeBlocker,
  defaultCoolerType,
  FAN_COUNTS,
  FAN_PLACES,
  fanCountBlocker,
  fitInterior,
  freeFanSockets,
  GPU_KINDS,
  GPU_MOUNTS,
  gpuMountBlocker,
  interiorRules,
  PUMP_FACES,
  RADIATOR_PLACES,
  RADIATOR_SIZES,
  radiatorBlocker,
  RAM_COUNTS,
  ramCountBlocker,
  resolveInterior,
  type BoardSize,
  type CoolerType,
  type FanCount,
  type FanPlace,
  type GpuKind,
  type GpuMount,
  type PumpFace,
  type RadiatorPlace,
  type RadiatorSize,
  type RamCount,
} from "../pieces/interior";
import type { CaseFanCount } from "../pieces/options";
import {
  checkOneOf,
  replaceItem,
  requireGpu,
  requirePc,
  SceneEditError,
  setCaseFans,
  setGpuFans,
  withColor,
} from "./edit";
import type { ItemOf, Scene, SceneInterior } from "./schema";

/*
 * As escolhas do interior do PC (tarefa 013). Cada uma grava só o que difere
 * do padrão do gabinete (`pieces/interior.ts`): voltar ao padrão tira o
 * campo, e a parte sem campo nenhum sai do `interior`. O que não cabe no
 * gabinete é recusado com o motivo do painel (`SceneEditError`); repetir o
 * estado devolve a mesma cena. Depois de cada escolha, o interior passa por
 * `fitInterior` (trocar a placa pode tirar os 4 pentes; o radiador, as
 * ventoinhas do lugar dele).
 */

type PcItem = ItemOf<"pc">;
type Part = keyof SceneInterior;
type PartOf<P extends Part> = NonNullable<SceneInterior[P]>;

/** Erro de quem chama com o motivo do painel. */
function refuse(blocker: string | null): void {
  if (blocker !== null) {
    throw new SceneEditError(blocker);
  }
}

/** O mesmo valor, campo a campo (o interior é pequeno e só tem dados). */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** A parte com o campo trocado; `undefined` tira o campo. */
function withField<T extends object, K extends keyof T>(part: T, key: K, value: T[K] | undefined): T {
  const next = { ...part };
  if (value === undefined) {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next;
}

/** O PC com a parte trocada (sem campos, ela sai), ajustado ao gabinete. */
function withPart<P extends Part>(pc: PcItem, part: P, value: PartOf<P> | undefined): PcItem {
  const interior: SceneInterior = { ...pc.interior };
  if (value === undefined || (Object.keys(value).length === 0 && part !== "cabos")) {
    delete interior[part];
  } else {
    interior[part] = value;
  }
  const next: PcItem = { ...pc, interior };
  if (Object.keys(interior).length === 0) {
    delete next.interior;
  }
  return fitInterior(next);
}

/** Troca uma parte do interior; sem mudança, a mesma cena. */
function changePart<P extends Part>(
  scene: Scene,
  part: P,
  change: (current: PartOf<P>, pc: PcItem) => PartOf<P> | undefined,
): Scene {
  const pc = requirePc(scene);
  const current = (pc.interior?.[part] ?? {}) as PartOf<P>;
  const next = withPart(pc, part, change(current, pc));
  return sameJson(next, pc) ? scene : replaceItem(scene, pc, next);
}

/** `true` tira o campo (aceso é o padrão); `false` apaga. */
function rgbField(on: boolean): false | undefined {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se o RGB fica aceso (true) ou apagado (false)");
  }
  return on ? undefined : false;
}

// --- Placa-mãe ---------------------------------------------------------------------------

/** O tamanho da placa-mãe; a maior que cabe (o padrão) tira o campo. */
export function setBoardSize(scene: Scene, tamanho: BoardSize): Scene {
  checkOneOf(tamanho, BOARD_SIZES, "tamanho da placa-mãe inválido");
  const rules = interiorRules(requirePc(scene));
  if (!rules.boards.includes(tamanho)) {
    throw new SceneEditError("Esta placa-mãe não cabe neste gabinete.");
  }
  return changePart(scene, "placa_mae", (board) =>
    withField(board, "tamanho", tamanho === rules.boards[0] ? undefined : tamanho),
  );
}

/** Cor da placa-mãe (`null` volta à preta). */
export function setBoardColor(scene: Scene, cor: string | null): Scene {
  return changePart(scene, "placa_mae", (board) => withColor(board, cor));
}

// --- Cooler ------------------------------------------------------------------------------

/**
 * O cooler: torre, torre dupla, baixo ou water cooler. O padrão do gabinete
 * tira o campo; sair do water cooler leva o radiador e a bomba.
 */
export function setCoolerType(scene: Scene, tipo: CoolerType): Scene {
  checkOneOf(tipo, COOLER_TYPES, "tipo de cooler inválido");
  const rules = interiorRules(requirePc(scene));
  refuse(coolerTypeBlocker(tipo, rules));
  return changePart(scene, "cooler", (cooler) => {
    const next = withField(cooler, "tipo", tipo === defaultCoolerType(rules) ? undefined : tipo);
    if (tipo !== "water_cooler") {
      delete next.radiador;
      delete next.lugar;
      delete next.bomba;
    }
    return next;
  });
}

/** O PC com o water cooler (senão, `SceneEditError`) e o radiador que a cena desenha. */
function requireWaterCooler(scene: Scene) {
  const pc = requirePc(scene);
  const resolved = resolveInterior(pc);
  const radiator = resolved.cooler.radiator;
  if (resolved.cooler.type !== "water_cooler" || radiator === null) {
    throw new SceneEditError("o PC está sem water cooler: escolha o water cooler antes");
  }
  return { rules: resolved.rules, radiator };
}

/** O tamanho do radiador; o maior do lugar (o padrão) tira o campo. */
export function setRadiatorSize(scene: Scene, radiador: RadiatorSize): Scene {
  checkOneOf(radiador, RADIATOR_SIZES, "radiador inválido");
  const { rules, radiator } = requireWaterCooler(scene);
  refuse(radiatorBlocker(radiator.place, radiador, rules));
  const max = rules.radiators[radiator.place];
  return changePart(scene, "cooler", (cooler) => withField(cooler, "radiador", radiador === max ? undefined : radiador));
}

/**
 * O lugar do radiador: teto ou frente. O primeiro que o gabinete tem (o
 * padrão) tira o campo; o radiador maior que o lugar novo volta ao maior dele.
 */
export function setRadiatorPlace(scene: Scene, lugar: RadiatorPlace): Scene {
  checkOneOf(lugar, RADIATOR_PLACES, "lugar do radiador inválido");
  const { rules } = requireWaterCooler(scene);
  refuse(radiatorBlocker(lugar, null, rules));
  const first = rules.radiators.teto !== undefined ? "teto" : "frente";
  const max = rules.radiators[lugar] as RadiatorSize;
  return changePart(scene, "cooler", (cooler) => {
    const next = withField(cooler, "lugar", lugar === first ? undefined : lugar);
    if (next.radiador !== undefined && next.radiador >= max) delete next.radiador;
    return next;
  });
}

/** A face da bomba: o anel (o padrão) tira o campo; a tela grava. */
export function setPumpFace(scene: Scene, bomba: PumpFace): Scene {
  checkOneOf(bomba, PUMP_FACES, "bomba inválida");
  requireWaterCooler(scene);
  return changePart(scene, "cooler", (cooler) => withField(cooler, "bomba", bomba === "anel" ? undefined : bomba));
}

/** Cor do cooler (ou da bomba e do radiador); `null` volta à preta. */
export function setCoolerColor(scene: Scene, cor: string | null): Scene {
  return changePart(scene, "cooler", (cooler) => withColor(cooler, cor));
}

/** O RGB do cooler aceso (o padrão) ou apagado. */
export function setCoolerRgb(scene: Scene, on: boolean): Scene {
  const rgb = rgbField(on);
  return changePart(scene, "cooler", (cooler) => withField(cooler, "rgb", rgb));
}

// --- Memória -----------------------------------------------------------------------------

/** Os pentes de memória: 2 (o padrão) tira o campo; 4 só nas placas de 4 slots. */
export function setRamCount(scene: Scene, pentes: RamCount): Scene {
  checkOneOf(pentes, RAM_COUNTS, "pentes de memória inválidos");
  refuse(ramCountBlocker(pentes, resolveInterior(requirePc(scene)).board.size));
  return changePart(scene, "memoria", (memory) => withField(memory, "pentes", pentes === 2 ? undefined : pentes));
}

export function setRamRgb(scene: Scene, on: boolean): Scene {
  const rgb = rgbField(on);
  return changePart(scene, "memoria", (memory) => withField(memory, "rgb", rgb));
}

/** Cor dos pentes de memória (`null` volta à preta). */
export function setRamColor(scene: Scene, cor: string | null): Scene {
  return changePart(scene, "memoria", (memory) => withColor(memory, cor));
}

// --- Fonte -------------------------------------------------------------------------------

/** Cor da fonte (`null` volta à preta). */
export function setPsuColor(scene: Scene, cor: string | null): Scene {
  return changePart(scene, "fonte", (psu) => withColor(psu, cor));
}

// --- Ventoinhas do gabinete --------------------------------------------------------------

/**
 * Quantas ventoinhas num lugar. No lugar das que o gabinete já mostra de
 * longe (a frente do vidro e do full, o piso do panorâmico), é o
 * `ventoinhas` do PC (`setCaseFans`); nos outros, todas as livres (o padrão)
 * tiram o campo.
 */
export function setFanCount(scene: Scene, lugar: FanPlace, quantidade: FanCount): Scene {
  checkOneOf(lugar, FAN_PLACES, "lugar das ventoinhas inválido");
  checkOneOf(quantidade, FAN_COUNTS, "ventoinhas inválidas");
  const resolved = resolveInterior(requirePc(scene));
  const { rules } = resolved;
  refuse(fanCountBlocker(lugar, quantidade, rules, resolved.cooler.radiator));
  if (lugar === rules.partFanPlace) {
    return setCaseFans(scene, quantidade as CaseFanCount);
  }
  const free = freeFanSockets(rules, resolved.cooler.radiator)[lugar].length;
  return changePart(scene, "ventoinhas", (fans) => withField(fans, lugar, quantidade === free ? undefined : quantidade));
}

export function setFansRgb(scene: Scene, on: boolean): Scene {
  const rgb = rgbField(on);
  return changePart(scene, "ventoinhas", (fans) => withField(fans, "rgb", rgb));
}

/** Cor das ventoinhas (`null` volta às pretas). */
export function setFansColor(scene: Scene, cor: string | null): Scene {
  return changePart(scene, "ventoinhas", (fans) => withColor(fans, cor));
}

// --- Cabos -------------------------------------------------------------------------------

/** Põe ou tira os cabos extensores (tirar leva a cor deles). */
export function setCables(scene: Scene, on: boolean): Scene {
  if (typeof on !== "boolean") {
    throw new SceneEditError("diga se os cabos extensores entram (true) ou saem (false)");
  }
  return changePart(scene, "cabos", (cables) => (on ? cables : undefined));
}

/** Cor dos cabos extensores (`null` volta à branca); sem cabos, `SceneEditError`. */
export function setCablesColor(scene: Scene, cor: string | null): Scene {
  if (!requirePc(scene).interior?.cabos) {
    throw new SceneEditError("o PC está sem cabos extensores: ponha os cabos antes");
  }
  return changePart(scene, "cabos", (cables) => withColor(cables, cor));
}

// --- Placa de vídeo ----------------------------------------------------------------------

/** O tipo da placa de vídeo: 1, 2 ou 3 ventoinhas, ou a de turbina. */
export function setGpuKind(scene: Scene, kind: GpuKind): Scene {
  checkOneOf(kind, GPU_KINDS, "tipo de placa de vídeo inválido");
  if (kind !== "turbina") {
    return setGpuFans(scene, Number(kind) as 1 | 2 | 3);
  }
  const { pc, gpu } = requireGpu(scene);
  return gpu.turbina ? scene : replaceItem(scene, pc, { ...pc, placa_de_video: { ...gpu, ventoinhas: 1, turbina: true } });
}

/** A placa de vídeo no slot (o padrão, tira o campo) ou na vertical, onde o gabinete tem o suporte. */
export function setGpuMount(scene: Scene, montagem: GpuMount): Scene {
  checkOneOf(montagem, GPU_MOUNTS, "montagem da placa de vídeo inválida");
  const { pc, gpu } = requireGpu(scene);
  refuse(gpuMountBlocker(montagem, interiorRules(pc)));
  const next = withField(gpu, "montagem", montagem === "slot" ? undefined : montagem);
  return sameJson(next, gpu) ? scene : replaceItem(scene, pc, { ...pc, placa_de_video: next });
}

/** O RGB da placa de vídeo aceso (o padrão) ou apagado. */
export function setGpuRgb(scene: Scene, on: boolean): Scene {
  const rgb = rgbField(on);
  const { pc, gpu } = requireGpu(scene);
  const next = withField(gpu, "rgb", rgb);
  return sameJson(next, gpu) ? scene : replaceItem(scene, pc, { ...pc, placa_de_video: next });
}

// --- Luz do PC ---------------------------------------------------------------------------

/**
 * "Luz colorida" do gabinete: acende (o padrão, sem os campos) ou apaga o RGB
 * de todas as peças de dentro de uma vez: cooler, memória, ventoinhas e a
 * placa de vídeo, se houver.
 */
export function setPcLights(scene: Scene, on: boolean): Scene {
  const lit = setFansRgb(setRamRgb(setCoolerRgb(scene, on), on), on);
  return requirePc(lit).placa_de_video ? setGpuRgb(lit, on) : lit;
}
