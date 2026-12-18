import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest } from "@/lib/models/manifest";
import {
  assembleScene,
  SECOND_MONITOR_TURN,
  type AssembledItem,
  type BoxBody,
  type ModelBody,
} from "@/lib/scene/assembly";
import { createEmptyScene, type Scene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_IDS, type SlotId } from "@/lib/scene/slots";
import {
  advance,
  bodySignature,
  ENTER_DROP,
  ENTER_MS,
  EXIT_MS,
  GLIDE_MS,
  initialEntries,
  MAX_FRAME_STEP_MS,
  poseTween,
  reconcileEntries,
  removeEntry,
  REST_POSE,
  sameBodyInPlace,
  sampleGlide,
  samplePose,
  startRunning,
  type ItemEntries,
  type ItemPose,
} from "./item-motion";

const BOX: BoxBody = {
  kind: "box",
  size: [0.44, 0.03, 0.13],
  center: [0, 0.015, 0],
  color: "#555555",
};

function modelBody(id: string, overrides: Partial<ModelBody> = {}): ModelBody {
  return {
    kind: "model",
    model: {
      id,
      file: `${id}.glb`,
      category: "keyboard",
      triangles: 900,
      size_kb: 20,
      dimensions_m: { x: 0.44, y: 0.03, z: 0.13 },
      params: { color: true, scale_axes: [], parts: [] },
      sockets: [],
    },
    color: "#111111",
    scale: [1, 1, 1],
    parts: {},
    fallback: BOX,
    attachments: [],
    portrait: false,
    ...overrides,
  };
}

function item(key: string, overrides: Partial<AssembledItem> = {}): AssembledItem {
  return {
    key,
    slot: "teclado",
    position: [0, 0.75, 0.2],
    rotationY: 0,
    mirrorX: false,
    body: modelBody("keyboard_full"),
    ...overrides,
  };
}

function motions(state: ItemEntries) {
  return state.entries.map((entry) => [entry.item.key, entry.motion]);
}

describe("montagem das peças desenhadas", () => {
  const keyboard = item("teclado");
  const mouse = item("mouse", { slot: "mouse", body: BOX });

  it("na montagem inicial, tudo aparece no lugar", () => {
    expect(motions(initialEntries([keyboard, mouse]))).toEqual([
      ["teclado", null],
      ["mouse", null],
    ]);
  });

  it("peça que aparece sem a cena mudar fica no lugar, sem animação", () => {
    const start = initialEntries([keyboard]);
    const next = reconcileEntries(start, [keyboard, mouse], false);
    expect(motions(next)).toEqual([
      ["teclado", null],
      ["mouse", null],
    ]);
  });

  it("peça escolhida por quem edita entra; as outras ficam como estavam", () => {
    const start = initialEntries([keyboard]);
    const next = reconcileEntries(start, [keyboard, mouse], true);
    expect(motions(next)).toEqual([
      ["teclado", null],
      ["mouse", "enter"],
    ]);
    expect(next.entries[0]?.id).toBe(start.entries[0]?.id);
  });

  it("troca de modelo no mesmo lugar: a antiga sai e a nova cresce, com chaves diferentes", () => {
    const start = initialEntries([keyboard]);
    const compact = item("teclado", { body: modelBody("keyboard_60") });
    const next = reconcileEntries(start, [compact], true);
    expect(next.entries).toHaveLength(2);
    const [entering, leaving] = next.entries;
    expect(entering).toMatchObject({ item: compact, motion: "swap_in" });
    expect(leaving).toMatchObject({ item: keyboard, motion: "exit" });
    expect(leaving?.id).toBe(start.entries[0]?.id);
    expect(entering?.id).not.toBe(leaving?.id);
  });

  it("troca sem animação mantém a chave e troca o corpo direto", () => {
    const start = initialEntries([keyboard]);
    const compact = item("teclado", { body: modelBody("keyboard_60") });
    const next = reconcileEntries(start, [compact], false);
    expect(next.entries).toEqual([
      { id: start.entries[0]?.id, item: compact, motion: null },
    ]);
  });

  it("só a cor mudou: a mesma peça, sem troca", () => {
    const start = initialEntries([keyboard]);
    const white = item("teclado", { body: modelBody("keyboard_full", { color: "#ffffff" }) });
    const next = reconcileEntries(start, [white], true);
    expect(next.entries).toEqual([
      { id: start.entries[0]?.id, item: white, motion: null },
    ]);
  });

  it("peça removida por quem edita sai encolhendo e depois deixa a cena", () => {
    const start = initialEntries([keyboard, mouse]);
    const next = reconcileEntries(start, [keyboard], true);
    expect(motions(next)).toEqual([
      ["teclado", null],
      ["mouse", "exit"],
    ]);
    const leaving = next.entries[1];
    expect(leaving).toBeDefined();
    expect(motions(removeEntry(next, leaving?.id ?? ""))).toEqual([["teclado", null]]);
  });

  it("peça removida sem animação some na hora", () => {
    const start = initialEntries([keyboard, mouse]);
    expect(motions(reconcileEntries(start, [keyboard], false))).toEqual([
      ["teclado", null],
    ]);
  });

  it("a que está saindo termina de sair mesmo depois de uma montagem sem animação", () => {
    const start = initialEntries([keyboard, mouse]);
    const leaving = reconcileEntries(start, [keyboard], true);
    const next = reconcileEntries(leaving, [keyboard], false);
    expect(motions(next)).toEqual([
      ["teclado", null],
      ["mouse", "exit"],
    ]);
  });

  it("peça que volta enquanto a antiga sai entra de novo, com outra chave", () => {
    const start = initialEntries([keyboard, mouse]);
    const leaving = reconcileEntries(start, [keyboard], true);
    const back = reconcileEntries(leaving, [keyboard, mouse], true);
    expect(motions(back)).toEqual([
      ["teclado", null],
      ["mouse", "enter"],
      ["mouse", "exit"],
    ]);
    expect(new Set(back.entries.map((entry) => entry.id)).size).toBe(3);
  });

  it("remover uma peça que não está lá não muda nada", () => {
    const state = initialEntries([keyboard]);
    expect(removeEntry(state, "outra@9")).toBe(state);
  });
});

describe("sameBodyInPlace", () => {
  const pc = item("pc", { slot: "pc", position: [0.45, 0.75, -0.05], mirrorX: true });

  it("deslizar no tampo continua sendo a mesma peça", () => {
    expect(sameBodyInPlace(pc, { ...pc, position: [0.1, 0.75, -0.05] })).toBe(true);
    // A espessura do tapete.
    expect(sameBodyInPlace(pc, { ...pc, position: [0.45, 0.754, -0.05] })).toBe(true);
  });

  it("da mesa para o chão é trocar de lugar: sai de um e entra no outro", () => {
    expect(sameBodyInPlace(pc, { ...pc, position: [0.7, 0, 0] })).toBe(false);
  });

  it("outra medida ou outras partes do mesmo modelo é outra peça", () => {
    const bigger = { ...pc, body: modelBody("keyboard_full", { scale: [1.2, 1, 1] }) };
    const withPart = { ...pc, body: modelBody("keyboard_full", { parts: { part_rgb: true } }) };
    expect(sameBodyInPlace(pc, bigger)).toBe(false);
    expect(sameBodyInPlace(pc, withPart)).toBe(false);
  });

  it("a assinatura ignora a cor e as peças presas (a GPU troca sem mexer no gabinete)", () => {
    const base = modelBody("pc_case_mid");
    const gpu = { key: "gpu", socket: "socket_gpu", rotationY: 0, body: BOX };
    expect(bodySignature(base)).toBe(bodySignature({ ...base, color: "#ffffff" }));
    expect(bodySignature(base)).toBe(bodySignature({ ...base, attachments: [gpu] }));
    expect(bodySignature(BOX)).toBe(bodySignature({ ...BOX, color: "#000000" }));
    expect(bodySignature(base)).not.toBe(bodySignature(modelBody("pc_case_small")));
  });
});

describe("pose da peça", () => {
  it("entra 4 cm acima e menor, e termina exatamente no lugar", () => {
    const tween = poseTween("enter", "monitor", REST_POSE);
    expect(samplePose(tween, 0)).toEqual({ scale: 0.9, lift: ENTER_DROP });
    expect(samplePose(tween, ENTER_MS)).toEqual(REST_POSE);
    expect(samplePose(tween, ENTER_MS * 3)).toEqual(REST_POSE);
  });

  it("a mola passa pouco do tamanho e a peça não afunda no tampo", () => {
    const tween = poseTween("enter", "teclado", REST_POSE);
    for (let ms = 0; ms <= ENTER_MS; ms += 5) {
      const pose = samplePose(tween, ms);
      expect(pose.scale).toBeLessThanOrEqual(1.02);
      expect(pose.lift).toBeGreaterThanOrEqual(0);
    }
  });

  it("o tapete entra sem cair, para não atravessar o teclado", () => {
    expect(poseTween("enter", "tapete", REST_POSE).from.lift).toBe(0);
  });

  it("a nova da troca cresce no lugar, sem cair", () => {
    const tween = poseTween("swap_in", "monitor", REST_POSE);
    expect(tween.from.lift).toBe(0);
    expect(tween.from.scale).toBeLessThan(1);
    expect(samplePose(tween, tween.durationMs)).toEqual(REST_POSE);
  });

  it("a que sai parte da pose em que está e some no fim", () => {
    const halfway = { scale: 0.95, lift: 0.01 };
    const tween = poseTween("exit", "mouse", halfway);
    expect(samplePose(tween, 0)).toEqual(halfway);
    expect(samplePose(tween, EXIT_MS)).toEqual({ scale: 0, lift: 0.01 });
  });

  it("a troca leva entre 200 e 250 ms e a entrada entre 300 e 450 ms", () => {
    const swap = poseTween("swap_in", "monitor", REST_POSE).durationMs;
    expect(Math.max(swap, EXIT_MS)).toBeGreaterThanOrEqual(200);
    expect(Math.max(swap, EXIT_MS)).toBeLessThanOrEqual(250);
    expect(ENTER_MS).toBeGreaterThanOrEqual(300);
    expect(ENTER_MS).toBeLessThanOrEqual(450);
  });
});

describe("deslize", () => {
  it("parte de onde a peça estava e chega exatamente ao lugar novo", () => {
    expect(sampleGlide([0.3, 0, 0], 0)).toEqual([0.3, 0, 0]);
    expect(sampleGlide([0.3, 0, 0], GLIDE_MS)).toEqual([0, 0, 0]);
    const [middle] = sampleGlide([0.3, 0, 0], GLIDE_MS / 2);
    expect(middle).toBeCloseTo(0.15, 9);
  });
});

describe("fim da animação", () => {
  it("o relógio começa no primeiro quadro, não na hora do pedido", () => {
    const running = startRunning(null, 100);
    expect(advance(running, 5_000)).toEqual({ elapsedMs: 0, done: false });
    expect(advance(running, 5_040)).toEqual({ elapsedMs: 40, done: false });
    expect(advance(running, 5_080)).toEqual({ elapsedMs: 80, done: false });
    expect(advance(running, 5_120)).toEqual({ elapsedMs: 120, done: true });
  });

  it("um quadro travado anda só um passo: a peça não pula a animação", () => {
    const running = startRunning(null, ENTER_MS);
    advance(running, 0);
    expect(advance(running, 400).elapsedMs).toBe(MAX_FRAME_STEP_MS);
  });

  it("a 60 quadros por segundo, pede um número finito de quadros e para", () => {
    const frameMs = 1000 / 60;
    for (const durationMs of [ENTER_MS, EXIT_MS, GLIDE_MS]) {
      const running = startRunning(null, durationMs);
      let frames = 0;
      let done = false;
      while (!done && frames < 1_000) {
        done = advance(running, frames * frameMs).done;
        frames += 1;
      }
      expect(done).toBe(true);
      expect(frames).toBeLessThanOrEqual(Math.ceil(durationMs / frameMs) + 2);
    }
  });
});

/** Os quadros de uma animação: a pose de cada um, com o relógio andando de `steps` em `steps`. */
function framesOf(
  kind: "enter" | "swap_in",
  slot: SlotId,
  steps: readonly number[],
): { poses: ItemPose[]; done: boolean } {
  const tween = poseTween(kind, slot, REST_POSE);
  const running = startRunning(tween, tween.durationMs);
  const poses: ItemPose[] = [];
  let now = 1_000;
  let done = false;
  for (let frame = 0; frame < 500 && !done; frame += 1) {
    const result = advance(running, now);
    poses.push(samplePose(tween, result.elapsedMs));
    done = result.done;
    now += steps[frame % steps.length] ?? 16;
  }
  return { poses, done };
}

describe("mola quadro a quadro", () => {
  const cases = [
    { label: "60 Hz (16 ms)", steps: [16] },
    { label: "30 Hz (33 ms)", steps: [33] },
    { label: "120 Hz com variação (8 e 9 ms)", steps: [8, 9] },
    { label: "um quadro travado de 500 ms no meio", steps: [16, 16, 500, 16, 16, 16] },
  ];

  for (const { label, steps } of cases) {
    for (const kind of ["enter", "swap_in"] as const) {
      it(`${kind} a ${label}: termina exatamente no lugar, com pico pequeno`, () => {
        const { poses, done } = framesOf(kind, "teclado", steps);
        expect(done).toBe(true);
        expect(poses.at(-1)).toEqual(REST_POSE);
        const scales = poses.map((pose) => pose.scale);
        expect(Math.max(...scales)).toBeLessThanOrEqual(1.02);
        expect(Math.min(...scales)).toBeGreaterThanOrEqual(kind === "enter" ? 0.9 : 0.85);
      });
    }
  }

  it("a entrada leva o tempo dela em quadros de 16 e de 33 ms", () => {
    expect(framesOf("enter", "monitor", [16]).poses).toHaveLength(Math.ceil(ENTER_MS / 16) + 1);
    expect(framesOf("enter", "monitor", [33]).poses).toHaveLength(Math.ceil(ENTER_MS / 33) + 1);
  });

  it("o quadro travado de 500 ms conta 100 ms: a mola continua de onde parou", () => {
    const tween = poseTween("enter", "monitor", REST_POSE);
    const running = startRunning(tween, tween.durationMs);
    advance(running, 0);
    advance(running, 16);
    const stalled = advance(running, 516);
    expect(stalled).toEqual({ elapsedMs: 16 + MAX_FRAME_STEP_MS, done: false });
    expect(samplePose(tween, stalled.elapsedMs)).not.toEqual(REST_POSE);
    // O relógio volta a andar no passo normal depois da trava.
    expect(advance(running, 532).elapsedMs).toBe(16 + MAX_FRAME_STEP_MS + 16);
  });

  it("um relógio que volta para trás não desfaz a animação", () => {
    const running = startRunning(null, ENTER_MS);
    advance(running, 100);
    advance(running, 116);
    expect(advance(running, 50)).toEqual({ elapsedMs: 16, done: false });
  });
});

describe("altura da peça", () => {
  const slots: readonly SlotId[] = SLOT_IDS;

  it("a peça que entra nunca fica abaixo do lugar nem acima da queda", () => {
    for (const slot of slots) {
      for (const kind of ["enter", "swap_in"] as const) {
        const tween = poseTween(kind, slot, REST_POSE);
        for (let ms = 0; ms <= tween.durationMs + 50; ms += 1) {
          const { lift } = samplePose(tween, ms);
          expect(lift).toBeGreaterThanOrEqual(0);
          expect(lift).toBeLessThanOrEqual(tween.from.lift);
        }
      }
    }
  });

  it("a peça que sai no meio da entrada encolhe na altura em que estava, sem afundar", () => {
    const entering = poseTween("enter", "mouse", REST_POSE);
    const midway = samplePose(entering, 90);
    expect(midway.lift).toBeGreaterThan(0);
    const leaving = poseTween("exit", "mouse", midway);
    let previous = Number.POSITIVE_INFINITY;
    for (let ms = 0; ms <= EXIT_MS; ms += 5) {
      const pose = samplePose(leaving, ms);
      expect(pose.lift).toBe(midway.lift);
      expect(pose.scale).toBeLessThanOrEqual(previous);
      expect(pose.scale).toBeGreaterThanOrEqual(0);
      previous = pose.scale;
    }
    expect(samplePose(leaving, EXIT_MS).scale).toBe(0);
  });
});

describe("trocas rápidas e remoção no meio", () => {
  const keyboard = item("teclado");
  const compact = item("teclado", { body: modelBody("keyboard_60") });
  const tkl = item("teclado", { body: modelBody("keyboard_tkl") });
  const mouse = item("mouse", { slot: "mouse", body: BOX });

  it("escolher A e logo B: só B fica, as duas antigas saem, sem chave repetida", () => {
    const start = initialEntries([keyboard]);
    const first = reconcileEntries(start, [compact], true);
    const second = reconcileEntries(first, [tkl], true);
    expect(motions(second)).toEqual([
      ["teclado", "swap_in"],
      ["teclado", "exit"],
      ["teclado", "exit"],
    ]);
    expect(second.entries.map((entry) => entry.item)).toEqual([tkl, keyboard, compact]);
    const ids = second.entries.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    // A peça A, que ainda crescia, continua o mesmo componente (mesma chave) e passa a sair.
    expect(second.entries[2]?.id).toBe(first.entries[0]?.id);

    let settled: ItemEntries = second;
    for (const leaving of second.entries.filter((entry) => entry.motion === "exit")) {
      settled = removeEntry(settled, leaving.id);
    }
    expect(settled.entries).toEqual([second.entries[0]]);
  });

  it("depois das trocas rápidas, uma montagem sem animação não traz nenhuma peça de volta", () => {
    const start = initialEntries([keyboard]);
    const first = reconcileEntries(start, [compact], true);
    const second = reconcileEntries(first, [tkl], true);
    const exitIds = second.entries.filter((e) => e.motion === "exit").map((e) => e.id);
    const settled = exitIds.reduce(removeEntry, second);
    const again = reconcileEntries(settled, [tkl], false);
    expect(motions(again)).toEqual([["teclado", "swap_in"]]);
    expect(again.entries[0]?.id).toBe(second.entries[0]?.id);
  });

  it("remover a peça durante a entrada: a mesma chave passa a sair, sem recomeçar", () => {
    const start = initialEntries([keyboard]);
    const added = reconcileEntries(start, [keyboard, mouse], true);
    const removed = reconcileEntries(added, [keyboard], true);
    expect(motions(removed)).toEqual([
      ["teclado", null],
      ["mouse", "exit"],
    ]);
    expect(removed.entries[1]?.id).toBe(added.entries[1]?.id);
    expect(motions(removeEntry(removed, removed.entries[1]?.id ?? ""))).toEqual([
      ["teclado", null],
    ]);
  });

  it("remover durante a entrada, sem animação, tira a peça na hora", () => {
    const start = initialEntries([keyboard]);
    const added = reconcileEntries(start, [keyboard, mouse], true);
    expect(motions(reconcileEntries(added, [keyboard], false))).toEqual([
      ["teclado", null],
    ]);
  });
});

describe("trocas pela montagem de verdade", () => {
  const manifestFile = path.join(process.cwd(), "public", "models", "manifest.json");
  const parsed = parseModelManifest(JSON.parse(readFileSync(manifestFile, "utf8")));
  if (!parsed.ok) throw new Error("manifesto inválido");
  const manifest = parsed.manifest;

  function sceneWith(...itens: SceneItem[]): Scene {
    return { ...createEmptyScene(), itens };
  }

  function reconcileScenes(before: Scene, after: Scene): ItemEntries {
    const start = initialEntries(assembleScene(before, manifest).items);
    return reconcileEntries(start, assembleScene(after, manifest).items, true);
  }

  type PcItem = Extract<SceneItem, { slot: "pc" }>;
  const pc = (fields: Partial<Omit<PcItem, "slot">> = {}): SceneItem => ({ slot: "pc", tamanho: "medio", ...fields });

  it("trocar a placa de vídeo (ventoinhas e cor) não faz o gabinete sair e voltar", () => {
    const next = reconcileScenes(
      sceneWith(pc({ placa_de_video: { ventoinhas: 3, cor: "#222222" } })),
      sceneWith(pc({ placa_de_video: { ventoinhas: 2, cor: "#eeeeee" } })),
    );
    expect(motions(next)).toEqual([["pc", null]]);
    expect(next.entries[0]?.id).toBe("pc@0");
    const body = next.entries[0]?.item.body;
    expect(body?.kind === "model" ? body.attachments[0]?.body : undefined).toMatchObject({
      color: "#eeeeee",
    });
  });

  it("pôr ou tirar a placa de vídeo também não mexe no gabinete", () => {
    const withGpu = pc({ placa_de_video: { ventoinhas: 3 } });
    expect(motions(reconcileScenes(sceneWith(pc()), sceneWith(withGpu)))).toEqual([["pc", null]]);
    expect(motions(reconcileScenes(sceneWith(withGpu), sceneWith(pc())))).toEqual([["pc", null]]);
  });

  it("trocar só a cor ou o RGB do gabinete não anima", () => {
    const next = reconcileScenes(sceneWith(pc()), sceneWith(pc({ cor: "#ff0000", rgb: "#00ffcc" })));
    expect(motions(next)).toEqual([["pc", null]]);
    expect(next.entries[0]?.item.body).toMatchObject({ color: "#ff0000" });
  });

  it("trocar o tamanho, o estilo ou a lateral do gabinete é troca, com o antigo saindo", () => {
    for (const after of [pc({ tamanho: "grande" }), pc({ estilo: "vidro" }), pc({ lateral: "fechada" })]) {
      expect(motions(reconcileScenes(sceneWith(pc()), sceneWith(after)))).toEqual([
        ["pc", "swap_in"],
        ["pc", "exit"],
      ]);
    }
  });

  it("trocar o teclado por outro formato é troca, com o antigo saindo", () => {
    const next = reconcileScenes(
      sceneWith({ slot: "teclado", formato: "full" }),
      sceneWith({ slot: "teclado", formato: "60" }),
    );
    expect(motions(next)).toEqual([
      ["teclado", "swap_in"],
      ["teclado", "exit"],
    ]);
  });

  it("trocar só a cor do teclado não anima", () => {
    const next = reconcileScenes(
      sceneWith({ slot: "teclado", formato: "full" }),
      sceneWith({ slot: "teclado", formato: "full", cor: "#f1f1f1" }),
    );
    expect(motions(next)).toEqual([["teclado", null]]);
  });
});

describe("monitores: formato, tamanho, orientação e segundo monitor, pela montagem de verdade", () => {
  const manifestFile = path.join(process.cwd(), "public", "models", "manifest.json");
  const parsed = parseModelManifest(JSON.parse(readFileSync(manifestFile, "utf8")));
  if (!parsed.ok) throw new Error("manifesto inválido");
  const manifest = parsed.manifest;

  const at = (tamanho: number, orientacao: "paisagem" | "retrato" = "paisagem"): SceneItem => ({
    slot: "monitor",
    formato: "plano",
    tamanho,
    orientacao,
  });

  function sceneWith(...itens: SceneItem[]): Scene {
    const empty = createEmptyScene();
    return { ...empty, mesa: { ...empty.mesa, modelo: "desk_160" }, itens };
  }

  function reconcileScenes(before: Scene, after: Scene, animate: boolean): ItemEntries {
    const start = initialEntries(assembleScene(before, manifest).items);
    return reconcileEntries(start, assembleScene(after, manifest).items, animate);
  }

  it("virar o segundo para retrato por edição: ele troca (sai e entra), o principal fica no encaixe", () => {
    const before = sceneWith(at(27), at(24));
    const after = sceneWith(at(27), at(24, "retrato"));
    const next = reconcileScenes(before, after, true);
    expect(motions(next)).toEqual([
      ["monitor-0", null],
      ["monitor-1", "swap_in"],
      ["monitor-1", "exit"],
    ]);
    const first = next.entries[0];
    expect(first?.id).toBe("monitor-0@0");
    // O principal não sai do lugar: o segundo, à direita dele, é que muda.
    expect(first?.item.position).toEqual(assembleScene(before, manifest).items[0]?.position);
    const entering = next.entries[1]?.item.body;
    expect(entering?.kind === "model" && entering.portrait).toBe(true);
  });

  it("virar de volta para paisagem também é troca", () => {
    const next = reconcileScenes(sceneWith(at(27, "retrato")), sceneWith(at(27)), true);
    expect(motions(next)).toEqual([
      ["monitor-0", "swap_in"],
      ["monitor-0", "exit"],
    ]);
  });

  it("trocar o tamanho ou o formato é troca; só a cor, não", () => {
    expect(motions(reconcileScenes(sceneWith(at(27)), sceneWith(at(32)), true))).toEqual([
      ["monitor-0", "swap_in"],
      ["monitor-0", "exit"],
    ]);
    const curved: SceneItem = { slot: "monitor", formato: "curvo", tamanho: 27, orientacao: "paisagem" };
    expect(motions(reconcileScenes(sceneWith(at(27)), sceneWith(curved), true))).toEqual([
      ["monitor-0", "swap_in"],
      ["monitor-0", "exit"],
    ]);
    const white: SceneItem = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem", cor: "#f1f1f1" };
    expect(motions(reconcileScenes(sceneWith(at(27)), sceneWith(white), true))).toEqual([["monitor-0", null]]);
  });

  it("sem animação (menos movimento ou qualidade baixa), virar troca o corpo direto, sem a antiga saindo", () => {
    const next = reconcileScenes(sceneWith(at(27)), sceneWith(at(27, "retrato")), false);
    expect(motions(next)).toEqual([["monitor-0", null]]);
    expect(next.entries[0]?.id).toBe("monitor-0@0");
  });

  it("trocar o lado do segundo por edição: ele troca (sai de um lado e entra no outro, sem atravessar o principal), o principal fica", () => {
    const left = { ...at(24), lado: "esquerda" } as SceneItem;
    for (const [before, after] of [
      [sceneWith(at(27), at(24)), sceneWith(at(27), left)],
      [sceneWith(at(27), left), sceneWith(at(27), at(24))],
    ] as const) {
      const next = reconcileScenes(before, after, true);
      expect(motions(next)).toEqual([
        ["monitor-0", null],
        ["monitor-1", "swap_in"],
        ["monitor-1", "exit"],
      ]);
      expect(next.entries[0]?.item.position).toEqual(assembleScene(before, manifest).items[0]?.position);
      const [entering, leaving] = [next.entries[1]?.item, next.entries[2]?.item];
      expect(Math.sign(entering?.rotationY ?? 0)).toBe(-Math.sign(leaving?.rotationY ?? 0));
    }
  });

  it.each([
    // Na 120, dois 34" planos: à direita, reto (girado, entraria na frente do mouse); à esquerda, girado.
    ["desk_120", "ultrawide_plano", 34, "ultrawide_plano", 34, [0, SECOND_MONITOR_TURN]],
    // Na 160, o 49" com o 38" curvo: reto dos dois lados.
    ["desk_160", "superwide_curvo", 49, "ultrawide_curvo", 38, [0, 0]],
  ] as const)(
    "%s: o segundo reto (%s %i\" + %s %i\") que troca de lado também troca, sem deslizar pelo principal",
    (desk, mainFormat, mainSize, secondFormat, secondSize, [rightTurn, leftTurn]) => {
      const empty = createEmptyScene();
      const monitorOf = (formato: typeof mainFormat | typeof secondFormat, tamanho: number) =>
        ({ slot: "monitor", formato, tamanho, orientacao: "paisagem" }) as SceneItem;
      const sceneOn = (lado?: "esquerda"): Scene => ({
        ...empty,
        mesa: { ...empty.mesa, modelo: desk },
        itens: [monitorOf(mainFormat, mainSize), { ...monitorOf(secondFormat, secondSize), ...(lado ? { lado } : {}) } as SceneItem],
      });
      const secondOf = (scene: Scene) => assembleScene(scene, manifest).items.find((drawn) => drawn.key === "monitor-1");
      expect(secondOf(sceneOn())?.rotationY).toBe(rightTurn);
      expect(secondOf(sceneOn("esquerda"))?.rotationY).toBe(leftTurn);
      for (const [before, after] of [
        [sceneOn(), sceneOn("esquerda")],
        [sceneOn("esquerda"), sceneOn()],
      ] as const) {
        expect(motions(reconcileScenes(before, after, true))).toEqual([
          ["monitor-0", null],
          ["monitor-1", "swap_in"],
          ["monitor-1", "exit"],
        ]);
      }
    },
  );

  it("adicionar o segundo por edição: ele entra, e o principal fica com a mesma chave", () => {
    const next = reconcileScenes(sceneWith(at(27)), sceneWith(at(27), at(27)), true);
    expect(motions(next)).toEqual([
      ["monitor-0", null],
      ["monitor-1", "enter"],
    ]);
    expect(next.entries[0]?.id).toBe("monitor-0@0");
  });

  it("cena de link com um monitor em retrato: os modelos 3D chegam depois e as peças aparecem no lugar, sem animar", () => {
    const scene = sceneWith(at(27), at(24, "retrato"));
    const start = initialEntries(assembleScene(scene, null).items);
    const next = reconcileEntries(start, assembleScene(scene, manifest).items, false);
    expect(motions(next)).toEqual([
      ["monitor-0", null],
      ["monitor-1", null],
    ]);
    const second = next.entries[1]?.item.body;
    expect(second?.kind === "model" && second.portrait).toBe(true);
  });

  it("na montagem inicial de um link com retrato, nada anima", () => {
    const scene = sceneWith(at(27, "retrato"), at(24, "retrato"));
    expect(motions(initialEntries(assembleScene(scene, manifest).items))).toEqual([
      ["monitor-0", null],
      ["monitor-1", null],
    ]);
  });
});
