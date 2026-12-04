import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { IMPORTED_CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE, importedFileName } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import {
  KEYBOARD_FORMATS,
  KEYBOARD_WIDTH_M,
  keyboardFormatModel,
  keyboardFormatOfSpecs,
  type KeyboardFormat,
} from "@/lib/models/keyboard-layouts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { assembleScene, sizeOf, type AssembledScene } from "./assembly";
import { keyboardInFormat, KEYBOARD_MOUSE_GAP } from "./assembly-peripherals";
import { removeSlotItem, SceneEditError, setKeyboardFormat, setSlotColor, setSlotItem } from "./edit";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function product(
  id: string,
  categoria: CategoryId,
  fields: Partial<Pick<PublicProduct, "specs" | "modelo_3d_id" | "params_3d">> = {},
): PublicProduct {
  return {
    id,
    categoria,
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id: null,
    params_3d: {},
    ...fields,
  };
}

/** Teclados como o catálogo os grava: o completo inferido, o sem formato, o 60% e o 96%. */
const FULL = product("teclado-completo", "keyboard", {
  specs: { formato: "Completo", layout: "full" },
  modelo_3d_id: "keyboard_full",
  params_3d: { cor: "#1e1f24", partes: { part_rgb: false } },
});
const UNCLASSIFIED = product("teclado-sem-formato", "keyboard", {
  specs: { formato: "Completo" },
  modelo_3d_id: "keyboard_full",
});
const SIXTY = product("teclado-60", "keyboard", {
  specs: { formato: "60%", layout: "60" },
  modelo_3d_id: "keyboard_60",
});
const NINETY_SIX = product("teclado-96", "keyboard", {
  specs: { formato: "96%", layout: "full" },
  modelo_3d_id: "keyboard_full",
  params_3d: { escala: { x: 0.88 } },
});
const MOUSE = product("mouse", "mouse", { modelo_3d_id: "mouse_basic" });
const MOUSEPAD = product("mousepad-25x21-preto", "deskmat", {
  modelo_3d_id: "deskmat",
  params_3d: { cor: "#1e1f24", escala: { x: 0.278, z: 0.525 } },
});
const DESK_MAT = product("desk-mat-90x40-preto", "deskmat", {
  modelo_3d_id: "deskmat",
  params_3d: { cor: "#1e1f24" },
});

const PRODUCTS = new Map(
  [FULL, UNCLASSIFIED, SIXTY, NINETY_SIX, MOUSE, MOUSEPAD, DESK_MAT].map((item) => [item.id, item]),
);
const lookup = (id: string) => PRODUCTS.get(id);

/** Congela o valor inteiro: qualquer mutação lança erro em módulo ESM. */
function frozen<T>(value: T): T {
  const freeze = (inner: unknown): void => {
    if (typeof inner !== "object" || inner === null) return;
    Object.freeze(inner);
    Object.values(inner).forEach(freeze);
  };
  freeze(value);
  return value;
}

function sceneWith(...itens: SceneItem[]): Scene {
  return frozen({ ...createEmptyScene(), itens });
}

function keyboard(id: string, extra: { cor?: string; formato?: KeyboardFormat } = {}): SceneItem {
  return { slot: "teclado", produto_id: id, ...extra };
}

const MOUSE_ITEM: SceneItem = { slot: "mouse", produto_id: "mouse" };
const PAD_ITEM: SceneItem = { slot: "tapete", produto_id: MOUSEPAD.id };
const MAT_ITEM: SceneItem = { slot: "tapete", produto_id: DESK_MAT.id };

function keyboardItem(scene: Scene) {
  return scene.itens.find((item) => item.slot === "teclado");
}

function drawn(assembled: AssembledScene, key: string) {
  const found = assembled.items.find((item) => item.key === key);
  if (!found) throw new Error(`sem ${key}`);
  return found;
}

function modelOf(assembled: AssembledScene, key: string): string {
  const { body } = drawn(assembled, key);
  return body.kind === "model" ? body.model.id : "box";
}

function assemble(scene: Scene, manifest: ModelManifest | null = MANIFEST): AssembledScene {
  return assembleScene(scene, lookup, manifest);
}

function parseError(input: unknown): string {
  const result = parseScene(input);
  if (result.ok) throw new Error("esperava cena inválida");
  return result.error;
}

describe("schema: formato do teclado", () => {
  const withKeyboard = (item: Record<string, unknown>) => ({
    ...createEmptyScene(),
    itens: [{ slot: "teclado", produto_id: "teclado-completo", ...item }],
  });

  it.each(KEYBOARD_FORMATS)("aceita o formato %s e o mantém", (formato) => {
    const result = parseScene(withKeyboard({ formato, cor: "#1E1F24" }));
    expect(result).toEqual({
      ok: true,
      scene: { ...createEmptyScene(), itens: [keyboard("teclado-completo", { formato, cor: "#1e1f24" })] },
    });
  });

  it("sem o campo, a cena continua sem ele (é o Auto), na mesma versão", () => {
    const result = parseScene(withKeyboard({}));
    if (!result.ok) throw new Error(result.error);
    expect(result.scene.versao).toBe(2);
    expect(result.scene.itens).toEqual([{ slot: "teclado", produto_id: "teclado-completo" }]);
    expect(Object.hasOwn(result.scene.itens[0]!, "formato")).toBe(false);
  });

  it.each<[string, unknown]>([
    ["número", 60],
    ["rótulo em vez do valor", "60%"],
    ["maiúsculas", "TKL"],
    ["formato que não existe", "80"],
    ["vazio", ""],
    ["null", null],
    ["auto", "auto"],
  ])("recusa formato inválido (%s)", (_label, formato) => {
    expect(parseError(withKeyboard({ formato }))).toBe(
      "itens[0].formato: formato inválido: use 60, 65, 75, tkl, 96, full",
    );
  });

  it("só o teclado tem formato", () => {
    const scene = { ...createEmptyScene(), itens: [{ slot: "mouse", produto_id: "mouse", formato: "60" }] };
    expect(parseError(scene)).toBe('itens[0]: chave desconhecida: "formato"');
  });

  it("a versão 1 não tinha o campo: com ele, é recusada; sem ele, migra sem formato", () => {
    const v1 = (item: Record<string, unknown>) => ({ ...withKeyboard(item), versao: 1 });
    expect(parseError(v1({ formato: "60" }))).toBe('itens[0]: chave desconhecida: "formato"');
    const migrated = parseScene(v1({ cor: "#1e1f24" }));
    expect(migrated).toEqual({
      ok: true,
      scene: { ...createEmptyScene(), itens: [keyboard("teclado-completo", { cor: "#1e1f24" })] },
    });
  });
});

describe("edição: setKeyboardFormat", () => {
  const base = sceneWith(keyboard("teclado-completo", { cor: "#1e1f24" }), MOUSE_ITEM);

  it("escolhe o formato e mantém a cor e o resto da cena; o resultado passa no schema", () => {
    const next = setKeyboardFormat(base, "60");
    expect(keyboardItem(next)).toEqual(keyboard("teclado-completo", { cor: "#1e1f24", formato: "60" }));
    expect(next.itens[1]).toBe(base.itens[1]);
    expect(parseScene(JSON.parse(JSON.stringify(next)))).toEqual({ ok: true, scene: next });
  });

  it("o mesmo formato de novo devolve a mesma cena", () => {
    const sixty = setKeyboardFormat(base, "60");
    expect(setKeyboardFormat(sixty, "60")).toBe(sixty);
  });

  it("voltar para o Auto tira o campo da cena", () => {
    const auto = setKeyboardFormat(setKeyboardFormat(base, "tkl"), null);
    expect(keyboardItem(auto)).toEqual(keyboard("teclado-completo", { cor: "#1e1f24" }));
    expect(Object.hasOwn(keyboardItem(auto)!, "formato")).toBe(false);
    expect(setKeyboardFormat(base, null)).toBe(base);
  });

  it("trocar de teclado volta para o Auto (e para a cor da peça); o mesmo teclado mantém", () => {
    const sixty = setKeyboardFormat(base, "60");
    expect(setSlotItem(sixty, "teclado", "teclado-completo")).toBe(sixty);
    expect(keyboardItem(setSlotItem(sixty, "teclado", "teclado-60"))).toEqual(keyboard("teclado-60"));
  });

  it("trocar a cor mantém o formato", () => {
    const sixty = setKeyboardFormat(base, "60");
    expect(keyboardItem(setSlotColor(sixty, "teclado", "#F1F1F1"))).toEqual(
      keyboard("teclado-completo", { cor: "#f1f1f1", formato: "60" }),
    );
  });

  it("sem teclado, ou com formato inválido, lança SceneEditError", () => {
    expect(() => setKeyboardFormat(removeSlotItem(base, "teclado"), "60")).toThrow(
      new SceneEditError("escolha um teclado antes do formato"),
    );
    expect(() => setKeyboardFormat(base, "80" as never)).toThrow(
      new SceneEditError('formato inválido: "80"'),
    );
  });
});

describe("keyboardFormatModel e keyboardFormatOfSpecs", () => {
  it("cada formato tem o próprio modelo; o 96% é o completo estreitado", () => {
    expect(KEYBOARD_FORMATS.map(keyboardFormatModel)).toEqual([
      { modelId: "keyboard_60" },
      { modelId: "keyboard_65" },
      { modelId: "keyboard_75" },
      { modelId: "keyboard_tkl" },
      { modelId: "keyboard_full", escala: { x: 0.88 } },
      { modelId: "keyboard_full" },
    ]);
  });

  it("o formato inferido sai do layout da peça; sem layout, null", () => {
    expect(keyboardFormatOfSpecs(FULL.specs)).toBe("full");
    expect(keyboardFormatOfSpecs(NINETY_SIX.specs)).toBe("96");
    expect(keyboardFormatOfSpecs(SIXTY.specs)).toBe("60");
    expect(keyboardFormatOfSpecs(UNCLASSIFIED.specs)).toBeNull();
    expect(keyboardFormatOfSpecs({ layout: "96", formato: "96%" })).toBeNull();
  });
});

describe("montagem: formato do teclado", () => {
  it("60% num teclado inferido como completo troca o modelo e aproxima o mouse", () => {
    const auto = assemble(sceneWith(keyboard("teclado-completo"), MOUSE_ITEM));
    const sixty = assemble(setKeyboardFormat(sceneWith(keyboard("teclado-completo"), MOUSE_ITEM), "60"));
    expect(modelOf(auto, "teclado")).toBe("keyboard_full");
    expect(modelOf(sixty, "teclado")).toBe("keyboard_60");

    const board = drawn(sixty, "teclado");
    const mouse = drawn(sixty, "mouse");
    expect(board.position).toEqual(drawn(auto, "teclado").position);
    // O mouse chega para a esquerda o quanto o teclado encolheu do lado dele.
    const shrink = (sizeOf(drawn(auto, "teclado").body)[0] - sizeOf(board.body)[0]) / 2;
    expect(shrink).toBeGreaterThan(0.07);
    expect(mouse.position[0]).toBeCloseTo(drawn(auto, "mouse").position[0] - shrink, 9);
    const gap = mouse.position[0] - sizeOf(mouse.body)[0] / 2 - (board.position[0] + sizeOf(board.body)[0] / 2);
    expect(gap).toBeCloseTo(KEYBOARD_MOUSE_GAP, 9);
    expect(sixty.slotAnchors.mouse.position).toEqual(mouse.position);
  });

  it("o modelo escolhido mantém a cor da cena e as partes do catálogo", () => {
    const scene = setKeyboardFormat(sceneWith(keyboard("teclado-completo", { cor: "#f1f1f1" })), "65");
    const { body } = drawn(assemble(scene), "teclado");
    if (body.kind !== "model") throw new Error("esperava o modelo");
    expect(body.model.id).toBe("keyboard_65");
    expect(body.color).toBe("#f1f1f1");
    expect(body.scale).toEqual([1, 1, 1]);
  });

  it("96% num 60% usa o completo estreitado; outro formato num 96% não estreita duas vezes", () => {
    const narrowed = assemble(setKeyboardFormat(sceneWith(keyboard("teclado-60")), "96"));
    expect(modelOf(narrowed, "teclado")).toBe("keyboard_full");
    expect(sizeOf(drawn(narrowed, "teclado").body)[0]).toBeCloseTo(0.44 * 0.88, 9);

    const { body } = drawn(assemble(setKeyboardFormat(sceneWith(keyboard("teclado-96")), "tkl")), "teclado");
    if (body.kind !== "model") throw new Error("esperava o modelo");
    expect(body.model.id).toBe("keyboard_tkl");
    expect(body.scale).toEqual([1, 1, 1]);
  });

  it.each(KEYBOARD_FORMATS)("sem o GLB, a caixa genérica tem a largura do formato %s", (formato) => {
    const scene = setKeyboardFormat(sceneWith(keyboard("teclado-completo")), formato);
    const { body } = drawn(assemble(scene, null), "teclado");
    const width = formato === "96" ? KEYBOARD_WIDTH_M.full * 0.88 : KEYBOARD_WIDTH_M[formato];
    expect(body.kind).toBe("box");
    expect(sizeOf(body)[0]).toBeCloseTo(width, 9);
  });

  it("o mousepad acompanha o mouse do teclado menor; no desk mat, teclado e mouse continuam sobre ele", () => {
    const auto = assemble(sceneWith(keyboard("teclado-completo"), MOUSE_ITEM, PAD_ITEM));
    const sixty = assemble(setKeyboardFormat(sceneWith(keyboard("teclado-completo"), MOUSE_ITEM, PAD_ITEM), "60"));
    expect(drawn(sixty, "tapete").position[0]).toBeCloseTo(drawn(sixty, "mouse").position[0], 9);
    expect(drawn(sixty, "tapete").position[0]).toBeLessThan(drawn(auto, "tapete").position[0]);

    const onMat = assemble(setKeyboardFormat(sceneWith(keyboard("teclado-completo"), MOUSE_ITEM, MAT_ITEM), "60"));
    const mat = drawn(onMat, "tapete");
    const top = mat.position[1] + sizeOf(mat.body)[1];
    expect(drawn(onMat, "teclado").position[1]).toBeCloseTo(top, 9);
    expect(drawn(onMat, "mouse").position[1]).toBeCloseTo(top, 9);
  });

  it.each([FULL, UNCLASSIFIED, SIXTY, NINETY_SIX])(
    "escolher o formato que a peça já tem ($id) monta igual ao Auto",
    (item) => {
      const scene = sceneWith(keyboard(item.id), MOUSE_ITEM);
      const inferred = keyboardFormatOfSpecs(item.specs) ?? "full";
      expect(assemble(setKeyboardFormat(scene, inferred))).toEqual(assemble(scene));
    },
  );
});

describe("keyboardInFormat", () => {
  it("sem formato, o modelo e os parâmetros da peça, os mesmos objetos", () => {
    expect(keyboardInFormat(NINETY_SIX, undefined)).toEqual({
      modelId: "keyboard_full",
      params: NINETY_SIX.params_3d,
    });
    expect(keyboardInFormat(NINETY_SIX, undefined).params).toBe(NINETY_SIX.params_3d);
  });

  it("com formato, troca o modelo e a escala e mantém cor e partes, sem mexer na peça", () => {
    const product = frozen({
      ...FULL,
      params_3d: { cor: "#1e1f24", partes: { part_rgb: false }, escala: { x: 0.9, z: 1.1 } },
    });
    expect(keyboardInFormat(product, "75")).toEqual({
      modelId: "keyboard_75",
      params: { cor: "#1e1f24", partes: { part_rgb: false } },
    });
    expect(keyboardInFormat(product, "96")).toEqual({
      modelId: "keyboard_full",
      params: { cor: "#1e1f24", partes: { part_rgb: false }, escala: { x: 0.88 } },
    });
  });
});

/**
 * As cenas da versão 1 guardadas em `fixtures/v1-assemblies.json` (que
 * `v1-compat.test.ts` compara com a montagem de referência): nenhuma tem o
 * campo, e escrever nelas o formato que a peça já tem não muda a montagem.
 */
describe("cenas guardadas sem o campo", () => {
  const ROOT = process.cwd();
  const fixture = JSON.parse(
    readFileSync(path.join(ROOT, "src/lib/scene/fixtures/v1-assemblies.json"), "utf8"),
  ) as { cases: { label: string; scene: unknown }[] };
  const catalog = new Map<string, PublicProduct>(
    [...IMPORTED_CATEGORY_IDS.map(importedFileName), MANUAL_FILE]
      .flatMap(
        (name) =>
          CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(ROOT, CATALOG_DIR, name), "utf8")))
            .produtos,
      )
      .map((item) => [item.id, toPublicProduct(item)]),
  );
  const fromCatalog = (scene: Scene) => assembleScene(scene, (id) => catalog.get(id), MANIFEST);
  const withKeyboard = fixture.cases.flatMap(({ label, scene: input }) => {
    const result = parseScene(input);
    if (!result.ok) throw new Error(`${label}: ${result.error}`);
    const item = keyboardItem(result.scene);
    const product = item && catalog.get(item.produto_id);
    return product ? [{ label, scene: frozen(result.scene), product }] : [];
  });

  it("há cenas com teclado de vários formatos", () => {
    const formats = new Set(withKeyboard.map(({ product }) => keyboardFormatOfSpecs(product.specs)));
    expect(withKeyboard.length).toBeGreaterThan(100);
    expect([...formats].sort()).toEqual(["60", "75", "tkl"]);
  });

  it.each(withKeyboard.map((entry) => [entry.label, entry] as const))(
    "%s: abre sem formato e monta igual com o formato da peça escrito",
    (_label, { scene, product }) => {
      expect(Object.hasOwn(keyboardItem(scene)!, "formato")).toBe(false);
      const inferred = keyboardFormatOfSpecs(product.specs) ?? "full";
      expect(fromCatalog(setKeyboardFormat(scene, inferred))).toEqual(fromCatalog(scene));
    },
  );

  it("60% no TKL de uma cena guardada troca o modelo e aproxima o mouse", () => {
    const entry = withKeyboard.find(
      ({ scene, product }) =>
        keyboardFormatOfSpecs(product.specs) === "tkl" && scene.itens.some((item) => item.slot === "mouse"),
    );
    if (!entry) throw new Error("sem cena com TKL e mouse");
    const auto = fromCatalog(entry.scene);
    const sixty = fromCatalog(setKeyboardFormat(entry.scene, "60"));
    expect(modelOf(auto, "teclado")).toBe("keyboard_tkl");
    expect(modelOf(sixty, "teclado")).toBe("keyboard_60");
    expect(drawn(sixty, "mouse").position[0]).toBeLessThan(drawn(auto, "mouse").position[0]);
  });
});
