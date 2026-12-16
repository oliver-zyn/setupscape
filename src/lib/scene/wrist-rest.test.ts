import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KEYBOARD_FORMATS } from "@/lib/models/keyboard-layouts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { buildPartsList } from "@/lib/parts/parts-list";
import { fixedPieceColor } from "@/lib/pieces/resolve";
import { cardParts } from "@/lib/share-card/card-parts";
import { DESK_ANCHORS } from "./anchors";
import { assembleScene, sizeOf, wristRestFit, wristRestShown, type AssembledScene } from "./assembly";
import { DESK_MODEL_IDS, type DeskModelId } from "./desks";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import {
  placeWristRest,
  WRIST_REST_GAP,
  WRIST_REST_KEY,
  WRIST_REST_SIZE,
} from "./wrist-rest";

const ROOT = process.cwd();

function loadManifest(): ModelManifest {
  const file = path.join(ROOT, "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
}

const MANIFEST = loadManifest();

const MOUSE: SceneItem = { slot: "mouse" };
const DESK_MAT: SceneItem = { slot: "tapete", tamanho: "90x40" };
const MOUSEPAD: SceneItem = { slot: "tapete", tamanho: "25x21" };
const THICKNESS = 0.003;

function sceneWith(desk: DeskModelId, itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), mesa: { modelo: desk, cor: "#f1f1f1" }, itens };
}

function keyboard(extra: Partial<Extract<SceneItem, { slot: "teclado" }>> = {}): SceneItem {
  return { slot: "teclado", formato: "full", ...extra };
}

function itemOf(assembled: AssembledScene, key: string) {
  return assembled.items.find((item) => item.key === key);
}

describe("apoio de pulso: o lugar (placeWristRest)", () => {
  const top = { minX: -0.6, maxX: 0.6, minZ: -0.3, maxZ: 0.3 };
  const keyboardAt = { position: [-0.08, 0.75, 0.15] as const, rotationY: 0, surface: "desk" as const };

  it("na frente do teclado completo, no mesmo x, 2 mm antes da borda da mesa de 0,60", () => {
    const layout = placeWristRest({ ...keyboardAt, position: [-0.08, 0.75, 0.15] }, [0.44, 0.03, 0.13], top);
    expect(layout).toEqual({ blocker: null, position: [-0.08, 0.75, 0.258], scaleX: 1 });
  });

  it("a escala x segue a largura do teclado, entre 0,66 e 1", () => {
    const at = { ...keyboardAt, position: [-0.08, 0.75, 0.15] as [number, number, number] };
    const scaleOf = (width: number) => {
      const layout = placeWristRest(at, [width, 0.03, 0.13], top);
      return layout.blocker === null ? layout.scaleX : null;
    };
    expect(scaleOf(0.29)).toBe(0.66);
    expect(scaleOf(0.36)).toBeCloseTo(0.36 / 0.44, 9);
    expect(scaleOf(0.5)).toBe(1);
  });

  it("sem teclado desenhado, não aparece; se passaria da borda da frente, também não", () => {
    expect(placeWristRest(null, null, top)).toEqual({ blocker: "sem_teclado" });
    const deep = placeWristRest({ ...keyboardAt, position: [-0.08, 0.75, 0.15] }, [0.44, 0.03, 0.2], top);
    expect(deep).toEqual({ blocker: "espaco" });
  });
});

describe("apoio de pulso na cena, em todas as mesas e formatos de teclado", () => {
  it.each(DESK_MODEL_IDS)("%s: na frente de cada formato, dentro do tampo, sobre o desk mat (+3 mm) ou no tampo", (desk) => {
    const anchors = DESK_ANCHORS[desk];
    for (const formato of KEYBOARD_FORMATS) {
      for (const withMat of [true, false]) {
        const itens: SceneItem[] = [
          keyboard({ formato, apoio_pulso: {} }),
          MOUSE,
          ...(withMat ? [DESK_MAT] : []),
        ];
        const assembled = assembleScene(sceneWith(desk, itens), MANIFEST);
        const keys = itemOf(assembled, "teclado");
        const rest = itemOf(assembled, WRIST_REST_KEY);
        expect(keys && rest, `${desk} ${formato}`).toBeTruthy();
        if (!keys || !rest || rest.body.kind !== "model") throw new Error("sem o modelo do apoio");
        const [, , keyboardDepth] = sizeOf(keys.body);
        const lift = withMat ? THICKNESS : 0;
        expect(rest.slot).toBe("teclado");
        expect(rest.body.model.id).toBe("wrist_rest");
        expect(rest.position[0]).toBeCloseTo(keys.position[0], 9);
        expect(rest.position[1]).toBeCloseTo(anchors.topY + lift, 9);
        expect(rest.position[2]).toBeCloseTo(
          keys.position[2] + keyboardDepth / 2 + WRIST_REST_GAP + WRIST_REST_SIZE.depth / 2,
          9,
        );
        expect(rest.position[2] + WRIST_REST_SIZE.depth / 2).toBeLessThanOrEqual(anchors.top.maxZ + 1e-9);
        expect(sizeOf(rest.body)[0]).toBeCloseTo(
          Math.min(0.44, Math.max(0.66 * 0.44, sizeOf(keys.body)[0])),
          6,
        );
        // Teclado e mouse continuam sobre o desk mat (+3 mm), com o apoio.
        expect(keys.position[1]).toBeCloseTo(anchors.topY + lift, 9);
        expect(itemOf(assembled, "mouse")?.position[1]).toBeCloseTo(anchors.topY + lift, 9);
      }
    }
  });

  it("teclado e mouse sobem os mesmos 3 mm com e sem o apoio; o resto da cena não muda", () => {
    for (const desk of DESK_MODEL_IDS) {
      const base: SceneItem[] = [
        MOUSE,
        DESK_MAT,
      ];
      const without = assembleScene(sceneWith(desk, [keyboard(), ...base]), MANIFEST);
      const withRest = assembleScene(sceneWith(desk, [keyboard({ apoio_pulso: {} }), ...base]), MANIFEST);
      expect(withRest.items.filter((item) => item.key !== WRIST_REST_KEY)).toEqual(without.items);
      expect(itemOf(without, "teclado")?.position[1]).toBeCloseTo(DESK_ANCHORS[desk].topY + THICKNESS, 9);
      expect(itemOf(without, "mouse")?.position[1]).toBeCloseTo(DESK_ANCHORS[desk].topY + THICKNESS, 9);
    }
  });

  it("com o mousepad sob o mouse (longe do teclado), o apoio fica no tampo", () => {
    const scene = sceneWith("desk_120", [
      keyboard({ apoio_pulso: {} }),
      MOUSE,
      MOUSEPAD,
    ]);
    const assembled = assembleScene(scene, MANIFEST);
    expect(itemOf(assembled, WRIST_REST_KEY)?.position[1]).toBeCloseTo(DESK_ANCHORS.desk_120.topY, 9);
    expect(itemOf(assembled, "mouse")?.position[1]).toBeCloseTo(DESK_ANCHORS.desk_120.topY + THICKNESS, 9);
  });

  it("a cor escolhida vai para o apoio; sem ela, a padrão da peça", () => {
    const colorOf = (apoio: { cor?: string }) => {
      const body = itemOf(assembleScene(sceneWith("desk_120", [keyboard({ apoio_pulso: apoio })]), MANIFEST), WRIST_REST_KEY)?.body;
      return body?.kind === "model" ? body.color : undefined;
    };
    expect(colorOf({ cor: "#7b2cbf" })).toBe("#7b2cbf");
    expect(colorOf({})).toBe(fixedPieceColor("wrist_rest"));
  });

  it("sem o campo, sem apoio; sem teclado, o motivo; sem manifesto, a caixa da categoria", () => {
    expect(itemOf(assembleScene(sceneWith("desk_120", [keyboard()]), MANIFEST), WRIST_REST_KEY)).toBeUndefined();
    const asked = sceneWith("desk_120", [keyboard({ apoio_pulso: {} })]);
    expect(wristRestFit(sceneWith("desk_120", [MOUSE])).blocker).toBe("sem_teclado");
    const box = itemOf(assembleScene(asked, null), WRIST_REST_KEY)?.body;
    expect(box?.kind).toBe("box");
  });

  it("cabe em todas as mesas com todos os formatos de teclado (o painel não bloqueia)", () => {
    for (const desk of DESK_MODEL_IDS) {
      for (const formato of KEYBOARD_FORMATS) {
        expect(wristRestFit(sceneWith(desk, [keyboard({ formato })])).blocker, `${desk} ${formato}`).toBeNull();
      }
    }
  });
});

describe("apoio de pulso: lista de peças e card", () => {
  const asked = sceneWith("desk_120", [
    { slot: "pc", tamanho: "medio" },
    keyboard({ apoio_pulso: { cor: "#7b2cbf" } }),
    MOUSE,
  ]);

  it("aparece na lista de peças logo depois do teclado, com a cor, e no card", () => {
    expect(wristRestShown(asked)).toBe(true);
    const peripherals = buildPartsList(asked).find((group) => group.id === "perifericos");
    const keys = peripherals?.lines.map((line) => line.key);
    expect(keys?.slice(0, 2)).toEqual(["teclado", "teclado:apoio_pulso"]);
    const line = peripherals?.lines[1];
    expect(line?.name).toBe("Apoio de pulso roxo");
    expect(line?.color).toBe("#7b2cbf");
    expect(cardParts(asked, 10).map((part) => part.label)).toContain("Apoio de pulso");
  });

  it("sem o apoio (ou sem teclado), nem na lista nem no card", () => {
    const plain = sceneWith("desk_120", [keyboard(), MOUSE]);
    expect(wristRestShown(plain)).toBe(false);
    const all = buildPartsList(plain).flatMap((group) => group.lines.map((line) => line.key));
    expect(all).not.toContain("teclado:apoio_pulso");
    expect(cardParts(plain, 10).map((part) => part.label)).not.toContain("Apoio de pulso");
  });
});
