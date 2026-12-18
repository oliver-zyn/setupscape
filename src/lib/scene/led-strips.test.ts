import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { MONITOR_VESA } from "@/lib/models/monitor-arm-models";
import { MONITOR_MODELS } from "@/lib/models/monitor-models";
import { ROOM, type Vec3 } from "./anchors";
import {
  assembleScene,
  MONITOR_ARM_KEY,
  SECOND_MONITOR_TURN,
  type AssembledItem,
  type AssembledScene,
} from "./assembly";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, mainTopRect, type DeskModelId } from "./desks";
import {
  DESK_STRIP_BACK_INSET,
  ledStripColor,
  type AssembledStrip,
} from "./led-strips";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation, MonitorStand } from "./slots";
import type { MonitorFormat } from "@/lib/pieces/options";

const ROOT = process.cwd();

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** Os monitores pelo modelo: o plano de 27", o ultrawide curvo de 34" e o superwide de 49". */
const MONITORS = {
  m27: { formato: "plano", tamanho: 27 },
  m34c: { formato: "ultrawide_curvo", tamanho: 34 },
  m49s: { formato: "superwide_curvo", tamanho: 49 },
} as const satisfies Record<string, { formato: MonitorFormat; tamanho: number }>;

function monitor(name: keyof typeof MONITORS, orientacao: MonitorOrientation = "paisagem", suporte?: MonitorStand): SceneItem {
  return { slot: "monitor", ...MONITORS[name], orientacao, ...(suporte ? { suporte } : {}) };
}

function sceneWith(
  fitas: Scene["fitas"],
  monitors: SceneItem[] = [],
  desk: DeskModelId = "desk_120",
  extra: Partial<Scene> = {},
): Scene {
  const empty = createEmptyScene();
  return { ...empty, ...extra, mesa: { ...empty.mesa, modelo: desk }, ...(fitas ? { fitas } : {}), itens: monitors };
}

function assemble(scene: Scene, manifest: ModelManifest | null = MANIFEST): AssembledScene {
  return assembleScene(scene, manifest);
}

const monitorsOf = (assembled: AssembledScene): AssembledItem[] =>
  assembled.items.filter((item) => item.slot === "monitor" && item.key !== MONITOR_ARM_KEY);

/** Extensão da fita no mundo: comprimento em x (paisagem) ou em y (retrato). */
function stripSpan(strip: AssembledStrip): { minX: number; maxX: number; minY: number; maxY: number } {
  const [x, y] = strip.position;
  const portrait = Math.abs(strip.rotation[2]) > 1e-9;
  const halfX = portrait ? 0.006 : strip.length / 2;
  const halfY = portrait ? strip.length / 2 : 0.006;
  return { minX: x - halfX, maxX: x + halfX, minY: y - halfY, maxY: y + halfY };
}

describe("fitas de LED: cor, peça e cena sem fitas", () => {
  it("sem fitas (ou com todas apagadas), nada muda: sem fitas e sem decalques", () => {
    for (const fitas of [undefined, { mesa: false, monitor: false }]) {
      const scene = sceneWith(fitas, [monitor("m27")]);
      expect(assemble(scene).ledStrips).toEqual({ items: [], glow: [] });
      expect(ledStripColor(scene)).toBeNull();
    }
  });

  it("a cor é a própria, senão a da luz do quarto, senão o roxo padrão", () => {
    expect(ledStripColor(sceneWith({ mesa: true }))).toBe("#9050ff");
    const lit = { ambiente: { cor: "#2cc8e8", intensidade: 0.5 } };
    expect(ledStripColor(sceneWith({ mesa: true }, [], "desk_120", lit))).toBe("#2cc8e8");
    expect(ledStripColor(sceneWith({ mesa: true, cor: "#ff4fa8" }, [], "desk_120", lit))).toBe("#ff4fa8");
  });

  it("só a fita atrás do monitor, sem monitor na cena: nada é desenhado nem entra na lista", () => {
    const scene = sceneWith({ monitor: true });
    expect(assemble(scene).ledStrips).toEqual({ items: [], glow: [] });
    expect(buildPartsList(scene)).toEqual([]);
    expect(assemble(sceneWith({ monitor: true }, [monitor("m27")])).ledStrips.items).toHaveLength(1);
  });

  it("sem o GLB da fita, ela aparece como uma caixa fina no mesmo lugar", () => {
    const scene = sceneWith({ mesa: true });
    const [box] = assembleScene(scene, null).ledStrips.items;
    const [model] = assemble(scene).ledStrips.items;
    expect(box?.body.kind).toBe("box");
    expect(box?.position).toEqual(model?.position);
  });
});

describe("fita sob a mesa", () => {
  it.each(DESK_MODEL_IDS)("%s: sob o tampo principal, perto da borda de trás, entre as pernas", (desk) => {
    const { items, glow } = assemble(sceneWith({ mesa: true }, [], desk)).ledStrips;
    expect(items).toHaveLength(1);
    const [strip] = items as [AssembledStrip];
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    expect(strip.place).toBe("mesa");
    expect(strip.rotation).toEqual([0, 0, 0]);
    expect(strip.position[1]).toBeCloseTo(DESK_TOP_Y - 0.03, 9);
    expect(strip.position[2]).toBeCloseTo(top.minZ + DESK_STRIP_BACK_INSET, 9);
    // Na frente da travessa de trás (até 0,05 da borda), sem passar do tampo.
    expect(strip.position[2] - 0.006).toBeGreaterThan(top.minZ + 0.05);
    const span = stripSpan(strip);
    expect(span.minX).toBeGreaterThanOrEqual(top.minX + 0.075);
    expect(span.maxX).toBeLessThanOrEqual(top.maxX - 0.075);
    expect(strip.length).toBeGreaterThan(0.6);
    // O degradê no chão e o pé da parede.
    expect(glow.map((decal) => decal.name)).toEqual(["brilho_fita_chao", "brilho_fita_pe_da_parede"]);
    const [floor, wall] = glow;
    expect(floor?.position[1]).toBeLessThan(0.002);
    expect(floor?.rotation).toEqual([-Math.PI / 2, 0, 0]);
    expect(wall?.position[2]).toBeGreaterThan(ROOM.backWallZ);
    expect(wall?.position[2]).toBeLessThan(top.minZ);
  });

  it("na mesa com gaveteiro, não atravessa o gaveteiro (x de -0,555 a -0,155)", () => {
    const [strip] = assemble(sceneWith({ mesa: true }, [], "desk_120_drawers")).ledStrips.items as [AssembledStrip];
    expect(stripSpan(strip).minX).toBeGreaterThan(-0.155);
  });

  it("na mesa de dois gaveteiros, vai de um gaveteiro ao outro sem atravessar nenhum (x de -0,39 a 0,39)", () => {
    const [strip] = assemble(sceneWith({ mesa: true }, [], "desk_160_drawers")).ledStrips.items as [AssembledStrip];
    const span = stripSpan(strip);
    expect(span.minX).toBeGreaterThan(-0.39);
    expect(span.maxX).toBeLessThan(0.39);
    expect(strip.length).toBeGreaterThan(0.7);
    // No meio da mesa, como a mesa é simétrica.
    expect(strip.position[0]).toBeCloseTo(0, 9);
  });

  it("o modelo estica só em x, no comprimento; sem o GLB, a caixa fina pende da face de fixação", () => {
    const [model] = assemble(sceneWith({ mesa: true })).ledStrips.items as [AssembledStrip];
    expect(model.body.kind).toBe("model");
    if (model.body.kind === "model") {
      expect(model.body.model.id).toBe("led_strip");
      expect(model.body.scale).toEqual([model.length, 1, 1]);
      expect(model.body.fallback.center[1]).toBeCloseTo(-0.003, 9);
    }
    const [box] = assemble(sceneWith({ mesa: true }), null).ledStrips.items as [AssembledStrip];
    expect(box.body).toMatchObject({ kind: "box", size: [box.length, 0.006, 0.012], center: [0, -0.003, 0] });
  });
});

describe("fita atrás do monitor", () => {
  /** O centro da fita no sistema do monitor (girado com ele): x ao longo da tela, z para onde ela olha. */
  function inMonitor(strip: AssembledStrip, item: AssembledItem): Vec3 {
    const [dx, dy, dz]: Vec3 = [
      strip.position[0] - item.position[0],
      strip.position[1] - item.position[1],
      strip.position[2] - item.position[2],
    ];
    const [cos, sin] = [Math.cos(item.rotationY), Math.sin(item.rotationY)];
    return [dx * cos - dz * sin, dy, dx * sin + dz * cos];
  }

  function expectBehind(strip: AssembledStrip, item: AssembledItem) {
    // Colada na traseira da carcaça (VESA z = -0,030), deitada com a luz para a parede, girada com o monitor.
    expect(inMonitor(strip, item)[2]).toBeCloseTo(-0.0305, 9);
    expect(strip.rotation[0]).toBeCloseTo(Math.PI / 2, 9);
    expect(strip.rotation[1]).toBeCloseTo(item.rotationY, 9);
    expect(strip.position[2] - 0.006).toBeGreaterThan(ROOM.backWallZ);
  }

  it.each(["direita", "esquerda"] as const)("o segundo à %s: uma por monitor desenhado, com halo na parede, girada com ele", (lado) => {
    const second = { ...monitor("m27"), ...(lado === "esquerda" ? { lado } : {}) } as SceneItem;
    const assembled = assemble(sceneWith({ monitor: true }, [monitor("m27"), second]));
    const monitors = monitorsOf(assembled);
    expect(monitors[1]?.rotationY).toBeCloseTo((lado === "esquerda" ? 1 : -1) * SECOND_MONITOR_TURN, 9);
    const { items, glow } = assembled.ledStrips;
    expect(items).toHaveLength(2);
    expect(glow.map((decal) => decal.name)).toEqual(["brilho_fita_monitor_0", "brilho_fita_monitor_1"]);
    items.forEach((strip, index) => {
      const item = monitors[index] as AssembledItem;
      expectBehind(strip, item);
      const width = MONITOR_MODELS.monitor_27_flat.width;
      expect(strip.length).toBeCloseTo(0.8 * 0.78 * width, 9);
      const span = stripSpan(strip);
      // Dentro da parte plana da carcaça (0,78 da largura menos 1 cm de cada lado), ao longo da tela.
      const [along] = inMonitor(strip, item);
      expect(along - strip.length / 2).toBeGreaterThanOrEqual(-(0.78 * width) / 2 + 0.01);
      expect(along + strip.length / 2).toBeLessThanOrEqual((0.78 * width) / 2 - 0.01);
      // Acima do pescoço (0,04 sobre o centro do painel).
      expect(span.minY).toBeGreaterThan(item.position[1] + MONITOR_VESA.monitor_27_flat.y + 0.04);
      expect(glow[index]?.position[2]).toBeGreaterThan(ROOM.backWallZ);
    });
  });

  it("em retrato, gira com o painel: de pé, ao lado do centro e longe do pescoço", () => {
    const assembled = assemble(sceneWith({ monitor: true }, [monitor("m27", "retrato")]));
    const [item] = monitorsOf(assembled) as [AssembledItem];
    const [strip] = assembled.ledStrips.items as [AssembledStrip];
    expectBehind(strip, item);
    expect(strip.rotation[2]).toBeCloseTo(Math.PI / 2, 9);
    const span = stripSpan(strip);
    const neckHalf = 0.065 / 2;
    expect(span.maxX).toBeLessThan(item.position[0] - neckHalf);
    const panelCenter = item.position[1] + 0.105 + MONITOR_MODELS.monitor_27_flat.width / 2;
    expect((span.minY + span.maxY) / 2).toBeCloseTo(panelCenter, 9);
  });

  it.each([
    ["simples", [monitor("m27", "paisagem", "braco")]],
    ["duplo", [monitor("m27", "paisagem", "braco"), monitor("m27", "paisagem", "braco")]],
    [
      "duplo, com o segundo à esquerda",
      [monitor("m27", "paisagem", "braco"), { ...monitor("m27", "paisagem", "braco"), lado: "esquerda" } as SceneItem],
    ],
  ] as const)("no braço %s, uma fita e um halo por monitor, nenhum no braço; a lista e o card contam igual", (_kind, monitors) => {
    const scene = sceneWith({ monitor: true }, [...monitors]);
    const assembled = assemble(scene);
    expect(assembled.items.some((item) => item.key === MONITOR_ARM_KEY)).toBe(true);
    const { items, glow } = assembled.ledStrips;
    expect(items).toHaveLength(monitors.length);
    expect(glow).toHaveLength(monitors.length);
    expect(items.map((strip) => strip.key)).toEqual(monitorsOf(assembled).map((item) => `fita-${item.key}`));
    const line = buildPartsList(scene)
      .flatMap((group) => group.lines)
      .find((entry) => entry.name === "Fita de LED");
    expect(line?.quantity).toBe(items.length);
    const card = cardParts(scene).find((part) => part.label === "Fita de LED");
    expect(card?.name).toBe(items.length > 1 ? `${items.length}× Fita de LED` : "Fita de LED");
  });

  it("no braço, acompanha o monitor no ar e fica fora da placa VESA", () => {
    const assembled = assemble(sceneWith({ monitor: true }, [monitor("m27", "paisagem", "braco")]));
    expect(assembled.items.some((item) => item.key === MONITOR_ARM_KEY)).toBe(true);
    const [item] = monitorsOf(assembled) as [AssembledItem];
    const [strip] = assembled.ledStrips.items as [AssembledStrip];
    expectBehind(strip, item);
    // A placa tem 0,11 de lado em volta do ponto VESA.
    expect(stripSpan(strip).minY).toBeGreaterThan(item.position[1] + MONITOR_VESA.monitor_27_flat.y + 0.055);
  });

  it.each([
    ["m34c", 1.8],
    ["m49s", 1],
  ] as const)("no curvo (%s), a fita reta encosta no meio e a ponta fica a no máximo 2 cm da carcaça", (id, radius) => {
    const [strip] = assemble(sceneWith({ monitor: true }, [monitor(id)])).ledStrips.items as [AssembledStrip];
    const half = strip.length / 2;
    expect(radius - Math.sqrt(radius * radius - half * half)).toBeLessThanOrEqual(0.02 + 1e-9);
  });

  it("sem monitor desenhado, a fita de trás dele não aparece; a da mesa continua", () => {
    const { items } = assemble(sceneWith({ mesa: true, monitor: true })).ledStrips;
    expect(items.map((strip) => strip.key)).toEqual(["fita-mesa"]);
  });
});

describe("fitas na lista de peças e no card", () => {
  it("uma linha \"Fita de LED\" nos extras, contando a da mesa e a de cada monitor, com a cor delas", () => {
    const scene = sceneWith({ mesa: true, monitor: true, cor: "#ff4fa8" }, [monitor("m27"), monitor("m27")]);
    const extras = buildPartsList(scene).find((group) => group.id === "extras");
    expect(extras?.lines).toEqual([
      expect.objectContaining({ name: "Fita de LED", quantity: 3, color: "#ff4fa8" }),
    ]);
    expect(cardParts(scene)).toContainEqual(expect.objectContaining({ label: "Fita de LED", name: "3× Fita de LED" }));
  });

  it("sem fita acesa, nem a lista nem o card falam dela", () => {
    const scene = sceneWith(undefined, [monitor("m27")]);
    expect(buildPartsList(scene).some((group) => group.id === "extras")).toBe(false);
    expect(cardParts(scene).some((part) => part.label === "Fita de LED")).toBe(false);
  });
});
