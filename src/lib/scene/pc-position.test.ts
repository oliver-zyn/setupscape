import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { itemBoxes, type Box3D } from "@/components/scene/markers";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE } from "@/lib/catalog/files";
import { monitorScale } from "@/lib/catalog/models3d";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS } from "./anchors";
import {
  assembleScene,
  pcDeskFit,
  type AssembledItem,
  type AssembledScene,
  type ProductLookup,
} from "./assembly";
import { footprint, overlaps } from "./assembly-peripherals";
import { DESK_MODEL_IDS, drawersOnRight, type DeskModelId } from "./desks";
import { deskStrip } from "./led-strips";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import type { DrawerSide, MonitorStand, PcPosition } from "./slots";

const EPS = 1e-9;
const ROOT = process.cwd();

function loadManifest(): ModelManifest {
  const result = parseModelManifest(
    JSON.parse(
      readFileSync(
        path.join(ROOT, "public", "models", "manifest.json"),
        "utf8",
      ),
    ) as unknown,
  );
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
}

const MANIFEST = loadManifest();
const MANUAL = new Map(
  CatalogFileSchema.parse(
    JSON.parse(readFileSync(path.join(ROOT, CATALOG_DIR, MANUAL_FILE), "utf8")),
  ).produtos.map((item) => [item.id, toPublicProduct(item)]),
);

function product(
  id: string,
  categoria: CategoryId,
  modelo_3d_id: string,
  params_3d: PublicProduct["params_3d"] = {},
) {
  return {
    id,
    categoria,
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id,
    params_3d,
  } satisfies PublicProduct;
}

const CASE = product("gabinete", "pc_case", "pc_case_mid");
const WIDE_CASE = product("gabinete-largo", "pc_case", "pc_case_mid", {
  escala: { x: 1.4 },
});
const DEEP_CASE = product("gabinete-fundo", "pc_case", "pc_case_mid", {
  escala: { z: 1.5 },
});
const MONITOR_24 = product("monitor-24", "monitor", "monitor_27_flat", {
  escala: monitorScale(24),
});
const MONITOR_32 = product("monitor-32", "monitor", "monitor_27_flat", {
  escala: monitorScale(32),
});
const KEYBOARD = product("teclado", "keyboard", "keyboard_full");
const MOUSE = product("mouse", "mouse", "mouse_basic");
const LAMP = product("luminaria", "lamp", "lamp_desk");
const ARMS = ["braco-articulado-simples", "braco-articulado-duplo"].map(
  (id) => {
    const found = MANUAL.get(id);
    if (!found) throw new Error(`${id} fora do manual.json`);
    return found;
  },
);
const BY_ID = new Map(
  [
    CASE,
    WIDE_CASE,
    DEEP_CASE,
    MONITOR_24,
    MONITOR_32,
    KEYBOARD,
    MOUSE,
    LAMP,
    ...ARMS,
  ].map((item) => [item.id, item]),
);
const lookup: ProductLookup = (id) => BY_ID.get(id);

interface Setup {
  desk: DeskModelId;
  posicao?: PcPosition;
  gaveteiro?: DrawerSide;
  monitors?: number;
  suporte?: MonitorStand;
  monitor?: string;
  pc?: string;
  extras?: SceneItem[];
}

function sceneOf({
  desk,
  posicao,
  gaveteiro,
  monitors = 1,
  suporte,
  monitor = MONITOR_24.id,
  pc = CASE.id,
  extras = [],
}: Setup): Scene {
  const empty = createEmptyScene();
  const pcItem: SceneItem = {
    slot: "pc",
    produto_id: pc,
    config: {},
    ...(posicao ? { posicao } : {}),
  };
  const monitorItems = Array.from({ length: monitors }, (): SceneItem => ({
    slot: "monitor",
    produto_id: monitor,
    orientacao: "paisagem",
    ...(suporte ? { suporte } : {}),
  }));
  return {
    ...empty,
    mesa: { ...empty.mesa, modelo: desk, ...(gaveteiro ? { gaveteiro } : {}) },
    itens: [
      pcItem,
      ...monitorItems,
      { slot: "teclado", produto_id: KEYBOARD.id },
      { slot: "mouse", produto_id: MOUSE.id },
      ...extras,
    ],
  };
}

function pcOf(assembled: AssembledScene): AssembledItem {
  const pc = assembled.items.find((item) => item.key === "pc");
  if (!pc) throw new Error("o gabinete não foi desenhado");
  return pc;
}

function boxesCross(a: Box3D, b: Box3D): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (a.min[axis] ?? 0) < (b.max[axis] ?? 0) - EPS &&
      (b.min[axis] ?? 0) < (a.max[axis] ?? 0) - EPS,
  );
}

/** As peças que a caixa do gabinete atravessa (o braço pela caixa da pose). */
function crossedByPc(assembled: AssembledScene): string[] {
  const [pcBox] = itemBoxes(pcOf(assembled));
  return assembled.items
    .filter((item) => item.key !== "pc")
    .filter((item) => itemBoxes(item).some((box) => boxesCross(pcBox!, box)))
    .map((item) => item.key);
}

/** O gaveteiro (STYLE_KIT) e as pernas do lado oposto, no lado em que o gaveteiro está. */
function drawersBox(right: boolean): Box3D {
  const [minX, maxX] = right ? [0.155, 0.555] : [-0.555, -0.155];
  return { min: [minX, 0, -0.27], max: [maxX, 0.75, 0.23] };
}

function legBoxes(desk: DeskModelId, side: 1 | -1): Box3D[] {
  const inner = DESK_ANCHORS[desk].rightLegInnerX * side;
  const outer = inner + 0.045 * side;
  return [
    {
      min: [Math.min(inner, outer), 0, -1],
      max: [Math.max(inner, outer), 0.72, 1],
    },
  ];
}

const POSITIONS: readonly (PcPosition | undefined)[] = [
  undefined,
  "chao",
  "mesa_direita",
  "mesa_esquerda",
];

describe("posição do gabinete nas cinco mesas", () => {
  const cases = DESK_MODEL_IDS.flatMap((desk) =>
    POSITIONS.flatMap((posicao) =>
      ([1, 2] as const).flatMap((monitors) =>
        (["pe", "braco"] as const).flatMap((suporte) =>
          (["esquerda", "direita"] as const).map((gaveteiro) => ({
            desk,
            posicao,
            monitors,
            suporte,
            gaveteiro,
          })),
        ),
      ),
    ),
  );

  it.each(cases)(
    "$desk, $posicao, $monitors monitor(es) no $suporte, gaveteiro à $gaveteiro",
    (setup) => {
      const scene = sceneOf(setup);
      const assembled = assembleScene(scene, lookup, MANIFEST);
      const pc = pcOf(assembled);
      const anchors = DESK_ANCHORS[setup.desk];
      const blockers = pcDeskFit(scene, lookup, MANIFEST);
      expect(blockers).not.toBeNull();
      const onTop = pc.position[1] > 0;
      const right = drawersOnRight(setup.desk, setup.gaveteiro);
      const center = (anchors.top.minX + anchors.top.maxX) / 2;

      if (setup.posicao === "chao") {
        expect(onTop).toBe(false);
      } else if (setup.posicao && blockers![setup.posicao] === null) {
        expect(onTop).toBe(true);
        expect(Math.sign(pc.position[0] - center)).toBe(
          setup.posicao === "mesa_direita" ? 1 : -1,
        );
      } else {
        // Automático (pedido ou recusado): igual à cena sem `posicao`.
        const auto = assembleScene(
          sceneOf({ ...setup, posicao: undefined }),
          lookup,
          MANIFEST,
        );
        expect(pc.position).toEqual(pcOf(auto).position);
        expect(onTop).toBe(blockers!.mesa_direita === null);
      }

      expect(crossedByPc(assembled)).toEqual([]);
      if (onTop) {
        const area = footprint(pc);
        expect(area.minX).toBeGreaterThanOrEqual(anchors.top.minX - EPS);
        expect(area.maxX).toBeLessThanOrEqual(anchors.top.maxX + EPS);
        expect(area.minZ).toBeGreaterThanOrEqual(anchors.top.minZ - EPS);
        expect(area.maxZ).toBeLessThanOrEqual(anchors.top.maxZ + EPS);
      } else {
        // No chão: do lado sem gaveteiro, sem atravessar perna nem gaveteiro.
        expect(Math.sign(pc.position[0] - center)).toBe(right ? -1 : 1);
        const [box] = itemBoxes(pc);
        for (const leg of legBoxes(setup.desk, right ? -1 : 1))
          expect(boxesCross(box!, leg)).toBe(false);
        if (setup.desk === "desk_120_drawers")
          expect(boxesCross(box!, drawersBox(right))).toBe(false);
      }
    },
  );
});

describe("lugares e recusas", () => {
  it("na mesa, à esquerda, é o simétrico do socket_pc", () => {
    for (const desk of DESK_MODEL_IDS) {
      const pc = pcOf(
        assembleScene(
          sceneOf({ desk, posicao: "mesa_esquerda" }),
          lookup,
          MANIFEST,
        ),
      );
      const [x, y, z] = DESK_ANCHORS[desk].pc.position;
      expect(pc.position).toEqual([-x, y, z]);
    }
  });

  it("gaveteiro à direita: o gabinete no chão vai para o simétrico, embaixo da esquerda", () => {
    const left = pcOf(
      assembleScene(
        sceneOf({ desk: "desk_120_drawers", posicao: "chao" }),
        lookup,
        MANIFEST,
      ),
    );
    const right = pcOf(
      assembleScene(
        sceneOf({
          desk: "desk_120_drawers",
          posicao: "chao",
          gaveteiro: "direita",
        }),
        lookup,
        MANIFEST,
      ),
    );
    expect(left.position).toEqual([0.4, 0, -0.05]);
    expect(right.position).toEqual([-0.4, 0, -0.05]);
  });

  it("o gaveteiro à direita só vale na mesa com gaveteiro", () => {
    const plain = pcOf(
      assembleScene(
        sceneOf({ desk: "desk_120", posicao: "chao", gaveteiro: "direita" }),
        lookup,
        MANIFEST,
      ),
    );
    expect(plain.position[0]).toBeGreaterThan(0);
  });

  it("monitor largo demais bloqueia os dois lados: o gabinete fica no automático, no chão", () => {
    const scene = sceneOf({
      desk: "desk_120",
      posicao: "mesa_esquerda",
      monitor: MONITOR_32.id,
    });
    expect(pcDeskFit(scene, lookup, MANIFEST)).toEqual({
      mesa_direita: "monitor",
      mesa_esquerda: "monitor",
    });
    expect(pcOf(assembleScene(scene, lookup, MANIFEST)).position[1]).toBe(0);
  });

  it("o extra da mesa bloqueia a esquerda; o teclado, o gabinete largo; o tampo, o fundo", () => {
    const lamp: SceneItem = { slot: "extra", produto_id: LAMP.id };
    expect(
      pcDeskFit(sceneOf({ desk: "desk_120", extras: [lamp] }), lookup, MANIFEST)
        ?.mesa_esquerda,
    ).toBe("extra");
    expect(
      pcDeskFit(
        sceneOf({ desk: "desk_120", monitors: 0, pc: WIDE_CASE.id }),
        lookup,
        MANIFEST,
      )?.mesa_esquerda,
    ).toBe("teclado_mouse");
    expect(
      pcDeskFit(
        sceneOf({ desk: "desk_120", pc: DEEP_CASE.id }),
        lookup,
        MANIFEST,
      ),
    ).toEqual({
      mesa_direita: "borda",
      mesa_esquerda: "borda",
    });
  });

  it("o braço posado bloqueia o lado que ele ocupa", () => {
    const scene = sceneOf({ desk: "desk_120", monitors: 2, suporte: "braco" });
    const assembled = assembleScene(scene, lookup, MANIFEST);
    const arm = assembled.items.find((item) => item.key === "monitor-arm");
    expect(arm).toBeDefined();
    const blockers = pcDeskFit(scene, lookup, MANIFEST)!;
    for (const side of ["mesa_direita", "mesa_esquerda"] as const) {
      if (blockers[side] !== null) continue;
      const pc = pcOf(
        assembleScene(
          sceneOf({
            desk: "desk_120",
            monitors: 2,
            suporte: "braco",
            posicao: side,
          }),
          lookup,
          MANIFEST,
        ),
      );
      expect(overlaps(footprint(pc), footprint(arm!))).toBe(false);
    }
  });

  it("sem gabinete carregado, não há o que conferir", () => {
    expect(
      pcDeskFit(sceneOf({ desk: "desk_120", pc: "outro" }), lookup, MANIFEST),
    ).toBeNull();
  });
});

describe("fita sob a mesa com o gaveteiro à direita", () => {
  it("é o espelho da fita com o gaveteiro à esquerda", () => {
    const left = deskStrip("desk_120_drawers");
    const right = deskStrip("desk_120_drawers", true);
    expect(right.length).toBe(left.length);
    expect(right.position).toEqual([
      -left.position[0],
      left.position[1],
      left.position[2],
    ]);
    expect(right.position[0] + right.length / 2).toBeLessThanOrEqual(
      0.155 + EPS,
    );
  });

  it("nas outras mesas o lado do gaveteiro não muda a fita", () => {
    expect(deskStrip("desk_120", true)).toEqual(deskStrip("desk_120"));
  });
});
