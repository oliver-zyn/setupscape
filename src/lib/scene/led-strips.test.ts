import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { sceneProductIds } from "@/lib/panel/scene-products";
import { buildPartsList } from "@/lib/parts/parts-list";
import { cardParts } from "@/lib/share-card/card-parts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { MONITOR_VESA } from "@/lib/models/monitor-arm-models";
import { MONITOR_MODELS } from "@/lib/models/monitor-models";
import { ROOM } from "./anchors";
import { assembleScene, MONITOR_ARM_KEY, type AssembledItem, type AssembledScene } from "./assembly";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, mainTopRect, type DeskModelId } from "./desks";
import {
  DESK_STRIP_BACK_INSET,
  LED_STRIP_PRODUCT_ID,
  ledStripColor,
  ledStripProductIds,
  type AssembledStrip,
} from "./led-strips";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { MonitorOrientation, MonitorStand } from "./slots";

const ROOT = process.cwd();

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

const MANUAL = (
  JSON.parse(readFileSync(path.join(ROOT, "data", "catalog", "manual.json"), "utf8")) as { produtos: PublicProduct[] }
).produtos;

function manual(id: string): PublicProduct {
  const product = MANUAL.find((candidate) => candidate.id === id);
  if (!product) throw new Error(`${id} fora do manual.json`);
  return product;
}

function monitorProduct(id: string, modelo: string): PublicProduct {
  return { id, categoria: "monitor", nome: id, marca: "Marca", specs: {}, modelo_3d_id: modelo, params_3d: {} };
}

const PRODUCTS: PublicProduct[] = [
  monitorProduct("m27", "monitor_27_flat"),
  monitorProduct("m34c", "monitor_ultrawide_curved"),
  monitorProduct("m49s", "monitor_superwide_curved"),
  manual(LED_STRIP_PRODUCT_ID),
  manual("braco-articulado-simples"),
  manual("braco-articulado-duplo"),
];
const lookup = (id: string) => PRODUCTS.find((product) => product.id === id);

function monitor(produto_id: string, orientacao: MonitorOrientation = "paisagem", suporte?: MonitorStand): SceneItem {
  return { slot: "monitor", produto_id, orientacao, ...(suporte ? { suporte } : {}) };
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
  return assembleScene(scene, lookup, manifest);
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
  it("sem fitas (ou com todas apagadas), nada muda: sem fitas, sem decalques e sem peça a carregar", () => {
    for (const fitas of [undefined, { mesa: false, monitor: false }]) {
      const scene = sceneWith(fitas, [monitor("m27")]);
      expect(assemble(scene).ledStrips).toEqual({ items: [], glow: [] });
      expect(ledStripColor(scene)).toBeNull();
      expect(ledStripProductIds(scene)).toEqual([]);
      expect(sceneProductIds(scene)).not.toContain(LED_STRIP_PRODUCT_ID);
    }
  });

  it("a cor é a própria, senão a da luz do quarto, senão o roxo padrão", () => {
    expect(ledStripColor(sceneWith({ mesa: true }))).toBe("#9050ff");
    const lit = { ambiente: { cor: "#2cc8e8", intensidade: 0.5 } };
    expect(ledStripColor(sceneWith({ mesa: true }, [], "desk_120", lit))).toBe("#2cc8e8");
    expect(ledStripColor(sceneWith({ mesa: true, cor: "#ff4fa8" }, [], "desk_120", lit))).toBe("#ff4fa8");
  });

  it("só a fita atrás do monitor, sem monitor na cena: nada é desenhado nem pedido ao catálogo", () => {
    const scene = sceneWith({ monitor: true });
    expect(ledStripProductIds(scene)).toEqual([]);
    expect(assemble(scene).ledStrips).toEqual({ items: [], glow: [] });
    expect(buildPartsList(scene, lookup)).toEqual([]);
    expect(ledStripProductIds(sceneWith({ monitor: true }, [monitor("m27")]))).toEqual([LED_STRIP_PRODUCT_ID]);
  });

  it("a peça é genérica, de categoria escondida, com o modelo led_strip, e entra nas peças da cena", () => {
    const product = manual(LED_STRIP_PRODUCT_ID);
    expect(product).toMatchObject({ categoria: "led_strip", nome: "Fita de LED", marca: "Genérica", modelo_3d_id: "led_strip" });
    expect(sceneProductIds(sceneWith({ mesa: true }))).toEqual([LED_STRIP_PRODUCT_ID]);
  });

  it("sem a peça no cache, nenhuma fita nem decalque aparece", () => {
    const scene = sceneWith({ mesa: true });
    expect(assembleScene(scene, () => undefined, MANIFEST).ledStrips.items).toEqual([]);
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
  function expectBehind(strip: AssembledStrip, item: AssembledItem) {
    // Colada na traseira da carcaça (VESA z = -0,030), deitada com a luz para a parede.
    expect(strip.position[2]).toBeCloseTo(item.position[2] - 0.0305, 9);
    expect(strip.rotation[0]).toBeCloseTo(Math.PI / 2, 9);
    expect(strip.position[2] - 0.006).toBeGreaterThan(ROOM.backWallZ);
  }

  it("uma por monitor desenhado, com halo na parede; nenhuma fita entra no outro monitor", () => {
    const assembled = assemble(sceneWith({ monitor: true }, [monitor("m27"), monitor("m27")]));
    const monitors = monitorsOf(assembled);
    const { items, glow } = assembled.ledStrips;
    expect(items).toHaveLength(2);
    expect(glow.map((decal) => decal.name)).toEqual(["brilho_fita_monitor_0", "brilho_fita_monitor_1"]);
    items.forEach((strip, index) => {
      const item = monitors[index] as AssembledItem;
      expectBehind(strip, item);
      const width = MONITOR_MODELS.monitor_27_flat.width;
      expect(strip.length).toBeCloseTo(0.8 * 0.78 * width, 9);
      const span = stripSpan(strip);
      // Dentro da parte plana da carcaça (0,78 da largura menos 1 cm de cada lado).
      expect(span.minX).toBeGreaterThanOrEqual(item.position[0] - (0.78 * width) / 2 + 0.01);
      expect(span.maxX).toBeLessThanOrEqual(item.position[0] + (0.78 * width) / 2 - 0.01);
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
  ] as const)("no braço %s, uma fita e um halo por monitor, nenhum no braço; a lista e o card contam igual", (_kind, monitors) => {
    const scene = sceneWith({ monitor: true }, [...monitors]);
    const assembled = assemble(scene);
    expect(assembled.items.some((item) => item.key === MONITOR_ARM_KEY)).toBe(true);
    const { items, glow } = assembled.ledStrips;
    expect(items).toHaveLength(monitors.length);
    expect(glow).toHaveLength(monitors.length);
    expect(items.map((strip) => strip.key)).toEqual(monitorsOf(assembled).map((item) => `fita-${item.key}`));
    const line = buildPartsList(scene, lookup)
      .flatMap((group) => group.lines)
      .find((entry) => entry.status === "ready" && entry.name === "Fita de LED");
    expect(line?.quantity).toBe(items.length);
    const card = cardParts(scene, lookup).find((part) => part.label === "Fita de LED");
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
    const extras = buildPartsList(scene, lookup).find((group) => group.id === "extras");
    expect(extras?.lines).toEqual([
      expect.objectContaining({ status: "ready", name: "Fita de LED", quantity: 3, color: "#ff4fa8" }),
    ]);
    expect(cardParts(scene, lookup)).toContainEqual(expect.objectContaining({ label: "Fita de LED", name: "3× Fita de LED" }));
  });

  it("sem fita acesa, nem a lista nem o card falam dela", () => {
    const scene = sceneWith(undefined, [monitor("m27")]);
    expect(buildPartsList(scene, lookup).some((group) => group.id === "extras")).toBe(false);
    expect(cardParts(scene, lookup).some((part) => part.label === "Fita de LED")).toBe(false);
  });
});
