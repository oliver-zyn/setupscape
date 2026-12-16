import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KEYBOARD_FORMATS, KEYBOARD_WIDTH_M, keyboardFormatModel } from "@/lib/models/keyboard-layouts";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { assembleScene, sizeOf, type AssembledScene } from "./assembly";
import { KEYBOARD_MOUSE_GAP } from "./assembly-peripherals";
import { removeSlotItem, SceneEditError, setKeyboardFormat, setSlotColor } from "./edit";
import { createEmptyScene, parseScene, type Scene, type SceneItem } from "./schema";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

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

type KeyboardItem = Extract<SceneItem, { slot: "teclado" }>;

function keyboard(formato: KeyboardItem["formato"] = "full", extra: { cor?: string } = {}): SceneItem {
  return { slot: "teclado", formato, ...extra };
}

const MOUSE_ITEM: SceneItem = { slot: "mouse" };
const PAD_ITEM: SceneItem = { slot: "tapete", tamanho: "25x21" };
const MAT_ITEM: SceneItem = { slot: "tapete", tamanho: "90x40" };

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
  return assembleScene(scene, manifest);
}

function parseError(input: unknown): string {
  const result = parseScene(input);
  if (result.ok) throw new Error("esperava cena inválida");
  return result.error;
}

describe("schema: formato do teclado", () => {
  const withKeyboard = (item: Record<string, unknown>) => ({
    ...createEmptyScene(),
    itens: [{ slot: "teclado", ...item }],
  });

  it.each(KEYBOARD_FORMATS)("aceita o formato %s e o mantém", (formato) => {
    const result = parseScene(withKeyboard({ formato, cor: "#1E1F24" }));
    expect(result).toEqual({
      ok: true,
      scene: { ...createEmptyScene(), itens: [keyboard(formato, { cor: "#1e1f24" })] },
    });
  });

  it("o formato é obrigatório: não existe mais o Auto", () => {
    expect(parseError(withKeyboard({}))).toMatch(/^itens\[0\]\.formato: /);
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
    expect(parseError(withKeyboard({ formato }))).toMatch(/^itens\[0\]\.formato: /);
  });

  it("só o teclado tem formato de teclado", () => {
    const scene = { ...createEmptyScene(), itens: [{ slot: "mouse", formato: "60" }] };
    expect(parseError(scene)).toBe('itens[0]: chave desconhecida: "formato"');
  });
});

describe("edição: setKeyboardFormat", () => {
  const base = sceneWith(keyboard("full", { cor: "#1e1f24" }), MOUSE_ITEM);

  it("escolhe o formato e mantém a cor e o resto da cena; o resultado passa no schema", () => {
    const next = setKeyboardFormat(base, "60");
    expect(keyboardItem(next)).toEqual(keyboard("60", { cor: "#1e1f24" }));
    expect(next.itens[1]).toBe(base.itens[1]);
    expect(parseScene(JSON.parse(JSON.stringify(next)))).toEqual({ ok: true, scene: next });
  });

  it("o mesmo formato de novo devolve a mesma cena", () => {
    const sixty = setKeyboardFormat(base, "60");
    expect(setKeyboardFormat(sixty, "60")).toBe(sixty);
    expect(setKeyboardFormat(base, "full")).toBe(base);
  });

  it("trocar a cor mantém o formato", () => {
    const sixty = setKeyboardFormat(base, "60");
    expect(keyboardItem(setSlotColor(sixty, "teclado", "#F1F1F1"))).toEqual(keyboard("60", { cor: "#f1f1f1" }));
  });

  it("sem teclado, ou com formato inválido, lança SceneEditError", () => {
    expect(() => setKeyboardFormat(removeSlotItem(base, "teclado"), "60")).toThrow(
      new SceneEditError("ponha um teclado antes do formato"),
    );
    expect(() => setKeyboardFormat(base, "80" as never)).toThrow(new SceneEditError('formato inválido: "80"'));
  });
});

describe("keyboardFormatModel", () => {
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
});

describe("montagem: formato do teclado", () => {
  it("o 60% no lugar do completo troca o modelo e aproxima o mouse", () => {
    const full = assemble(sceneWith(keyboard("full"), MOUSE_ITEM));
    const sixty = assemble(setKeyboardFormat(sceneWith(keyboard("full"), MOUSE_ITEM), "60"));
    expect(modelOf(full, "teclado")).toBe("keyboard_full");
    expect(modelOf(sixty, "teclado")).toBe("keyboard_60");

    const board = drawn(sixty, "teclado");
    const mouse = drawn(sixty, "mouse");
    expect(board.position).toEqual(drawn(full, "teclado").position);
    // O mouse chega para a esquerda o quanto o teclado encolheu do lado dele.
    const shrink = (sizeOf(drawn(full, "teclado").body)[0] - sizeOf(board.body)[0]) / 2;
    expect(shrink).toBeGreaterThan(0.07);
    expect(mouse.position[0]).toBeCloseTo(drawn(full, "mouse").position[0] - shrink, 9);
    const gap = mouse.position[0] - sizeOf(mouse.body)[0] / 2 - (board.position[0] + sizeOf(board.body)[0] / 2);
    expect(gap).toBeCloseTo(KEYBOARD_MOUSE_GAP, 9);
    expect(sixty.slotAnchors.mouse.position).toEqual(mouse.position);
  });

  it("o modelo do formato leva a cor da cena, sem escala", () => {
    const { body } = drawn(assemble(sceneWith(keyboard("65", { cor: "#f1f1f1" }))), "teclado");
    if (body.kind !== "model") throw new Error("esperava o modelo");
    expect(body.model.id).toBe("keyboard_65");
    expect(body.color).toBe("#f1f1f1");
    expect(body.scale).toEqual([1, 1, 1]);
  });

  it("o 96% usa o completo estreitado; o TKL não estreita", () => {
    const narrowed = assemble(sceneWith(keyboard("96")));
    expect(modelOf(narrowed, "teclado")).toBe("keyboard_full");
    expect(sizeOf(drawn(narrowed, "teclado").body)[0]).toBeCloseTo(0.44 * 0.88, 9);

    const { body } = drawn(assemble(setKeyboardFormat(sceneWith(keyboard("96")), "tkl")), "teclado");
    if (body.kind !== "model") throw new Error("esperava o modelo");
    expect(body.model.id).toBe("keyboard_tkl");
    expect(body.scale).toEqual([1, 1, 1]);
  });

  it.each(KEYBOARD_FORMATS)("sem o GLB, a caixa genérica tem a largura do formato %s", (formato) => {
    const { body } = drawn(assemble(sceneWith(keyboard(formato)), null), "teclado");
    const width = formato === "96" ? KEYBOARD_WIDTH_M.full * 0.88 : KEYBOARD_WIDTH_M[formato];
    expect(body.kind).toBe("box");
    expect(sizeOf(body)[0]).toBeCloseTo(width, 9);
  });

  it("o mousepad acompanha o mouse do teclado menor; no desk mat, teclado e mouse continuam sobre ele", () => {
    const full = assemble(sceneWith(keyboard("full"), MOUSE_ITEM, PAD_ITEM));
    const sixty = assemble(sceneWith(keyboard("60"), MOUSE_ITEM, PAD_ITEM));
    expect(drawn(sixty, "tapete").position[0]).toBeCloseTo(drawn(sixty, "mouse").position[0], 9);
    expect(drawn(sixty, "tapete").position[0]).toBeLessThan(drawn(full, "tapete").position[0]);

    const onMat = assemble(sceneWith(keyboard("60"), MOUSE_ITEM, MAT_ITEM));
    const mat = drawn(onMat, "tapete");
    const top = mat.position[1] + sizeOf(mat.body)[1];
    expect(drawn(onMat, "teclado").position[1]).toBeCloseTo(top, 9);
    expect(drawn(onMat, "mouse").position[1]).toBeCloseTo(top, 9);
  });
});
