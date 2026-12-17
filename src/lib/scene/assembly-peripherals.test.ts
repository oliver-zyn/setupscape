import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KEYBOARD_FORMATS, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESKMAT_SIZE_INFO, DESKMAT_SIZES, type DeskmatSize } from "@/lib/pieces/options";
import {
  DESK_ANCHORS,
  type Vec3,
} from "./anchors";
import { assembleScene, sizeOf, type AssembledItem, type AssembledScene } from "./assembly";
import { placed, resolveBody } from "./assembly-body";
import {
  assemblePeripherals,
  footprint,
  KEYBOARD_MOUSE_GAP,
  MOUSEPAD_MAX_WIDTH,
  overlaps,
  raiseOverDeskmat,
} from "./assembly-peripherals";
import {
  DESK_LAYOUTS,
  DESK_MODEL_IDS,
  DESK_TOP_Y,
  mainTopRect,
  type TopRect,
} from "./desks";
import { crossingsOf } from "@/test/monitor-solids";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";

const EPS = 1e-6;

function loadManifest(): ModelManifest {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadManifest();
const THICKNESS = MANIFEST.models.find((model) => model.id === "deskmat")?.dimensions_m.y ?? NaN;

/** Um tapete de cada tamanho. */
const SIZES = DESKMAT_SIZES;

/** Todos os formatos de teclado. */
const KEYBOARDS = KEYBOARD_FORMATS;

function sceneWith(...itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), itens };
}

const keyboard = (formato: KeyboardFormat): SceneItem => ({ slot: "teclado", formato });
const mouse: SceneItem = { slot: "mouse" };
const mat = (tamanho: DeskmatSize): SceneItem => ({ slot: "tapete", tamanho });
const FULL_KEYBOARD = keyboard("full");

function assemble(...itens: SceneItem[]): AssembledScene {
  return assembleScene(sceneWith(...itens), MANIFEST);
}

function drawn(assembled: AssembledScene, key: string): AssembledItem {
  const found = assembled.items.find((item) => item.key === key);
  if (!found) {
    throw new Error(`sem ${key}; há ${assembled.items.map((item) => item.key).join(", ")}`);
  }
  return found;
}

function sizeOfMat(tamanho: DeskmatSize): Vec3 {
  return sizeOf(drawn(assemble(mat(tamanho)), "tapete").body);
}

function inside(inner: TopRect, outer: TopRect): boolean {
  return (
    inner.minX >= outer.minX - EPS &&
    inner.maxX <= outer.maxX + EPS &&
    inner.minZ >= outer.minZ - EPS &&
    inner.maxZ <= outer.maxZ + EPS
  );
}

/** Caixa 3D da peça (origem no centro da base). */
function box(item: AssembledItem) {
  const { minX, maxX, minZ, maxZ } = footprint(item);
  const y = item.position[1];
  return { minX, maxX, minZ, maxZ, minY: y, maxY: y + sizeOf(item.body)[1] };
}

/**
 * As duas peças se atravessam. Com o segundo monitor girado para a cadeira,
 * pelas partes dele (painel, base e pescoço) giradas: a caixa alinhada aos
 * eixos cobre ar vazio na quina de dentro.
 */
function intersects3d(a: AssembledItem, b: AssembledItem): boolean {
  if (a.rotationY !== 0 || b.rotationY !== 0) {
    return crossingsOf(a, b).length > 0;
  }
  const p = box(a);
  const q = box(b);
  return overlaps(p, q) && p.minY < q.maxY - EPS && q.minY < p.maxY - EPS;
}

describe("tamanhos do tapete", () => {
  it("tem mousepad 25 × 21 e desk mats 80 × 30, 90 × 40 e 120 × 60", () => {
    expect(SIZES).toEqual(["25x21", "80x30", "90x40", "120x60"]);
  });

  it.each(SIZES)("%s: o modelo escalado tem as medidas do tamanho e a espessura do manifesto", (tamanho) => {
    const [width, height, depth] = sizeOfMat(tamanho);
    expect(Math.abs(width - DESKMAT_SIZE_INFO[tamanho].widthCm / 100)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(depth - DESKMAT_SIZE_INFO[tamanho].depthCm / 100)).toBeLessThanOrEqual(0.001);
    expect(height).toBe(THICKNESS);
  });

  it("só o 25 × 21 é mousepad", () => {
    const mousepads = SIZES.filter((tamanho) => sizeOfMat(tamanho)[0] <= MOUSEPAD_MAX_WIDTH);
    expect(mousepads).toEqual(["25x21"]);
  });
});

describe("assembleScene: onde fica o tapete", () => {
  it("sem tapete na cena, nada sobe e não há item de tapete", () => {
    const assembled = assemble(FULL_KEYBOARD, mouse);
    expect(assembled.items.map((item) => item.key)).toEqual(["teclado", "mouse"]);
    for (const item of assembled.items) {
      expect(item.position[1]).toBe(DESK_TOP_Y);
    }
    expect(assembled.slotAnchors.tapete).toEqual(DESK_ANCHORS.desk_120.deskmat);
  });

  it("o mousepad fica sob o mouse, no socket_mouse com o teclado completo", () => {
    const assembled = assemble(FULL_KEYBOARD, mouse, mat("25x21"));
    const pad = drawn(assembled, "tapete");
    expect(pad.position).toEqual(DESK_ANCHORS.desk_120.mouse.position);
    expect(assembled.slotAnchors.tapete.position).toEqual(pad.position);
    expect(drawn(assembled, "mouse").position[1]).toBe(DESK_TOP_Y + THICKNESS);
    expect(drawn(assembled, "teclado").position[1]).toBe(DESK_TOP_Y);
  });

  it("sem mouse, o mousepad fica onde o mouse entraria", () => {
    const assembled = assemble(keyboard("60"), mat("25x21"));
    expect(drawn(assembled, "tapete").position).toEqual(assembled.slotAnchors.mouse.position);
  });

  it("o desk mat fica no socket_deskmat", () => {
    const assembled = assemble(mat("90x40"));
    expect(drawn(assembled, "tapete").position).toEqual(DESK_ANCHORS.desk_120.deskmat.position);
  });

  it("o 120 × 60 fica centrado no tampo da desk_120", () => {
    const [x, y, z] = drawn(assemble(mat("120x60")), "tapete").position;
    expect(x).toBeCloseTo(0, 3);
    expect(y).toBe(DESK_TOP_Y);
    expect(z).toBeCloseTo(0, 9);
  });

  it("sobe pela espessura do manifesto, não por 3 mm fixos", () => {
    const thick: ModelManifest = {
      ...MANIFEST,
      models: MANIFEST.models.map((model) =>
        model.id === "deskmat" ? { ...model, dimensions_m: { ...model.dimensions_m, y: 0.008 } } : model,
      ),
    };
    const assembled = assembleScene(
      sceneWith(FULL_KEYBOARD, mat("90x40")),
      thick,
    );
    expect(drawn(assembled, "teclado").position[1]).toBeCloseTo(DESK_TOP_Y + 0.008, 9);
  });

  it("sem o modelo, a caixa do tapete tem o tamanho escalado e também levanta o teclado", () => {
    const noModel: ModelManifest = {
      ...MANIFEST,
      models: MANIFEST.models.filter((model) => model.id !== "deskmat"),
    };
    const assembled = assembleScene(sceneWith(FULL_KEYBOARD, mat("80x30")), noModel);
    const body = drawn(assembled, "tapete").body;
    expect(body.kind).toBe("box");
    const [width, height, depth] = sizeOf(body);
    expect(width).toBeCloseTo(0.8, 3);
    expect(depth).toBeCloseTo(0.3, 3);
    expect(drawn(assembled, "teclado").position[1]).toBeCloseTo(DESK_TOP_Y + height, 9);
  });

  it("pinta o tapete com a cor escolhida na cena", () => {
    const assembled = assemble({ slot: "tapete", tamanho: "90x40", cor: "#c0392b" });
    const { body } = drawn(assembled, "tapete");
    expect(body.kind).toBe("model");
    expect(body.color).toBe("#c0392b");
  });
});

describe("assembleScene: o mouse perto do teclado", () => {
  it.each(KEYBOARDS.map((formato) => [formato, formato] as const))(
    "%s: o mouse fica à direita, com a folga do teclado completo, sem cruzar",
    (_label, id) => {
      const assembled = assemble(keyboard(id), mouse);
      const keyboardBox = footprint(drawn(assembled, "teclado"));
      const mouseBox = footprint(drawn(assembled, "mouse"));
      expect(mouseBox.minX - keyboardBox.maxX).toBeCloseTo(KEYBOARD_MOUSE_GAP, 9);
      expect(drawn(assembled, "mouse").position[2]).toBe(DESK_ANCHORS.desk_120.mouse.position[2]);
    },
  );

  it("nos formatos menores o mouse chega mais perto do centro que no completo", () => {
    const mouseX = (id: KeyboardFormat) => drawn(assemble(keyboard(id), mouse), "mouse").position[0];
    for (const formato of ["60", "65", "75", "tkl", "96"] as const) {
      expect(mouseX(formato), formato).toBeLessThan(mouseX("full"));
    }
  });
});

describe("tapete em cada mesa do contrato", () => {
  const MOUSE_WIDTH = 0.065;

  it.each(DESK_MODEL_IDS.flatMap((desk) => SIZES.map((tamanho) => [desk, tamanho] as const)))(
    "%s com %s: dentro do tampo principal, sob o mouse ou sob teclado e mouse",
    (deskId, matId) => {
      const sockets = DESK_ANCHORS[deskId];
      const top = mainTopRect(DESK_LAYOUTS[deskId]);
      for (const formato of KEYBOARDS) {
        const assembled = assemblePeripherals(
          sceneWith(keyboard(formato), mouse, mat(matId)),
          MANIFEST,
          sockets,
        );
        const byKey = new Map(assembled.items.map((item) => [item.key, item]));
        const matItem = byKey.get("tapete");
        const keyboardItem = byKey.get("teclado");
        const mouseItem = byKey.get("mouse");
        if (!matItem || !keyboardItem || !mouseItem) throw new Error("faltou peça");
        const area = footprint(matItem);
        const label = `${deskId} ${matId} ${formato}`;
        expect(inside(area, top), label).toBe(true);
        expect(inside(footprint(mouseItem), area), label).toBe(true);
        if (area.maxX - area.minX <= MOUSEPAD_MAX_WIDTH) {
          expect(overlaps(footprint(keyboardItem), area), label).toBe(false);
          expect(matItem.position[0]).toBeCloseTo(mouseItem.position[0], 9);
        } else {
          expect(inside(footprint(keyboardItem), area), label).toBe(true);
        }
        expect(sizeOf(mouseItem.body)[0]).toBeCloseTo(MOUSE_WIDTH, 9);
      }
    },
  );

  it("na desk_l o 120 × 60 não vai para o braço, mesmo com a caixa da mesa indo até z = 0,70", () => {
    const sockets = DESK_ANCHORS.desk_l;
    const { items } = assemblePeripherals(sceneWith(mat("120x60")), MANIFEST, sockets);
    const [matItem] = items;
    if (!matItem) throw new Error("sem tapete");
    const area = footprint(matItem);
    expect(area.maxZ).toBeLessThanOrEqual(0.3 + EPS);
    expect(area.minZ).toBeGreaterThanOrEqual(-0.3 - EPS);
    expect(area.minX).toBeCloseTo(-0.4, 3);
  });

  it("nas mesas fundas o desk mat vai junto com o socket_deskmat", () => {
    const at = (deskId: (typeof DESK_MODEL_IDS)[number]) =>
      assemblePeripherals(sceneWith(mat("90x40")), MANIFEST, DESK_ANCHORS[deskId])
        .anchors.tapete.position;
    expect(at("desk_140")).toEqual([0.1, 0.75, 0.2]);
    expect(at("desk_l")).toEqual([0.2, 0.75, 0.1]);
  });
});

describe("assembleScene: nada atravessa nada, nada flutua", () => {
  const monitorOptions = [
    { label: "sem monitor", itens: [] },
    { label: "um monitor", itens: [{ slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }] },
    { label: "dois monitores", itens: [{ slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }, { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" }] },
  ] as const satisfies readonly { label: string; itens: readonly SceneItem[] }[];
  const pcOptions = [
    { label: "sem gabinete", itens: [] },
    { label: "gabinete", itens: [{ slot: "pc", tamanho: "medio" }] },
  ] as const satisfies readonly { label: string; itens: readonly SceneItem[] }[];
  const extraOptions = [
    { label: "sem extra", itens: [] },
    { label: "luminária", itens: [{ slot: "extra", tipo: "luminaria" }] },
    {
      label: "headset e planta",
      itens: [
        { slot: "extra", tipo: "headset" },
        { slot: "extra", tipo: "planta" },
      ],
    },
  ] as const satisfies readonly { label: string; itens: readonly SceneItem[] }[];
  const matOptions = [null, ...SIZES];

  const cases = matOptions.flatMap((matId) =>
    KEYBOARDS.flatMap((formato) =>
      monitorOptions.flatMap((monitors) =>
        pcOptions.flatMap((pcs) =>
          extraOptions.map((extras) => ({
            label: [matId ?? "sem tapete", formato, monitors.label, pcs.label, extras.label].join(
              " | ",
            ),
            itens: [
              ...pcs.itens,
              ...monitors.itens,
              keyboard(formato),
              mouse,
              ...(matId ? [mat(matId)] : []),
              { slot: "cadeira", tipo: "gamer" } as const,
              ...extras.itens,
            ],
          })),
        ),
      ),
    ),
  );

  const top = mainTopRect(DESK_LAYOUTS.desk_120);

  it("cobre gabinete na mesa e no chão, com cada tapete e cada teclado", () => {
    const pcPlaces = new Set(
      cases.flatMap(({ itens }) => {
        const pc = assemble(...itens).items.find((item) => item.key === "pc");
        return pc ? [pc.position[1] === 0 ? "chão" : "mesa"] : [];
      }),
    );
    expect(pcPlaces).toEqual(new Set(["chão", "mesa"]));
    expect(cases).toHaveLength(matOptions.length * KEYBOARDS.length * 3 * 2 * 3);
  });

  it.each(cases)("$label", ({ itens }) => {
    const parsed = parseScene(sceneWith(...itens));
    if (!parsed.ok) throw new Error(parsed.error);
    const assembled = assembleScene(parsed.scene, MANIFEST);
    const matItem = assembled.items.find((item) => item.slot === "tapete");
    // Nas opções deste teste, tudo o que não está no tampo está no chão.
    const onTop = assembled.items.filter(
      (item) => item !== matItem && item.position[1] >= DESK_TOP_Y - EPS,
    );
    const onFloor = assembled.items.filter((item) => item.position[1] < DESK_TOP_Y - EPS);

    if (matItem) {
      expect(inside(footprint(matItem), top)).toBe(true);
      expect(matItem.position[1]).toBe(DESK_TOP_Y);
    }
    // Cada peça do tampo se apoia no tampo ou no tapete, conforme encosta nele.
    for (const item of onTop) {
      const onMat = matItem !== undefined && overlaps(footprint(item), footprint(matItem));
      const expected = onMat ? DESK_TOP_Y + THICKNESS : DESK_TOP_Y;
      expect(item.position[1], item.key).toBeCloseTo(expected, 9);
    }
    // Nada do tampo, nem o tapete, atravessa outra peça do tampo.
    const deskItems = [...(matItem ? [matItem] : []), ...onTop];
    for (const [index, a] of deskItems.entries()) {
      for (const b of deskItems.slice(index + 1)) {
        expect(intersects3d(a, b), `${a.key} × ${b.key}`).toBe(false);
      }
    }
    for (const item of onFloor) {
      expect(item.position[1], item.key).toBe(0);
    }
  });
});

describe("raiseOverDeskmat: o que conta como estar sobre o tapete", () => {
  const TOP_Y = DESK_TOP_Y;
  /** Desk mat de caixa (0,90 × 0,40), centrado na origem do tampo. */
  const matItem = placed(
    "tapete",
    "tapete",
    { position: [0, TOP_Y, 0], rotationY: 0, surface: "desk" },
    resolveBody("deskmat", null, {}, null),
  );
  const [MAT_W, MAT_H, MAT_D] = sizeOf(matItem.body);
  const mouseBody = resolveBody("mouse", null, {}, null);
  const [MOUSE_W, , MOUSE_D] = sizeOf(mouseBody);
  const mouseAt = (x: number, y: number, z: number): AssembledItem =>
    placed("mouse", "mouse", { position: [x, y, z], rotationY: 0, surface: "desk" }, mouseBody);
  const yAfter = (item: AssembledItem) => {
    const raised = raiseOverDeskmat([matItem, item], TOP_Y).find((entry) => entry.key === item.key);
    if (!raised) throw new Error("sumiu");
    return raised.position[1];
  };

  it("só encostar na borda (lado, frente ou canto) não sobe: a peça fica no tampo", () => {
    const touchingRight = mouseAt(MAT_W / 2 + MOUSE_W / 2, TOP_Y, 0);
    const touchingFront = mouseAt(0, TOP_Y, MAT_D / 2 + MOUSE_D / 2);
    const touchingCorner = mouseAt(MAT_W / 2 + MOUSE_W / 2, TOP_Y, MAT_D / 2 + MOUSE_D / 2);
    expect(footprint(touchingRight).minX).toBeCloseTo(footprint(matItem).maxX, 12);
    for (const item of [touchingRight, touchingFront, touchingCorner]) {
      expect(yAfter(item)).toBe(TOP_Y);
    }
  });

  it("encostar com erro de arredondamento também não sobe", () => {
    const almost = mouseAt(MAT_W / 2 + MOUSE_W / 2 - 1e-12, TOP_Y, 0);
    expect(yAfter(almost)).toBe(TOP_Y);
  });

  it("entrar 1 mm no tapete já sobe a peça inteira, com a base no topo do tapete", () => {
    const inside1mm = mouseAt(MAT_W / 2 + MOUSE_W / 2 - 0.001, TOP_Y, 0);
    expect(yAfter(inside1mm)).toBe(TOP_Y + MAT_H);
    expect(yAfter(inside1mm)).toBe(matItem.position[1] + MAT_H);
  });

  it("o que está no chão ou na parede não sobe, mesmo sob o contorno do tapete", () => {
    expect(yAfter(mouseAt(0, 0, 0))).toBe(0);
    expect(yAfter(mouseAt(0, 1.4, 0))).toBe(1.4);
  });

  it("sem tapete, devolve as mesmas peças, sem mexer em nada", () => {
    const item = mouseAt(0, TOP_Y, 0);
    expect(raiseOverDeskmat([item], TOP_Y)).toEqual([item]);
  });
});

describe("tapete em cada mesa, com e sem teclado e mouse", () => {
  const combos = [
    { label: "sozinho", itens: [] },
    { label: "só mouse", itens: [mouse] },
    ...KEYBOARDS.map((formato) => ({ label: `só ${formato}`, itens: [keyboard(formato)] })),
    ...KEYBOARDS.map((formato) => ({ label: `${formato} e mouse`, itens: [keyboard(formato), mouse] })),
  ];

  it.each(DESK_MODEL_IDS.flatMap((desk) => SIZES.map((tamanho) => [desk, tamanho] as const)))(
    "%s com %s: nunca sai do tampo principal e quem está nele tem a base no topo do tapete",
    (deskId, matId) => {
      const sockets = DESK_ANCHORS[deskId];
      const top = mainTopRect(DESK_LAYOUTS[deskId]);
      for (const { label, itens } of combos) {
        const { items } = assemblePeripherals(sceneWith(...itens, mat(matId)), MANIFEST, sockets);
        const matItem = items.find((item) => item.slot === "tapete");
        if (!matItem) throw new Error(`${label}: sem tapete`);
        const area = footprint(matItem);
        expect(inside(area, top), `${deskId} ${matId} ${label}`).toBe(true);
        expect(matItem.position[1]).toBe(DESK_TOP_Y);
        const matTop = matItem.position[1] + sizeOf(matItem.body)[1];
        for (const item of raiseOverDeskmat(items, DESK_TOP_Y)) {
          if (item.slot === "tapete") continue;
          const expected = overlaps(footprint(item), area) ? matTop : DESK_TOP_Y;
          expect(item.position[1], `${deskId} ${matId} ${label} ${item.key}`).toBe(expected);
        }
      }
    },
  );

  it.each(SIZES)("desk_l com %s: nada do tapete passa de z = 0,30 (o braço)", (matId) => {
    const sockets = DESK_ANCHORS.desk_l;
    for (const { label, itens } of combos) {
      const { items } = assemblePeripherals(sceneWith(...itens, mat(matId)), MANIFEST, sockets);
      const matItem = items.find((item) => item.slot === "tapete");
      if (!matItem) throw new Error(`${label}: sem tapete`);
      expect(footprint(matItem).maxZ, label).toBeLessThanOrEqual(0.3 + EPS);
    }
  });
});
