import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { KEYBOARD_LAYOUTS, keyboardModelId } from "@/lib/models/keyboard-layouts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK, SLOT_ANCHORS, type Vec3 } from "./anchors";
import { assembleScene, sizeOf, type AssembledItem, type AssembledScene } from "./assembly";
import { placed, resolveBody } from "./assembly-body";
import {
  assemblePeripherals,
  footprint,
  KEYBOARD_MOUSE_GAP,
  MOUSEPAD_MAX_WIDTH,
  overlaps,
  peripheralSockets,
  raiseOverDeskmat,
} from "./assembly-peripherals";
import { DESK_LAYOUTS, DESK_MODEL_IDS, mainTopRect, type TopRect } from "./desks";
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

/** Os tapetes genéricos do catálogo, como chegam ao navegador. */
const DESKMATS: PublicProduct[] = CatalogFileSchema.parse(
  JSON.parse(readFileSync(path.join(process.cwd(), CATALOG_DIR, MANUAL_FILE), "utf8")),
)
  .produtos.filter((item) => item.categoria === "deskmat")
  .map(toPublicProduct);

/** Um tapete de cada tamanho (o preto). */
const SIZES = DESKMATS.filter((item) => item.id.endsWith("-preto"));

function product(id: string, categoria: CategoryId, modelo_3d_id: string | null): PublicProduct {
  return { id, categoria, nome: id, marca: "Genérica", specs: {}, modelo_3d_id, params_3d: {} };
}

const KEYBOARDS = KEYBOARD_LAYOUTS.map((layout) =>
  product(`teclado-${layout}`, "keyboard", keyboardModelId(layout)),
);
const OTHERS = [
  product("mouse", "mouse", "mouse_basic"),
  product("monitor", "monitor", "monitor_27_flat"),
  product("gabinete", "pc_case", "pc_case_mid"),
  product("luminaria", "lamp", "lamp_desk"),
  product("headset", "headset", "headset_basic"),
  product("cadeira", "chair", "chair_gaming"),
  product("planta", "plant", "plant_small"),
  product("poster", "poster", "poster_frame"),
];
const PRODUCTS = new Map([...DESKMATS, ...KEYBOARDS, ...OTHERS].map((item) => [item.id, item]));
const lookup = (id: string) => PRODUCTS.get(id);

function sceneWith(...itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), itens };
}

const keyboard = (id: string): SceneItem => ({ slot: "teclado", produto_id: id });
const mouse: SceneItem = { slot: "mouse", produto_id: "mouse" };
const mat = (id: string): SceneItem => ({ slot: "tapete", produto_id: id });
const FULL_KEYBOARD = keyboard("teclado-full");

function assemble(...itens: SceneItem[]): AssembledScene {
  return assembleScene(sceneWith(...itens), lookup, MANIFEST);
}

function drawn(assembled: AssembledScene, key: string): AssembledItem {
  const found = assembled.items.find((item) => item.key === key);
  if (!found) {
    throw new Error(`sem ${key}; há ${assembled.items.map((item) => item.key).join(", ")}`);
  }
  return found;
}

function sizeOfMat(id: string): Vec3 {
  return sizeOf(drawn(assemble(mat(id)), "tapete").body);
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

function intersects3d(a: AssembledItem, b: AssembledItem): boolean {
  const p = box(a);
  const q = box(b);
  return overlaps(p, q) && p.minY < q.maxY - EPS && q.minY < p.maxY - EPS;
}

describe("tapetes do catálogo", () => {
  it("tem mousepad 25 × 21 e desk mats 80 × 30, 90 × 40 e 120 × 60, em três cores", () => {
    expect(SIZES.map((item) => item.id)).toEqual([
      "mousepad-25x21-preto",
      "desk-mat-80x30-preto",
      "desk-mat-90x40-preto",
      "desk-mat-120x60-preto",
    ]);
    expect(DESKMATS).toHaveLength(12);
    for (const item of DESKMATS) {
      expect(item.marca).toBe("Genérica");
      expect(item.modelo_3d_id).toBe("deskmat");
      expect(item.params_3d.cor).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(DESKMATS.map((item) => [item.id, item] as const))(
    "%s: o modelo escalado tem as medidas das specs e a espessura do manifesto",
    (id, item) => {
      const [width, height, depth] = sizeOfMat(id);
      expect(Math.abs(width - Number(item.specs.largura_cm) / 100)).toBeLessThanOrEqual(0.001);
      expect(Math.abs(depth - Number(item.specs.profundidade_cm) / 100)).toBeLessThanOrEqual(0.001);
      expect(height).toBe(THICKNESS);
    },
  );

  it("só o 25 × 21 é mousepad", () => {
    const mousepads = SIZES.filter((item) => sizeOfMat(item.id)[0] <= MOUSEPAD_MAX_WIDTH);
    expect(mousepads.map((item) => item.id)).toEqual(["mousepad-25x21-preto"]);
  });
});

describe("assembleScene: onde fica o tapete", () => {
  it("sem tapete na cena, nada sobe e não há item de tapete", () => {
    const assembled = assemble(FULL_KEYBOARD, mouse);
    expect(assembled.items.map((item) => item.key)).toEqual(["teclado", "mouse"]);
    for (const item of assembled.items) {
      expect(item.position[1]).toBe(DESK.topHeight);
    }
    expect(assembled.slotAnchors.tapete).toBe(SLOT_ANCHORS.tapete[0]);
  });

  it("o mousepad fica sob o mouse, no socket_mouse com o teclado completo", () => {
    const assembled = assemble(FULL_KEYBOARD, mouse, mat("mousepad-25x21-preto"));
    const pad = drawn(assembled, "tapete");
    expect(pad.position).toEqual(SLOT_ANCHORS.mouse[0].position);
    expect(assembled.slotAnchors.tapete.position).toEqual(pad.position);
    expect(drawn(assembled, "mouse").position[1]).toBe(DESK.topHeight + THICKNESS);
    expect(drawn(assembled, "teclado").position[1]).toBe(DESK.topHeight);
  });

  it("sem mouse, o mousepad fica onde o mouse entraria", () => {
    const assembled = assemble(keyboard("teclado-60"), mat("mousepad-25x21-preto"));
    expect(drawn(assembled, "tapete").position).toEqual(assembled.slotAnchors.mouse.position);
  });

  it("o desk mat fica no socket_deskmat", () => {
    const assembled = assemble(mat("desk-mat-90x40-preto"));
    expect(drawn(assembled, "tapete").position).toEqual(SLOT_ANCHORS.tapete[0].position);
  });

  it("o 120 × 60 fica centrado no tampo da desk_120", () => {
    const [x, y, z] = drawn(assemble(mat("desk-mat-120x60-preto")), "tapete").position;
    expect(x).toBeCloseTo(0, 3);
    expect(y).toBe(DESK.topHeight);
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
      sceneWith(FULL_KEYBOARD, mat("desk-mat-90x40-preto")),
      lookup,
      thick,
    );
    expect(drawn(assembled, "teclado").position[1]).toBeCloseTo(DESK.topHeight + 0.008, 9);
  });

  it("sem o modelo, a caixa do tapete tem o tamanho escalado e também levanta o teclado", () => {
    const noModel: ModelManifest = {
      ...MANIFEST,
      models: MANIFEST.models.filter((model) => model.id !== "deskmat"),
    };
    const assembled = assembleScene(sceneWith(FULL_KEYBOARD, mat("desk-mat-80x30-preto")), lookup, noModel);
    const body = drawn(assembled, "tapete").body;
    expect(body.kind).toBe("box");
    const [width, height, depth] = sizeOf(body);
    expect(width).toBeCloseTo(0.8, 3);
    expect(depth).toBeCloseTo(0.3, 3);
    expect(drawn(assembled, "teclado").position[1]).toBeCloseTo(DESK.topHeight + height, 9);
  });

  it("pinta o tapete com a cor escolhida na cena", () => {
    const assembled = assemble({ slot: "tapete", produto_id: "desk-mat-90x40-preto", cor: "#c0392b" });
    const { body } = drawn(assembled, "tapete");
    expect(body.kind).toBe("model");
    expect(body.color).toBe("#c0392b");
  });

  it("peça de outra categoria no slot do tapete não aparece", () => {
    expect(assemble(mat("mouse")).items).toEqual([]);
  });
});

describe("assembleScene: o mouse perto do teclado", () => {
  it.each(KEYBOARDS.map((item) => [item.id, item.id] as const))(
    "%s: o mouse fica à direita, com a folga do teclado completo, sem cruzar",
    (_label, id) => {
      const assembled = assemble(keyboard(id), mouse);
      const keyboardBox = footprint(drawn(assembled, "teclado"));
      const mouseBox = footprint(drawn(assembled, "mouse"));
      expect(mouseBox.minX - keyboardBox.maxX).toBeCloseTo(KEYBOARD_MOUSE_GAP, 9);
      expect(drawn(assembled, "mouse").position[2]).toBe(SLOT_ANCHORS.mouse[0].position[2]);
    },
  );

  it("nos formatos menores o mouse chega mais perto do centro que no completo", () => {
    const mouseX = (id: string) => drawn(assemble(keyboard(id), mouse), "mouse").position[0];
    for (const layout of ["60", "65", "75", "tkl"]) {
      expect(mouseX(`teclado-${layout}`)).toBeLessThan(mouseX("teclado-full"));
    }
  });
});

describe("tapete em cada mesa do contrato", () => {
  const MOUSE_WIDTH = 0.065;

  it.each(DESK_MODEL_IDS.flatMap((desk) => SIZES.map((item) => [desk, item.id] as const)))(
    "%s com %s: dentro do tampo principal, sob o mouse ou sob teclado e mouse",
    (deskId, matId) => {
      const sockets = peripheralSockets(DESK_LAYOUTS[deskId]);
      const top = mainTopRect(DESK_LAYOUTS[deskId]);
      for (const keyboardProduct of KEYBOARDS) {
        const assembled = assemblePeripherals(
          sceneWith(keyboard(keyboardProduct.id), mouse, mat(matId)),
          lookup,
          MANIFEST,
          sockets,
        );
        const byKey = new Map(assembled.items.map((item) => [item.key, item]));
        const matItem = byKey.get("tapete");
        const keyboardItem = byKey.get("teclado");
        const mouseItem = byKey.get("mouse");
        if (!matItem || !keyboardItem || !mouseItem) throw new Error("faltou peça");
        const area = footprint(matItem);
        const label = `${deskId} ${matId} ${keyboardProduct.id}`;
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
    const sockets = peripheralSockets(DESK_LAYOUTS.desk_l);
    const { items } = assemblePeripherals(sceneWith(mat("desk-mat-120x60-preto")), lookup, MANIFEST, sockets);
    const [matItem] = items;
    if (!matItem) throw new Error("sem tapete");
    const area = footprint(matItem);
    expect(area.maxZ).toBeLessThanOrEqual(0.3 + EPS);
    expect(area.minZ).toBeGreaterThanOrEqual(-0.3 - EPS);
    expect(area.minX).toBeCloseTo(-0.4, 3);
  });

  it("nas mesas fundas o desk mat vai junto com o socket_deskmat", () => {
    const at = (deskId: (typeof DESK_MODEL_IDS)[number]) =>
      assemblePeripherals(sceneWith(mat("desk-mat-90x40-preto")), lookup, MANIFEST, peripheralSockets(DESK_LAYOUTS[deskId]))
        .anchors.tapete.position;
    expect(at("desk_140")).toEqual([0.1, 0.75, 0.2]);
    expect(at("desk_l")).toEqual([0.2, 0.75, 0.1]);
  });
});

describe("assembleScene: nada atravessa nada, nada flutua", () => {
  const monitorOptions = [
    { label: "sem monitor", itens: [] },
    { label: "um monitor", itens: [{ slot: "monitor", produto_id: "monitor", quantidade: 1 }] },
    { label: "dois monitores", itens: [{ slot: "monitor", produto_id: "monitor", quantidade: 2 }] },
  ] as const satisfies readonly { label: string; itens: readonly SceneItem[] }[];
  const pcOptions = [
    { label: "sem gabinete", itens: [] },
    { label: "gabinete", itens: [{ slot: "pc", produto_id: "gabinete", config: {} }] },
  ] as const satisfies readonly { label: string; itens: readonly SceneItem[] }[];
  const extraOptions = [
    { label: "sem extra", itens: [] },
    { label: "luminária", itens: [{ slot: "extra", produto_id: "luminaria" }] },
    {
      label: "headset e planta",
      itens: [
        { slot: "extra", produto_id: "headset" },
        { slot: "extra", produto_id: "planta" },
      ],
    },
  ] as const satisfies readonly { label: string; itens: readonly SceneItem[] }[];
  const matOptions = [null, ...SIZES.map((item) => item.id)];

  const cases = matOptions.flatMap((matId) =>
    KEYBOARDS.flatMap((keyboardProduct) =>
      monitorOptions.flatMap((monitors) =>
        pcOptions.flatMap((pcs) =>
          extraOptions.map((extras) => ({
            label: [matId ?? "sem tapete", keyboardProduct.id, monitors.label, pcs.label, extras.label].join(
              " | ",
            ),
            itens: [
              ...pcs.itens,
              ...monitors.itens,
              keyboard(keyboardProduct.id),
              mouse,
              ...(matId ? [mat(matId)] : []),
              { slot: "cadeira", produto_id: "cadeira" } as const,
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
    const assembled = assembleScene(parsed.scene, lookup, MANIFEST);
    const matItem = assembled.items.find((item) => item.slot === "tapete");
    // Nas opções deste teste, tudo o que não está no tampo está no chão.
    const onTop = assembled.items.filter(
      (item) => item !== matItem && item.position[1] >= DESK.topHeight - EPS,
    );
    const onFloor = assembled.items.filter((item) => item.position[1] < DESK.topHeight - EPS);

    if (matItem) {
      expect(inside(footprint(matItem), top)).toBe(true);
      expect(matItem.position[1]).toBe(DESK.topHeight);
    }
    // Cada peça do tampo se apoia no tampo ou no tapete, conforme encosta nele.
    for (const item of onTop) {
      const onMat = matItem !== undefined && overlaps(footprint(item), footprint(matItem));
      const expected = onMat ? DESK.topHeight + THICKNESS : DESK.topHeight;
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
  const TOP_Y = DESK.topHeight;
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
    ...KEYBOARDS.map((item) => ({ label: `só ${item.id}`, itens: [keyboard(item.id)] })),
    ...KEYBOARDS.map((item) => ({ label: `${item.id} e mouse`, itens: [keyboard(item.id), mouse] })),
  ];

  it.each(DESK_MODEL_IDS.flatMap((desk) => SIZES.map((item) => [desk, item.id] as const)))(
    "%s com %s: nunca sai do tampo principal e quem está nele tem a base no topo do tapete",
    (deskId, matId) => {
      const sockets = peripheralSockets(DESK_LAYOUTS[deskId]);
      const top = mainTopRect(DESK_LAYOUTS[deskId]);
      for (const { label, itens } of combos) {
        const { items } = assemblePeripherals(sceneWith(...itens, mat(matId)), lookup, MANIFEST, sockets);
        const matItem = items.find((item) => item.slot === "tapete");
        if (!matItem) throw new Error(`${label}: sem tapete`);
        const area = footprint(matItem);
        expect(inside(area, top), `${deskId} ${matId} ${label}`).toBe(true);
        expect(matItem.position[1]).toBe(DESK.topHeight);
        const matTop = matItem.position[1] + sizeOf(matItem.body)[1];
        for (const item of raiseOverDeskmat(items, DESK.topHeight)) {
          if (item.slot === "tapete") continue;
          const expected = overlaps(footprint(item), area) ? matTop : DESK.topHeight;
          expect(item.position[1], `${deskId} ${matId} ${label} ${item.key}`).toBe(expected);
        }
      }
    },
  );

  it.each(SIZES.map((item) => item.id))("desk_l com %s: nada do tapete passa de z = 0,30 (o braço)", (matId) => {
    const sockets = peripheralSockets(DESK_LAYOUTS.desk_l);
    for (const { label, itens } of combos) {
      const { items } = assemblePeripherals(sceneWith(...itens, mat(matId)), lookup, MANIFEST, sockets);
      const matItem = items.find((item) => item.slot === "tapete");
      if (!matItem) throw new Error(`${label}: sem tapete`);
      expect(footprint(matItem).maxZ, label).toBeLessThanOrEqual(0.3 + EPS);
    }
  });
});
