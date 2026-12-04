import { act, createRoot, extend, type ReconcilerRoot } from "@react-three/fiber";
import { createElement, Suspense, use, type ReactElement } from "react";
import { Group as ThreeGroup, Scene as ThreeScene } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssembledItem, BoxBody } from "@/lib/scene/assembly";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { useViewStore } from "@/store/view-store";
import { ENTER_DROP, ENTER_MS, EXIT_MS, GLIDE_MS, type ItemEntry } from "./item-motion";
import { ItemMotion, PlacedItem } from "./ItemMotion";
import { SceneItems } from "./SceneItems";

/**
 * O reconciliador do R3F de verdade (grupos do three), sem WebGL: os quadros
 * e o relógio são da mão do teste. `useFrame` guarda o callback e `invalidate`
 * conta os quadros pedidos.
 */
const harness = vi.hoisted(() => ({
  frames: new Set<() => void>(),
  invalidate: vi.fn(),
  now: 0,
  scene: undefined as unknown as Scene,
}));

vi.mock("@react-three/fiber", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@react-three/fiber")>();
  const React = await import("react");
  function useFrame(callback: () => void) {
    const latest = React.useRef(callback);
    React.useLayoutEffect(() => {
      latest.current = callback;
    });
    React.useLayoutEffect(() => {
      const run = () => latest.current();
      harness.frames.add(run);
      return () => {
        harness.frames.delete(run);
      };
    }, []);
  }
  function useThree<T>(selector: (state: { invalidate: () => void }) => T): T {
    return selector({ invalidate: harness.invalidate });
  }
  return { ...actual, useFrame, useThree };
});
vi.mock("./ItemBodyView", () => ({ ItemBodyView: () => null }));
vi.mock("@/store/SceneStoreProvider", () => ({
  useSceneStore: <T>(selector: (state: { scene: Scene }) => T): T =>
    selector({ scene: harness.scene }),
}));
vi.mock("@/lib/scene/device-profile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/scene/device-profile")>()),
  deviceQualityLevel: () => "high",
}));

type Group = ReactElement<{
  position?: unknown;
  "rotation-y"?: number;
  scale?: readonly number[];
  children: Group | ReactElement<{ body: unknown }>;
}>;

const BOX: BoxBody = {
  kind: "box",
  size: [0.21, 0.45, 0.45],
  center: [0, 0.225, 0],
  color: "#4a4e69",
};

function item(key: string, overrides: Partial<AssembledItem> = {}): AssembledItem {
  return {
    key,
    slot: "pc",
    position: [0.45, 0.75, -0.05],
    rotationY: 0,
    mirrorX: false,
    body: BOX,
    ...overrides,
  };
}

/** O grupo do lugar, o da animação e o do giro, de fora para dentro. */
function groupsOf(placed: AssembledItem) {
  const outer = PlacedItem({ item: placed }) as Group;
  const motion = outer.props.children as Group;
  const turn = motion.props.children as Group;
  const body = turn.props.children as ReactElement<{ body: unknown }>;
  return { outer, motion, turn, body };
}

describe("PlacedItem", () => {
  it("espelha em X (scale.x = -1) só o item marcado, sem mexer em Y e Z", () => {
    expect(groupsOf(item("pc", { mirrorX: true })).turn.props.scale).toEqual([-1, 1, 1]);
    expect(groupsOf(item("monitor-0", { slot: "monitor" })).turn.props.scale).toEqual([1, 1, 1]);
  });

  it("põe a peça na posição e no giro da montagem, com o corpo dentro", () => {
    const chair = item("cadeira", { slot: "cadeira", position: [0, 0, 0.55], rotationY: Math.PI });
    const { outer, motion, turn, body } = groupsOf(chair);
    expect(outer.props.position).toEqual([0, 0, 0.55]);
    expect(turn.props["rotation-y"]).toBe(Math.PI);
    expect(body.props.body).toBe(BOX);
    // O grupo da animação não tem transform no React: quem mexe nele é o quadro.
    expect(motion.props.position).toBeUndefined();
    expect(motion.props.scale).toBeUndefined();
  });
});

const FRAME_MS = 16;

// O `<Canvas>` registra o THREE inteiro; sem ele, só o que a peça usa.
extend({ Group: ThreeGroup });

/** Uma cena do R3F sem WebGL: o renderizador é de mentira e os quadros vêm do teste. */
async function mountRoot(): Promise<{ root: ReconcilerRoot<HTMLCanvasElement>; scene: ThreeScene }> {
  const canvas = {
    style: {},
    parentElement: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as HTMLCanvasElement;
  const gl = {
    render: () => undefined,
    setSize: () => undefined,
    setPixelRatio: () => undefined,
    getPixelRatio: () => 1,
    dispose: () => undefined,
    domElement: canvas,
    shadowMap: {},
    xr: {
      enabled: false,
      isPresenting: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      setAnimationLoop: () => undefined,
    },
  };
  const scene = new ThreeScene();
  const root = createRoot(canvas);
  await root.configure({
    gl: gl as never,
    scene,
    size: { width: 100, height: 100, top: 0, left: 0 },
    dpr: 1,
    frameloop: "never",
  });
  return { root, scene };
}

async function render(root: ReconcilerRoot<HTMLCanvasElement>, element: ReactElement) {
  await act(async () => {
    root.render(element);
  });
}

/** Desenha um quadro `ms` depois do anterior e diz se algum quadro novo foi pedido. */
async function frame(ms = FRAME_MS): Promise<boolean> {
  harness.now += ms;
  const before = harness.invalidate.mock.calls.length;
  await act(async () => {
    for (const run of [...harness.frames]) run();
  });
  return harness.invalidate.mock.calls.length > before;
}

/**
 * Desenha quadros enquanto a cena pede mais, como o `frameloop="demand"`.
 * Devolve quantos quadros foram desenhados.
 */
async function runUntilIdle(ms = FRAME_MS, limit = 200): Promise<number> {
  let count = 0;
  while (count < limit) {
    count += 1;
    if (!(await frame(ms))) return count;
  }
  throw new Error(`a animação não parou em ${limit} quadros`);
}

/** O grupo que a animação move e escala, de cada peça desenhada. */
function motionGroups(scene: ThreeScene): ThreeGroup[] {
  return scene.children.map((outer) => {
    const motion = outer.children[0];
    if (!(motion instanceof ThreeGroup)) throw new Error("peça sem o grupo da animação");
    return motion;
  });
}

function onlyMotionGroup(scene: ThreeScene): ThreeGroup {
  const groups = motionGroups(scene);
  expect(groups).toHaveLength(1);
  const [group] = groups;
  if (!group) throw new Error("sem peça");
  return group;
}

function expectAtRest(group: ThreeGroup) {
  expect(group.scale.toArray()).toEqual([1, 1, 1]);
  // `-0` do deslize que chegou também é zero.
  expect(group.position.toArray().map((value) => value + 0)).toEqual([0, 0, 0]);
  expect(group.visible).toBe(true);
}

function entryOf(placed: AssembledItem, motion: ItemEntry["motion"], id = `${placed.key}@1`) {
  return { id, item: placed, productId: undefined, motion } satisfies ItemEntry;
}

describe("ItemMotion no reconciliador do R3F", () => {
  let root: ReconcilerRoot<HTMLCanvasElement>;
  let scene: ThreeScene;
  const onExited = vi.fn();
  const keyboard = item("teclado", { slot: "teclado", position: [0, 0.75, 0.2] });

  function motion(entry: ItemEntry, animateMoves = true) {
    return createElement(ItemMotion, { entry, animateMoves, onExited });
  }

  beforeEach(async () => {
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    harness.frames.clear();
    harness.invalidate.mockClear();
    harness.now = 10_000;
    onExited.mockClear();
    vi.spyOn(performance, "now").mockImplementation(() => harness.now);
    ({ root, scene } = await mountRoot());
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    vi.restoreAllMocks();
  });

  it("peça sem animação aparece no lugar e não pede quadro nenhum", async () => {
    await render(root, motion(entryOf(keyboard, null)));
    expectAtRest(onlyMotionGroup(scene));
    expect(harness.invalidate).not.toHaveBeenCalled();
    expect(await frame()).toBe(false);
  });

  it("a peça que entra parte 4 cm acima e menor, já no primeiro quadro", async () => {
    await render(root, motion(entryOf(keyboard, "enter")));
    const group = onlyMotionGroup(scene);
    expect(group.scale.x).toBeCloseTo(0.9, 9);
    expect(group.position.y).toBeCloseTo(ENTER_DROP, 9);
    expect(harness.invalidate).toHaveBeenCalledTimes(1);
  });

  for (const step of [16, 33]) {
    it(`a entrada termina exatamente no lugar e para de pedir quadros (passo de ${step} ms)`, async () => {
      await render(root, motion(entryOf(keyboard, "enter")));
      const group = onlyMotionGroup(scene);
      let peak = 0;
      let lowest = Number.POSITIVE_INFINITY;
      let frames = 0;
      while (await frame(step)) {
        frames += 1;
        peak = Math.max(peak, group.scale.x);
        lowest = Math.min(lowest, group.position.y);
        expect(frames).toBeLessThan(100);
      }
      expectAtRest(group);
      expect(peak).toBeLessThanOrEqual(1.02);
      expect(lowest).toBeGreaterThanOrEqual(0);
      expect(frames).toBe(Math.ceil(ENTER_MS / step));
      // Quadros desenhados por outro motivo não reabrem a animação.
      for (let extra = 0; extra < 5; extra += 1) {
        expect(await frame(step)).toBe(false);
      }
      expectAtRest(group);
      expect(onExited).not.toHaveBeenCalled();
    });
  }

  it("um quadro travado de 500 ms não pula a entrada", async () => {
    await render(root, motion(entryOf(keyboard, "enter")));
    const group = onlyMotionGroup(scene);
    await frame();
    await frame();
    expect(await frame(500)).toBe(true);
    expect(group.scale.x).not.toBe(1);
    expect(await runUntilIdle()).toBeGreaterThan(10);
    expectAtRest(group);
  });

  it("a peça que sai encolhe, some e avisa uma vez só", async () => {
    await render(root, motion(entryOf(keyboard, "exit")));
    const group = onlyMotionGroup(scene);
    const frames = await runUntilIdle();
    expect(frames).toBe(Math.ceil(EXIT_MS / FRAME_MS) + 1);
    expect(group.visible).toBe(false);
    expect(onExited).toHaveBeenCalledTimes(1);
    expect(onExited).toHaveBeenCalledWith("teclado@1");
    await frame();
    await frame();
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("remover durante a entrada: encolhe de onde estava, sem voltar ao começo", async () => {
    await render(root, motion(entryOf(keyboard, "enter")));
    const group = onlyMotionGroup(scene);
    for (let index = 0; index < 8; index += 1) await frame();
    const scaleBefore = group.scale.x;
    const liftBefore = group.position.y;
    expect(scaleBefore).toBeGreaterThan(0.9);
    await render(root, motion(entryOf(keyboard, "exit")));
    // A mesma chave: o mesmo grupo, que parte da pose em que estava.
    expect(onlyMotionGroup(scene)).toBe(group);
    expect(group.scale.x).toBeCloseTo(scaleBefore, 9);
    expect(group.position.y).toBeCloseTo(liftBefore, 9);
    await runUntilIdle();
    expect(group.visible).toBe(false);
    expect(group.position.y).toBeCloseTo(liftBefore, 9);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("mudar de lugar no tampo desliza de onde estava até o lugar novo", async () => {
    await render(root, motion(entryOf(keyboard, null)));
    const group = onlyMotionGroup(scene);
    await render(root, motion(entryOf({ ...keyboard, position: [0.3, 0.75, 0.2] }, null)));
    // O grupo de fora já está no lugar novo; o da animação compensa a diferença.
    expect(group.parent?.position.toArray()).toEqual([0.3, 0.75, 0.2]);
    expect(group.position.x).toBeCloseTo(-0.3, 9);
    expect(harness.invalidate).toHaveBeenCalled();
    const frames = await runUntilIdle();
    expect(frames).toBe(Math.ceil(GLIDE_MS / FRAME_MS) + 1);
    expectAtRest(group);
  });

  it("mudar de lugar sem animação vai direto", async () => {
    await render(root, motion(entryOf(keyboard, null), false));
    const group = onlyMotionGroup(scene);
    await render(root, motion(entryOf({ ...keyboard, position: [0.3, 0.75, 0.2] }, null), false));
    expectAtRest(group);
    expect(await frame()).toBe(false);
  });

  /** Suspende enquanto tiver uma promessa: algo acima da peça que ainda carrega. */
  function Gate({ wait }: { wait: Promise<void> | null }) {
    if (wait) use(wait);
    return null;
  }

  function behindGate(entry: ItemEntry, wait: Promise<void> | null) {
    return createElement(
      Suspense,
      { fallback: null },
      createElement(Gate, { wait }),
      motion(entry),
    );
  }

  it("a peça remontada depois de algo acima suspender não repete a entrada", async () => {
    const entry = entryOf(keyboard, "enter");
    await render(root, behindGate(entry, null));
    const group = onlyMotionGroup(scene);
    await runUntilIdle();
    expectAtRest(group);

    let release = () => undefined as void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    await render(root, behindGate(entry, wait));
    await act(async () => {
      release();
      await wait;
    });
    await render(root, behindGate(entry, null));
    harness.invalidate.mockClear();

    // Os efeitos rodaram de novo com o mesmo `entry.motion`: a peça fica no lugar.
    expect(onlyMotionGroup(scene)).toBe(group);
    expectAtRest(group);
    expect(await frame()).toBe(false);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });

  it("a saída depois da entrada ainda toca: só a mesma animação não repete", async () => {
    await render(root, motion(entryOf(keyboard, "enter")));
    const group = onlyMotionGroup(scene);
    await runUntilIdle();
    await render(root, motion(entryOf(keyboard, "exit")));
    expect(await runUntilIdle()).toBeGreaterThan(1);
    expect(group.visible).toBe(false);
    expect(onExited).toHaveBeenCalledTimes(1);
  });
});

describe("SceneItems", () => {
  let root: ReconcilerRoot<HTMLCanvasElement>;
  let scene: ThreeScene;
  let reducedMotion = false;

  const keyboard = item("teclado", { slot: "teclado", position: [0, 0.75, 0.2] });
  const compact = item("teclado", {
    slot: "teclado",
    position: [0, 0.75, 0.2],
    body: { ...BOX, size: [0.3, 0.03, 0.1] },
  });
  const tkl = item("teclado", {
    slot: "teclado",
    position: [0, 0.75, 0.2],
    body: { ...BOX, size: [0.36, 0.03, 0.13] },
  });
  const mouse = item("mouse", { slot: "mouse", position: [0.3, 0.75, 0.2] });

  /** A cena do store: outra cena é edição de quem usa. */
  function sceneOf(itens: Scene["itens"]): Scene {
    return { ...createEmptyScene(), itens };
  }

  async function show(items: readonly AssembledItem[], storeScene = harness.scene) {
    harness.scene = storeScene;
    await render(root, createElement(SceneItems, { items }));
  }

  function poses() {
    return motionGroups(scene).map((group) => ({
      scale: Number(group.scale.x.toFixed(3)),
      visible: group.visible,
    }));
  }

  beforeEach(async () => {
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    harness.frames.clear();
    harness.invalidate.mockClear();
    harness.now = 10_000;
    reducedMotion = false;
    vi.stubGlobal("window", { matchMedia: () => ({ matches: reducedMotion }) });
    vi.spyOn(performance, "now").mockImplementation(() => harness.now);
    useViewStore.setState({ quality: "medium", effectsFailed: false });
    harness.scene = sceneOf([{ slot: "teclado", produto_id: "kb-0" }]);
    ({ root, scene } = await mountRoot());
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("na montagem (setup salvo, link), as peças aparecem no lugar", async () => {
    await show([keyboard, mouse]);
    expect(poses()).toEqual([
      { scale: 1, visible: true },
      { scale: 1, visible: true },
    ]);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });

  it("peça que chega do catálogo sem a cena mudar aparece no lugar", async () => {
    await show([keyboard]);
    await show([keyboard, mouse]);
    expect(poses()).toEqual([
      { scale: 1, visible: true },
      { scale: 1, visible: true },
    ]);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });

  it("remontar o componente com a cena já editada não anima", async () => {
    await show([keyboard]);
    await show([keyboard, mouse], sceneOf([{ slot: "mouse", produto_id: "ms-1" }]));
    await act(async () => {
      root.unmount();
    });
    harness.invalidate.mockClear();
    ({ root, scene } = await mountRoot());
    await show([keyboard, mouse]);
    expect(poses()).toEqual([
      { scale: 1, visible: true },
      { scale: 1, visible: true },
    ]);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });

  it("peça escolhida por quem edita entra com a mola e a cena para no fim", async () => {
    await show([keyboard]);
    await show([keyboard, mouse], sceneOf([{ slot: "mouse", produto_id: "ms-1" }]));
    expect(poses()[1]?.scale).toBeCloseTo(0.9, 3);
    await runUntilIdle();
    expect(poses()).toEqual([
      { scale: 1, visible: true },
      { scale: 1, visible: true },
    ]);
    expect(harness.frames.size).toBe(2);
  });

  it("com menos movimento pedido pelo sistema, a peça escolhida aparece direto", async () => {
    reducedMotion = true;
    await show([keyboard]);
    await show([keyboard, mouse], sceneOf([{ slot: "mouse", produto_id: "ms-1" }]));
    expect(poses()).toEqual([
      { scale: 1, visible: true },
      { scale: 1, visible: true },
    ]);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });

  it("na qualidade baixa, a troca é direta e não sobra peça", async () => {
    useViewStore.setState({ quality: "low" });
    await show([keyboard]);
    await show([compact], sceneOf([{ slot: "teclado", produto_id: "kb-a" }]));
    expect(poses()).toEqual([{ scale: 1, visible: true }]);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });

  it("escolher A e logo B: no fim só B fica, inteira, e nada mais pede quadros", async () => {
    await show([keyboard]);
    await show([compact], sceneOf([{ slot: "teclado", produto_id: "kb-a" }]));
    await frame();
    await frame();
    await frame();
    await show([tkl], sceneOf([{ slot: "teclado", produto_id: "kb-b" }]));
    expect(motionGroups(scene)).toHaveLength(3);
    await runUntilIdle();
    expect(motionGroups(scene)).toHaveLength(1);
    expect(poses()).toEqual([{ scale: 1, visible: true }]);
    expect(harness.frames.size).toBe(1);
    expect(await frame()).toBe(false);
  });

  it("remover a peça durante a entrada: ela sai e deixa a cena", async () => {
    await show([keyboard]);
    await show([keyboard, mouse], sceneOf([{ slot: "mouse", produto_id: "ms-1" }]));
    await frame();
    await frame();
    await show([keyboard], sceneOf([]));
    await runUntilIdle();
    expect(poses()).toEqual([{ scale: 1, visible: true }]);
    expect(await frame()).toBe(false);
  });

  it("só a cor mudou: a peça fica, sem animação", async () => {
    await show([keyboard]);
    const white = { ...keyboard, body: { ...BOX, color: "#ffffff" } };
    await show([white], sceneOf([{ slot: "teclado", produto_id: "kb-0", cor: "#ffffff" }]));
    expect(poses()).toEqual([{ scale: 1, visible: true }]);
    expect(harness.invalidate).not.toHaveBeenCalled();
  });
});
