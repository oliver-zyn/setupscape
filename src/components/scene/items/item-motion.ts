import type { Vec3 } from "@/lib/scene/anchors";
import type { AssembledItem, ItemBody } from "@/lib/scene/assembly";
import type { Scene } from "@/lib/scene/schema";
import type { SlotId } from "@/lib/scene/slots";
import { WRIST_REST_KEY } from "@/lib/scene/wrist-rest";
import { easeInOut, springStep } from "../motion";

/**
 * Como a peça aparece ou some:
 * - `enter`: peça nova cai de alguns centímetros, de 90% a 100% com uma mola;
 * - `swap_in`: a peça nova de uma troca cresce no lugar da antiga, sem cair;
 * - `exit`: a peça que sai (trocada ou removida) encolhe até sumir.
 */
export type ItemMotionKind = "enter" | "swap_in" | "exit";

/** Uma peça desenhada: a da montagem atual ou uma que está saindo. */
export interface ItemEntry {
  /** Chave do React: a da montagem e a revisão em que a peça apareceu. */
  id: string;
  item: AssembledItem;
  /** A peça da cena desenhada ali: outra peça do mesmo modelo também é troca. */
  productId: string | undefined;
  /**
   * A animação dada à peça; nula, a peça aparece no lugar. Continua aqui
   * depois de tocada (a montagem seguinte só copia a entrada): quem desenha
   * (`ItemMotion`) toca cada uma uma vez só.
   */
  motion: ItemMotionKind | null;
}

/** A peça da cena que um item desenhado mostra. */
export type ProductOfItem = (item: AssembledItem) => string | undefined;

/**
 * A peça de cada item pela cena; nos monitores, pela posição (`monitor-1` é
 * o segundo). Os extras ficam de fora: a chave deles já leva a peça
 * (`extra-<id>`), e outra peça é outro item.
 */
export function productOfScene(scene: Scene): ProductOfItem {
  return (item) => {
    if (item.slot === "extra" || item.key === WRIST_REST_KEY) {
      return undefined;
    }
    const sameSlot = scene.itens.filter((sceneItem) => sceneItem.slot === item.slot);
    const index = item.slot === "monitor" ? Number(item.key.slice("monitor-".length)) : 0;
    return sameSlot[index]?.produto_id;
  };
}

/** As peças desenhadas e a revisão, que só cresce, das chaves novas. */
export interface ItemEntries {
  revision: number;
  entries: readonly ItemEntry[];
}

/**
 * Subir ou descer mais que isto (o gabinete que vai da mesa para o chão) é
 * trocar de lugar: sai de um e entra no outro, sem atravessar o tampo. Menos
 * (a peça que sobe a espessura do tapete) desliza.
 */
export const RELOCATION_HEIGHT = 0.05;

/** A montagem inicial, ou de um setup aberto: tudo no lugar, sem animação. */
export function initialEntries(
  items: readonly AssembledItem[],
  productOf: ProductOfItem,
): ItemEntries {
  return { revision: 0, entries: items.map((item) => entryOf(item, productOf, 0, null)) };
}

/**
 * As peças a desenhar depois de uma montagem nova. Com `animate`, peça nova
 * entra, peça trocada (outra peça, outro modelo, outra medida ou outro
 * lugar) sai enquanto a nova cresce, e peça que saiu da cena encolhe antes de sumir.
 * Sem `animate` (peças que chegaram do catálogo, menos movimento, qualidade
 * baixa), tudo troca direto; o que já estava saindo termina de sair.
 */
export function reconcileEntries(
  previous: ItemEntries,
  items: readonly AssembledItem[],
  productOf: ProductOfItem,
  animate: boolean,
): ItemEntries {
  const revision = previous.revision + 1;
  const live = new Map(
    previous.entries
      .filter((entry) => entry.motion !== "exit")
      .map((entry) => [entry.item.key, entry]),
  );
  const leaving: ItemEntry[] = previous.entries.filter((entry) => entry.motion === "exit");
  const entries: ItemEntry[] = [];

  for (const item of items) {
    const current = live.get(item.key);
    live.delete(item.key);
    const productId = productOf(item);
    if (!current) {
      entries.push(entryOf(item, productOf, revision, animate ? "enter" : null));
    } else if (
      !animate ||
      (current.productId === productId && sameBodyInPlace(current.item, item))
    ) {
      entries.push({ ...current, item, productId });
    } else {
      leaving.push({ ...current, motion: "exit" });
      entries.push(entryOf(item, productOf, revision, "swap_in"));
    }
  }
  if (animate) {
    for (const gone of live.values()) {
      leaving.push({ ...gone, motion: "exit" });
    }
  }
  return { revision, entries: [...entries, ...leaving] };
}

/** Tira a peça que terminou de sair. */
export function removeEntry<T extends ItemEntries>(state: T, id: string): T {
  const entries = state.entries.filter((entry) => entry.id !== id);
  return entries.length === state.entries.length ? state : { ...state, entries };
}

function entryOf(
  item: AssembledItem,
  productOf: ProductOfItem,
  revision: number,
  motion: ItemMotionKind | null,
): ItemEntry {
  return { id: `${item.key}@${revision}`, item, productId: productOf(item), motion };
}

/**
 * O mesmo corpo no mesmo lugar: mesmo modelo, medida e partes (a cor muda
 * sem animação) e mesma altura. Mudar só de X ou Z desliza.
 */
export function sameBodyInPlace(before: AssembledItem, after: AssembledItem): boolean {
  return (
    bodySignature(before.body) === bodySignature(after.body) &&
    before.mirrorX === after.mirrorX &&
    Math.abs(before.position[1] - after.position[1]) <= RELOCATION_HEIGHT
  );
}

/**
 * O que identifica o corpo desenhado, sem a cor. As peças presas (a GPU no
 * gabinete) ficam de fora: trocar a placa de vídeo não faz o gabinete
 * inteiro sair e voltar. O monitor que vira retrato (ou paisagem) é troca,
 * como o braço que muda de pose (as juntas não deslizam).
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
export const SWAP_IN_MS = 250;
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

/** Uma animação de pose, de `from` a `to`. */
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
 * A pose `elapsedMs` depois do início. Entrar usa a mola na escala; a altura
 * pousa sem passar do lugar (a peça não afunda no tampo). Sair encolhe com
 * início e fim suaves. No fim, exatamente `to`.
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

/**
 * Avança a animação até o quadro de `now` e diz se ela acabou. O primeiro
 * quadro desenhado depois do pedido é o início; cada quadro anda no máximo
 * `MAX_FRAME_STEP_MS`.
 */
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
