import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { buildPartsList } from "@/lib/parts/parts-list";
import { DESKMAT_SIZES } from "@/lib/pieces/options";
import { DESK_ANCHORS } from "./anchors";
import { assembleScene, sizeOf, type AssembledScene } from "./assembly";
import { footprint, KEYBOARD_MOUSE_GAP, overlaps } from "./assembly-peripherals";
import { DESK_TOP_Y } from "./desks";
import { addSlotItem, removeSlotItem, setDeskmatSize, setSlotColor } from "./edit";
import { parseScene, type Scene } from "./schema";

const ROOT = process.cwd();

function loadManifest(): ModelManifest {
  const file = path.join(ROOT, "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadManifest();

/**
 * A cena da vitrine `Vitrine001` pelas opções: 8 itens, teclado TKL, PC com
 * placa de vídeo, três extras e nenhum tapete.
 */
const SHOWCASE_SCENE = {
  versao: 4,
  quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
  mesa: { modelo: "desk_120", cor: "#f1f1f1" },
  itens: [
    { slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 3 } },
    { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
    { slot: "teclado", formato: "tkl" },
    { slot: "mouse" },
    { slot: "cadeira", tipo: "gamer" },
    { slot: "extra", tipo: "luminaria" },
    { slot: "extra", tipo: "planta", variante: "media" },
    { slot: "extra", tipo: "poster", cor: "#f1f1f1" },
  ],
} as const;

function parsed(input: unknown): Scene {
  const result = parseScene(input);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.scene;
}

/** Posição e corpo de cada peça, por chave. */
function byKey(assembled: AssembledScene) {
  return new Map(assembled.items.map((item) => [item.key, item]));
}

describe("cena sem tapete", () => {
  const scene = parsed(structuredClone(SHOWCASE_SCENE));
  const assembled = assembleScene(scene, MANIFEST);

  it("abre com os mesmos dados, sem tapete e sem campo novo", () => {
    expect(JSON.stringify(scene)).toBe(JSON.stringify(SHOWCASE_SCENE));
    expect(scene.itens).toHaveLength(8);
  });

  it("desenha as peças na ordem da cena, e nada sobe do tampo", () => {
    expect(assembled.items.map((item) => item.key)).toEqual([
      "pc",
      "monitor-0",
      "teclado",
      "mouse",
      "cadeira",
      "extra-luminaria-1",
      "extra-planta-1",
      "extra-poster-1",
    ]);
    const items = byKey(assembled);
    for (const key of ["teclado", "mouse", "monitor-0"]) {
      expect(items.get(key)?.position[1], key).toBe(DESK_TOP_Y);
    }
    expect(items.get("teclado")?.position).toEqual(DESK_ANCHORS.desk_120.keyboard.position);
    expect(items.get("monitor-0")?.position).toEqual(DESK_ANCHORS.desk_120.monitor.position);
    expect(items.get("cadeira")?.position).toEqual(DESK_ANCHORS.desk_120.cadeira.position);
    expect(assembled.slotAnchors.tapete).toEqual(DESK_ANCHORS.desk_120.deskmat);
  });

  it("com o teclado TKL, o mouse chega mais perto dele, na mesma profundidade e altura", () => {
    const items = byKey(assembled);
    const keyboard = items.get("teclado");
    const mouse = items.get("mouse");
    if (!keyboard || !mouse) throw new Error("faltou teclado ou mouse");
    expect(footprint(mouse).minX - footprint(keyboard).maxX).toBeCloseTo(KEYBOARD_MOUSE_GAP, 9);
    expect(mouse.position[0]).toBeLessThan(DESK_ANCHORS.desk_120.mouse.position[0]);
    expect(mouse.position[1]).toBe(DESK_ANCHORS.desk_120.mouse.position[1]);
    expect(mouse.position[2]).toBe(DESK_ANCHORS.desk_120.mouse.position[2]);
  });

  it("pôr e tirar o tapete devolve exatamente a mesma montagem", () => {
    const withMat = setDeskmatSize(addSlotItem(scene, "tapete"), "120x60");
    const back = removeSlotItem(withMat, "tapete");
    expect(back.itens).toEqual(scene.itens);
    expect(assembleScene(back, MANIFEST)).toEqual(assembled);
  });

  it("o tapete só mexe na altura do que está sobre ele; nada muda de lugar no tampo", () => {
    const before = byKey(assembled);
    for (const tamanho of DESKMAT_SIZES) {
      const after = assembleScene(setDeskmatSize(addSlotItem(scene, "tapete"), tamanho), MANIFEST);
      const mat = after.items.find((item) => item.slot === "tapete");
      if (!mat) throw new Error(`sem tapete ${tamanho}`);
      const thickness = sizeOf(mat.body)[1];
      expect(after.items.filter((item) => item !== mat).map((item) => item.key)).toEqual([...before.keys()]);
      for (const item of after.items) {
        if (item === mat) continue;
        const old = before.get(item.key);
        if (!old) throw new Error(`peça nova: ${item.key}`);
        const [x, y, z] = item.position;
        expect([x, z], `${tamanho} ${item.key}`).toEqual([old.position[0], old.position[2]]);
        expect(item.body, `${tamanho} ${item.key}`).toEqual(old.body);
        const raised = old.position[1] === DESK_TOP_Y && overlaps(footprint(old), footprint(mat));
        expect(y, `${tamanho} ${item.key}`).toBe(raised ? old.position[1] + thickness : old.position[1]);
      }
    }
  });

  it("a lista de peças da cena sem tapete não ganha linha de tapete", () => {
    const lines = buildPartsList(scene).flatMap((group) => group.lines);
    expect(lines.some((line) => line.key === "tapete")).toBe(false);
  });
});

describe("tapete sem o modelo 3D", () => {
  it("vira a caixa genérica do tamanho escolhido e o teclado sobe sobre ela", () => {
    const noModel: ModelManifest = { ...MANIFEST, models: MANIFEST.models.filter((model) => model.id !== "deskmat") };
    const scene = parsed({
      ...structuredClone(SHOWCASE_SCENE),
      itens: [
        { slot: "teclado", formato: "tkl" },
        { slot: "tapete", tamanho: "90x40" },
      ],
    });
    const assembled = assembleScene(scene, noModel);
    const drawn = assembled.items.find((item) => item.slot === "tapete");
    const keyboard = assembled.items.find((item) => item.slot === "teclado");
    if (!drawn || !keyboard) throw new Error("faltou tapete ou teclado");
    expect(drawn.body.kind).toBe("box");
    const [width, height, depth] = sizeOf(drawn.body);
    expect(width).toBeCloseTo(0.9, 3);
    expect(depth).toBeCloseTo(0.4, 3);
    expect(height).toBeGreaterThan(0);
    expect(drawn.position[1]).toBe(DESK_TOP_Y);
    expect(keyboard.position[1]).toBe(drawn.position[1] + height);
  });
});

describe("um tapete só", () => {
  it("trocar o tamanho e a cor muda o que está na cena, nunca soma um segundo", () => {
    let scene = addSlotItem(parsed(structuredClone(SHOWCASE_SCENE)), "tapete");
    scene = setDeskmatSize(scene, "25x21");
    scene = setSlotColor(setDeskmatSize(scene, "120x60"), "tapete", "#8a8d93");
    expect(scene.itens.filter((item) => item.slot === "tapete")).toEqual([
      { slot: "tapete", tamanho: "120x60", cor: "#8a8d93" },
    ]);
    expect(addSlotItem(scene, "tapete")).toBe(scene);
    expect(parseScene(scene)).toEqual({ ok: true, scene });
  });
});

describe("a mesa da cena", () => {
  const withDesk = (modelo: string | undefined) => {
    const { mesa, ...rest } = structuredClone(SHOWCASE_SCENE);
    return parsed({ ...rest, mesa: modelo === undefined ? { cor: mesa.cor } : { ...mesa, modelo } });
  };
  const reference = assembleScene(parsed(structuredClone(SHOWCASE_SCENE)), MANIFEST);

  it("sem `mesa.modelo`, a cena ganha a desk_120 e monta igual", () => {
    const scene = withDesk(undefined);
    expect(scene.mesa.modelo).toBe("desk_120");
    expect(assembleScene(scene, MANIFEST)).toEqual(reference);
  });

  it("com um modelo que o site não conhece, a cena continua válida e monta na desk_120", () => {
    const scene = withDesk("desk_l_160");
    expect(scene.mesa.modelo).toBe("desk_l_160");
    expect(assembleScene(scene, MANIFEST)).toEqual(reference);
  });

  it("monta nos encaixes da desk_120", () => {
    const at = new Map(reference.items.map((item) => [item.key, item.position]));
    expect(at.get("pc")).toEqual([0.45, 0.75, -0.05]);
    expect(at.get("monitor-0")).toEqual([0, 0.75, -0.12]);
    expect(at.get("teclado")).toEqual([-0.08, 0.75, 0.15]);
    expect(at.get("cadeira")).toEqual([0, 0, 0.55]);
    expect(at.get("extra-luminaria-1")).toEqual([-0.48, 0.75, -0.12]);
    expect(at.get("extra-planta-1")).toEqual([0.85, 0, -0.1]);
    expect(reference.slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pc);
  });
});
