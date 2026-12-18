import type { Vec3 } from "@/lib/scene/anchors";
import type { AssembledItem, ItemBody } from "@/lib/scene/assembly";
import { MAIN_MONITOR_KEY, SECOND_MONITOR_KEY } from "@/lib/scene/assembly-extras";
import type { SlotId } from "@/lib/scene/slots";
import { easeInOut, springStep } from "../motion";

/**
 * Como a peça aparece ou some: `enter` cai de alguns centímetros com uma mola; `swap_in` cresce no lugar da antiga;
 * `exit` encolhe até sumir.
 */
export type ItemMotionKind = "enter" | "swap_in" | "exit";

/** Uma peça desenhada: a da montagem atual ou uma que está saindo. */
export interface ItemEntry {
  /** Chave do React: a da montagem e a revisão em que a peça apareceu. */
  id: string;
  item: AssembledItem;
  /** A animação dada à peça (nula: aparece no lugar); `ItemMotion` toca cada uma uma vez só. */
  motion: ItemMotionKind | null;
}

/** As peças desenhadas e a revisão, que só cresce, das chaves novas. */
export interface ItemEntries {
  revision: number;
  entries: readonly ItemEntry[];
}

/**
 * Subir ou descer mais que isto (o gabinete da mesa para o chão) é trocar de lugar, sem atravessar o tampo; menos
 * (a espessura do tapete) desliza.
 */
const RELOCATION_HEIGHT = 0.05;

/** A montagem inicial, ou de um setup aberto: tudo no lugar, sem animação. */
export function initialEntries(items: readonly AssembledItem[]): ItemEntries {
  return { revision: 0, entries: items.map((item) => entryOf(item, 0, null)) };
}

/**
 * As peças a desenhar depois de uma montagem nova. Com `animate`, a nova entra, a trocada sai enquanto a nova cresce
 * e a removida encolhe; sem ele, tudo troca direto.
 */
export function reconcileEntries(
  previous: ItemEntries,
  items: readonly AssembledItem[],
  animate: boolean,
): ItemEntries {
  const revision = previous.revision + 1;
  const live = new Map(
    previous.entries
      .filter((entry) => entry.motion !== "exit")
      .map((entry) => [entry.item.key, entry]),
  );
  const drawn = new Map([...live].map(([key, entry]) => [key, entry.item]));
  const next = new Map(items.map((item) => [item.key, item]));
  const leaving: ItemEntry[] = previous.entries.filter((entry) => entry.motion === "exit");
  const entries: ItemEntry[] = [];

  for (const item of items) {
    const current = live.get(item.key);
    live.delete(item.key);
    if (!current) {
      entries.push(entryOf(item, revision, animate ? "enter" : null));
    } else if (!animate || (sameBodyInPlace(current.item, item) && sameSide(current.item, drawn, item, next))) {
      entries.push({ ...current, item });
    } else {
      leaving.push({ ...current, motion: "exit" });
      entries.push(entryOf(item, revision, "swap_in"));
    }
  }
  if (animate) {
    for (const gone of live.values()) {
      leaving.push({ ...gone, motion: "exit" });
    }
  }
  return { revision, entries: [...entries, ...leaving] };
}

/** Peças ao lado de outra (o segundo monitor): passar para o outro lado dela é trocar de lugar, nunca deslizar. */
const SITS_BESIDE: Readonly<Record<string, string>> = { [SECOND_MONITOR_KEY]: MAIN_MONITOR_KEY };

/** De que lado da vizinha a peça está (-1, à esquerda; 1, à direita); 0 sem vizinha. */
function sideOf(item: AssembledItem, pieces: ReadonlyMap<string, AssembledItem>): number {
  const neighbor = SITS_BESIDE[item.key];
  const other = neighbor === undefined ? undefined : pieces.get(neighbor);
  return other ? Math.sign(item.position[0] - other.position[0]) : 0;
}

/** A peça continua do mesmo lado da vizinha (ou não tem vizinha), antes (`drawn`) e depois (`next`). */
function sameSide(
  before: AssembledItem,
  drawn: ReadonlyMap<string, AssembledItem>,
  after: AssembledItem,
  next: ReadonlyMap<string, AssembledItem>,
): boolean {
  return sideOf(before, drawn) * sideOf(after, next) >= 0;
}

export function removeEntry<T extends ItemEntries>(state: T, id: string): T {
  const entries = state.entries.filter((entry) => entry.id !== id);
  return entries.length === state.entries.length ? state : { ...state, entries };
}

function entryOf(item: AssembledItem, revision: number, motion: ItemMotionKind | null): ItemEntry {
  return { id: `${item.key}@${revision}`, item, motion };
}

/**
 * O mesmo corpo no mesmo lugar: mesmo modelo, medida, partes e altura, girado para o mesmo lado. Mudar só de X ou Z
 * desliza; girar para o outro lado é trocar de lugar, sem atravessar o que está no meio.
 */
export function sameBodyInPlace(before: AssembledItem, after: AssembledItem): boolean {
  return (
    bodySignature(before.body) === bodySignature(after.body) &&
    before.mirrorX === after.mirrorX &&
    Math.sign(before.rotationY) * Math.sign(after.rotationY) >= 0 &&
    Math.abs(before.position[1] - after.position[1]) <= RELOCATION_HEIGHT
  );
}

/**
 * O que identifica o corpo desenhado, sem a cor e sem as peças presas (trocar a GPU não faz o gabinete sair e
 * voltar). Retrato e pose do braço contam: as juntas não deslizam.
 */
export function bodySignature(body: ItemBody): string {
  if (body.kind === "box") {
    return JSON.stringify(["box", body.size, body.center]);
  }
  return JSON.stringify([
    body.model.id,
    body.scale,
    Object.entries(body.parts).sort(([a], [b]) => a.localeCompare(b)),
    body.portrait,
    body.pose?.joints ?? null,
  ]);
}

/** Escala uniforme e altura extra da peça num quadro. */
export interface ItemPose {
  scale: number;
  /** Metros acima do lugar dela. */
  lift: number;
}

export const REST_POSE: ItemPose = { scale: 1, lift: 0 };

export const ENTER_MS = 420;
const SWAP_IN_MS = 250;
export const EXIT_MS = 200;
/** Deslize de uma peça que mudou de lugar no tampo (o monitor quando chega o segundo). */
export const GLIDE_MS = 250;

const ENTER_SCALE = 0.9;
const SWAP_IN_SCALE = 0.85;
/** A queda curta da peça que entra. */
export const ENTER_DROP = 0.04;

/**
 * O tapete entra sem cair: de cima, ele atravessaria o teclado e o mouse que
 * já estão no lugar dele.
 */
function dropFor(slot: SlotId): number {
  return slot === "tapete" ? 0 : ENTER_DROP;
}

export interface PoseTween {
  kind: ItemMotionKind;
  from: ItemPose;
  to: ItemPose;
  durationMs: number;
}

/** A animação de cada tipo; a saída parte da pose em que a peça está. */
export function poseTween(kind: ItemMotionKind, slot: SlotId, current: ItemPose): PoseTween {
  switch (kind) {
    case "enter":
      return {
        kind,
        from: { scale: ENTER_SCALE, lift: dropFor(slot) },
        to: REST_POSE,
        durationMs: ENTER_MS,
      };
    case "swap_in":
      return {
        kind,
        from: { scale: SWAP_IN_SCALE, lift: 0 },
        to: REST_POSE,
        durationMs: SWAP_IN_MS,
      };
    case "exit":
      return { kind, from: current, to: { scale: 0, lift: current.lift }, durationMs: EXIT_MS };
  }
}

/**
 * A pose `elapsedMs` depois do início: a escala entra com mola e a altura pousa sem passar do lugar; sair encolhe
 * suave. No fim, exatamente `to`.
 */
export function samplePose(tween: PoseTween, elapsedMs: number): ItemPose {
  const progress = elapsedMs / tween.durationMs;
  const curve = tween.kind === "exit" ? easeInOut(progress) : springStep(progress);
  return {
    scale: lerp(tween.from.scale, tween.to.scale, curve),
    lift: lerp(tween.from.lift, tween.to.lift, Math.min(1, curve)),
  };
}

/** Quanto falta para a peça chegar ao lugar novo, `elapsedMs` depois do início do deslize. */
export function sampleGlide(from: Vec3, elapsedMs: number): Vec3 {
  const remaining = 1 - easeInOut(elapsedMs / GLIDE_MS);
  return [from[0] * remaining, from[1] * remaining, from[2] * remaining];
}

/**
 * Quanto um quadro pode andar a animação. Um quadro travado (o modelo novo
 * compilando o shader) conta como este tanto: a peça não pula a animação.
 */
export const MAX_FRAME_STEP_MS = 100;

/** Uma animação em curso: o tempo andado e a hora do último quadro (nula antes do primeiro). */
export interface Running<T> {
  value: T;
  durationMs: number;
  elapsedMs: number;
  lastFrameAt: number | null;
}

export function startRunning<T>(value: T, durationMs: number): Running<T> {
  return { value, durationMs, elapsedMs: 0, lastFrameAt: null };
}

/** Avança até `now` e diz se acabou; o 1º quadro é o início, e cada um anda até `MAX_FRAME_STEP_MS`. */
export function advance<T>(running: Running<T>, now: number): { elapsedMs: number; done: boolean } {
  if (running.lastFrameAt !== null) {
    running.elapsedMs += Math.min(Math.max(0, now - running.lastFrameAt), MAX_FRAME_STEP_MS);
  }
  running.lastFrameAt = now;
  return { elapsedMs: running.elapsedMs, done: running.elapsedMs >= running.durationMs };
}

/** Exato nas pontas: 0 dá `from` e 1 dá `to`, sem resto de ponto flutuante. */
function lerp(from: number, to: number, progress: number): number {
  return from * (1 - progress) + to * progress;
}
