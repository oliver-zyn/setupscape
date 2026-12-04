import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { IMPORTED_CATEGORY_IDS } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE, importedFileName } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { buildPartsList } from "@/lib/parts/parts-list";
import { DESK_TOP_Y } from "./desks";
import {
  DESK_ANCHORS,
} from "./anchors";
import { assembleScene, sizeOf, type AssembledScene } from "./assembly";
import { footprint, KEYBOARD_MOUSE_GAP, overlaps } from "./assembly-peripherals";
import { removeSlotItem, setSlotItem } from "./edit";
import { parseScene, type Scene } from "./schema";
import { MAX_SCENE_ITEMS } from "./slots";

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

/** O catálogo inteiro (importado e manual), como o navegador recebe. */
const BY_ID = new Map<string, PublicProduct>(
  [...IMPORTED_CATEGORY_IDS.map(importedFileName), MANUAL_FILE]
    .flatMap(
      (name) =>
        CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(ROOT, CATALOG_DIR, name), "utf8")))
          .produtos,
    )
    .map((item) => [item.id, toPublicProduct(item)]),
);
const lookup = (id: string) => BY_ID.get(id);

/**
 * A cena da vitrine `Vitrine001`, salva na rodada 1 (antes do tapete): 8
 * itens, teclado TKL, PC com CPU, GPU e RAM, três extras.
 */
const ROUND_1_SCENE = {
  versao: 1,
  quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
  mesa: { modelo: "desk_120", cor: "#f1f1f1" },
  itens: [
    {
      slot: "pc",
      produto_id: "c367e788-8d65-4083-870a-18d7ad974525",
      config: {
        cpu: "4dcfffec-423b-4052-8aca-db6c0f84bb43",
        gpu: "f7443045-388b-4989-87b9-37e6894a2b47",
        ram: "54bd8722-e29e-41c7-b2d7-c7aadb95ee44",
      },
    },
    { slot: "monitor", produto_id: "16ac2cfd-114f-47ae-93a5-234f1bd9a5fb", quantidade: 1 },
    { slot: "teclado", produto_id: "9bc6ce5e-0c9c-4351-bb08-772739394415" },
    { slot: "mouse", produto_id: "c58492fe-a3cd-4a85-96dc-00c069b3b286" },
    { slot: "cadeira", produto_id: "25defeb2-b8a0-4170-a71e-0958b90187a1" },
    { slot: "extra", produto_id: "luminaria-articulada-preta" },
    { slot: "extra", produto_id: "planta-media-vaso-cinza" },
    { slot: "extra", produto_id: "poster-moldura-branca" },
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

describe("compatibilidade: cena da rodada 1, sem tapete", () => {
  const scene = parsed(structuredClone(ROUND_1_SCENE));
  const assembled = assembleScene(scene, lookup, MANIFEST);

  it("as peças da fixture existem no catálogo de hoje", () => {
    const ids = [
      ...ROUND_1_SCENE.itens.map((item) => item.produto_id),
      ...Object.values(ROUND_1_SCENE.itens[0].config),
    ];
    expect(ids.filter((id) => !BY_ID.has(id))).toEqual([]);
  });

  it("abre com os mesmos dados, migrada para a versão 2, sem tapete e sem campo novo", () => {
    const migrated = {
      ...ROUND_1_SCENE,
      versao: 2,
      itens: ROUND_1_SCENE.itens.map((item) =>
        item.slot === "monitor"
          ? { slot: "monitor", produto_id: item.produto_id, orientacao: "paisagem" }
          : item,
      ),
    };
    expect(JSON.stringify(scene)).toBe(JSON.stringify(migrated));
    expect(scene.itens).toHaveLength(8);
  });

  it("desenha as mesmas peças de antes, na mesma ordem, e nada sobe do tampo", () => {
    expect(assembled.items.map((item) => item.key)).toEqual([
      "pc",
      "monitor-0",
      "teclado",
      "mouse",
      "cadeira",
      "extra-luminaria-articulada-preta",
      "extra-planta-media-vaso-cinza",
      "extra-poster-moldura-branca",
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
    const withMat = setSlotItem(scene, "tapete", "desk-mat-120x60-preto");
    const back = removeSlotItem(withMat, "tapete");
    expect(back.itens).toEqual(scene.itens);
    expect(assembleScene(back, lookup, MANIFEST)).toEqual(assembled);
  });

  it("o tapete só mexe na altura do que está sobre ele; nada muda de lugar no tampo", () => {
    const before = byKey(assembled);
    for (const matId of [
      "mousepad-25x21-preto",
      "desk-mat-80x30-cinza",
      "desk-mat-90x40-azul",
      "desk-mat-120x60-preto",
    ]) {
      const after = assembleScene(setSlotItem(scene, "tapete", matId), lookup, MANIFEST);
      const mat = after.items.find((item) => item.slot === "tapete");
      if (!mat) throw new Error(`sem tapete ${matId}`);
      const thickness = sizeOf(mat.body)[1];
      expect(after.items.filter((item) => item !== mat).map((item) => item.key)).toEqual([...before.keys()]);
      for (const item of after.items) {
        if (item === mat) continue;
        const old = before.get(item.key);
        if (!old) throw new Error(`peça nova: ${item.key}`);
        const [x, y, z] = item.position;
        expect([x, z], `${matId} ${item.key}`).toEqual([old.position[0], old.position[2]]);
        expect(item.body, `${matId} ${item.key}`).toEqual(old.body);
        const raised = old.position[1] === DESK_TOP_Y && overlaps(footprint(old), footprint(mat));
        expect(y, `${matId} ${item.key}`).toBe(raised ? old.position[1] + thickness : old.position[1]);
      }
    }
  });

  it("a lista de peças da cena antiga não ganha linha de tapete", () => {
    const lines = buildPartsList(scene, lookup).flatMap((group) => group.lines);
    expect(lines.some((line) => line.key === "tapete")).toBe(false);
    expect(lines.every((line) => line.status === "ready")).toBe(true);
  });
});

describe("compatibilidade: tapete com produto que o catálogo não tem", () => {
  const scene = parsed({
    ...structuredClone(ROUND_1_SCENE),
    itens: [...ROUND_1_SCENE.itens.slice(0, 5), { slot: "tapete", produto_id: "desk-mat-que-nao-existe" }],
  });

  it("a cena continua válida e a montagem não quebra: o tapete não aparece e nada sobe", () => {
    const assembled = assembleScene(scene, lookup, MANIFEST);
    expect(assembled.items.some((item) => item.slot === "tapete")).toBe(false);
    for (const item of assembled.items) {
      expect(item.position[1] === 0 || item.position[1] === DESK_TOP_Y, item.key).toBe(true);
    }
    expect(assembled.slotAnchors.tapete).toEqual(DESK_ANCHORS.desk_120.deskmat);
  });

  it("o resto da cena monta igual à mesma cena sem o tapete", () => {
    const withoutMat = removeSlotItem(scene, "tapete");
    expect(assembleScene(scene, lookup, MANIFEST)).toEqual(assembleScene(withoutMat, lookup, MANIFEST));
  });

  it("a lista de peças mostra o tapete sem nome (carregando), sem quebrar as outras linhas", () => {
    const lines = buildPartsList(scene, lookup).flatMap((group) => group.lines);
    expect(lines.find((line) => line.key === "tapete")).toEqual({
      status: "loading",
      key: "tapete",
      quantity: 1,
      categoryLabel: "Mousepad ou desk mat",
    });
    expect(lines.filter((line) => line.key !== "tapete").every((line) => line.status === "ready")).toBe(true);
  });
});

describe("compatibilidade: tapete sem modelo 3D", () => {
  const mat = BY_ID.get("desk-mat-90x40-preto");
  if (!mat) throw new Error("sem desk-mat-90x40-preto no catálogo");
  const variants: [string, PublicProduct][] = [
    ["sem modelo_3d_id", { ...mat, id: "mat-sem-modelo", modelo_3d_id: null }],
    ["com modelo que o manifesto não tem", { ...mat, id: "mat-modelo-novo", modelo_3d_id: "deskmat_v9" }],
    ["com modelo de outra categoria", { ...mat, id: "mat-modelo-mouse", modelo_3d_id: "mouse_basic" }],
  ];

  it.each(variants)("%s: vira a caixa genérica do tamanho do catálogo e o teclado sobe sobre ela", (_label, product) => {
    const scene = parsed({
      ...structuredClone(ROUND_1_SCENE),
      itens: [
        { slot: "teclado", produto_id: "9bc6ce5e-0c9c-4351-bb08-772739394415" },
        { slot: "tapete", produto_id: product.id },
      ],
    });
    const assembled = assembleScene(scene, (id) => (id === product.id ? product : lookup(id)), MANIFEST);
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

describe("limite de itens com o tapete", () => {
  const full = (withMat: boolean, extras: number) => ({
    ...structuredClone(ROUND_1_SCENE),
    itens: [
      ...ROUND_1_SCENE.itens.slice(0, 5),
      ...(withMat ? [{ slot: "tapete", produto_id: "desk-mat-90x40-preto" }] : []),
      ...Array.from({ length: extras }, (_, index) => ({ slot: "extra", produto_id: `extra-${index}` })),
    ],
  });

  it("a cena cheia da versão 1 tem 9 itens: os 6 slots de um item e 3 extras", () => {
    expect(MAX_SCENE_ITEMS).toBe(10);
    const scene = parsed(full(true, 3));
    expect(scene.itens).toHaveLength(9);
  });

  it("sem tapete, a cena cheia tem 8 e não chega a 9 só com extras", () => {
    expect(parsed(full(false, 3)).itens).toHaveLength(8);
    const result = parseScene(full(false, 4));
    expect(result).toEqual({ ok: false, error: 'itens[8].slot: o slot "extra" aceita no máximo 3 itens' });
  });

  it("com tapete, o 10º item (um 4º extra) é recusado pelo limite do slot", () => {
    const result = parseScene(full(true, 4));
    expect(result).toEqual({ ok: false, error: 'itens[9].slot: o slot "extra" aceita no máximo 3 itens' });
  });

  it("escolher outro tapete troca o que está na cena, nunca soma um segundo", () => {
    let scene = parsed(full(true, 3));
    scene = setSlotItem(scene, "tapete", "mousepad-25x21-azul");
    scene = setSlotItem(scene, "tapete", "desk-mat-120x60-cinza");
    expect(scene.itens.filter((item) => item.slot === "tapete")).toEqual([
      { slot: "tapete", produto_id: "desk-mat-120x60-cinza" },
    ]);
    expect(parseScene(scene)).toEqual({ ok: true, scene });
  });
});

describe("compatibilidade: a mesa da cena da rodada 1", () => {
  const withDesk = (modelo: string | undefined) => {
    const { mesa, ...rest } = structuredClone(ROUND_1_SCENE);
    return parsed({ ...rest, mesa: modelo === undefined ? { cor: mesa.cor } : { ...mesa, modelo } });
  };
  const reference = assembleScene(parsed(structuredClone(ROUND_1_SCENE)), lookup, MANIFEST);

  it("sem `mesa.modelo`, a cena ganha a desk_120 e monta igual", () => {
    const scene = withDesk(undefined);
    expect(scene.mesa.modelo).toBe("desk_120");
    expect(assembleScene(scene, lookup, MANIFEST)).toEqual(reference);
  });

  it("com um modelo que o site não conhece, a cena continua válida e monta na desk_120", () => {
    const scene = withDesk("desk_l_160");
    expect(scene.mesa.modelo).toBe("desk_l_160");
    expect(scene.versao).toBe(2);
    expect(assembleScene(scene, lookup, MANIFEST)).toEqual(reference);
  });

  it("monta nos números da rodada 1 (encaixes da desk_120)", () => {
    const at = new Map(reference.items.map((item) => [item.key, item.position]));
    expect(at.get("pc")).toEqual([0.45, 0.75, -0.05]);
    expect(at.get("monitor-0")).toEqual([0, 0.75, -0.12]);
    expect(at.get("teclado")).toEqual([-0.08, 0.75, 0.15]);
    expect(at.get("cadeira")).toEqual([0, 0, 0.55]);
    expect(at.get("extra-luminaria-articulada-preta")).toEqual([-0.48, 0.75, -0.12]);
    expect(at.get("extra-planta-media-vaso-cinza")).toEqual([0.85, 0, -0.1]);
    expect(reference.slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pc);
  });
});
