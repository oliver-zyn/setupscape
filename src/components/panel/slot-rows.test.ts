import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { createEmptyScene, type Scene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import {
  LOADING_SUMMARY,
  OUT_OF_CATALOG,
  SECOND_MONITOR_OUT,
  describeRow,
  slotRows,
  type RowContext,
  type SlotRowModel,
} from "./slot-rows";

function product(id: string, categoria: CategoryId, nome: string, specs: PublicProduct["specs"] = {}): PublicProduct {
  return { id, categoria, nome, marca: nome.split(" ")[0] ?? "", specs, modelo_3d_id: null, params_3d: {} };
}

const PRODUCTS = new Map(
  [
    product("caso", "pc_case", "Lian Li O11 Air Mini"),
    product("cpu", "cpu", "AMD Ryzen 7 7800X3D"),
    product("m27", "monitor", "LG UltraGear 27GR75Q", { tamanho_pol: 27 }),
    product("m24", "monitor", "Dell P2422H", { tamanho_pol: 23.8 }),
    product("tec", "keyboard", "Corsair K70 CORE TKL"),
    product("mou", "mouse", "Logitech G Pro X Superlight"),
    product("mat", "deskmat", "Desk mat 90 × 40 cm"),
    product("cad", "chair", "Corsair TC100 RELAXED Gaming Chair - Leatherette Black/Black"),
    product("planta", "plant", "Planta média"),
    product("lumi", "lamp", "Luminária de mesa"),
  ].map((entry) => [entry.id, entry]),
);

const READY: RowContext = {
  lookup: (id) => PRODUCTS.get(id),
  productsReady: true,
  secondMonitorHidden: false,
};

function scene(...itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), itens };
}

function row(rows: SlotRowModel[], id: SlotGroupId): SlotRowModel {
  const found = rows.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`sem linha ${id}`);
  return found;
}

describe("slotRows", () => {
  it("cena vazia: uma linha por grupo, na ordem, todas vazias", () => {
    const rows = slotRows(scene(), READY);
    expect(rows.map((entry) => entry.id)).toEqual(SLOT_GROUPS.map((group) => group.id));
    for (const entry of rows) {
      expect(entry).toMatchObject({ state: "vazio", summary: null, meta: null, warning: null });
    }
  });

  it("o PC mostra só o gabinete, com o nome curto do card", () => {
    const rows = slotRows(scene({ slot: "pc", produto_id: "caso", config: { cpu: "cpu" } }), READY);
    expect(row(rows, "pc")).toMatchObject({ state: "escolhido", summary: "Lian Li O11 Air Mini", meta: null });
  });

  it("a cadeira sai sem o sufixo de cor e material (nome curto da T53)", () => {
    const rows = slotRows(scene({ slot: "cadeira", produto_id: "cad" }), READY);
    expect(row(rows, "cadeira").summary).toBe("Corsair TC100 RELAXED");
  });

  it("teclado, mouse e tapete aparecem juntos na linha do grupo", () => {
    const rows = slotRows(
      scene(
        { slot: "mouse", produto_id: "mou" },
        { slot: "teclado", produto_id: "tec" },
        { slot: "tapete", produto_id: "mat" },
      ),
      READY,
    );
    expect(row(rows, "perifericos").summary).toBe(
      "Corsair K70 CORE TKL, Logitech G Pro X Superlight, Desk mat 90 × 40 cm",
    );
  });

  it("só o tapete já conta como peça escolhida no grupo", () => {
    const rows = slotRows(scene({ slot: "tapete", produto_id: "mat" }), READY);
    expect(row(rows, "perifericos").state).toBe("escolhido");
  });

  it("um monitor mostra as polegadas; dois da mesma peça, \"2×\" e o nome uma vez", () => {
    const one = row(slotRows(scene({ slot: "monitor", produto_id: "m24", orientacao: "paisagem" }), READY), "monitor");
    expect(one.meta).toEqual({ text: '23,8"', label: "23,8 polegadas" });
    const pair = row(
      slotRows(
        scene(
          { slot: "monitor", produto_id: "m27", orientacao: "paisagem" },
          { slot: "monitor", produto_id: "m27", orientacao: "retrato" },
        ),
        READY,
      ),
      "monitor",
    );
    expect(pair).toMatchObject({ state: "escolhido", summary: "LG UltraGear 27GR75Q", meta: { text: "2×" } });
  });

  it("dois monitores diferentes: os dois nomes e \"2×\"", () => {
    const rows = slotRows(
      scene(
        { slot: "monitor", produto_id: "m27", orientacao: "paisagem" },
        { slot: "monitor", produto_id: "m24", orientacao: "paisagem" },
      ),
      READY,
    );
    expect(row(rows, "monitor")).toMatchObject({ summary: "LG UltraGear 27GR75Q, Dell P2422H", meta: { text: "2×" } });
  });

  it("o segundo monitor que não cabe vira aviso e sai do nome e do 2×", () => {
    const rows = slotRows(
      scene(
        { slot: "monitor", produto_id: "m27", orientacao: "paisagem" },
        { slot: "monitor", produto_id: "m24", orientacao: "paisagem" },
      ),
      { ...READY, secondMonitorHidden: true },
    );
    expect(row(rows, "monitor")).toMatchObject({
      state: "aviso",
      summary: "LG UltraGear 27GR75Q",
      meta: { text: '27"' },
      warning: SECOND_MONITOR_OUT,
    });
  });

  it("os extras contam os lugares ocupados", () => {
    const rows = slotRows(
      scene({ slot: "extra", produto_id: "planta" }, { slot: "extra", produto_id: "lumi" }),
      READY,
    );
    expect(row(rows, "extras")).toMatchObject({
      summary: "Planta média, Luminária de mesa",
      meta: { text: "2/12", label: "2 de 12 extras" },
    });
  });

  it("peça que o catálogo não tem mais vira aviso; a do PC conta também pelas peças de dentro", () => {
    const rows = slotRows(
      scene(
        { slot: "cadeira", produto_id: "sumiu" },
        { slot: "pc", produto_id: "caso", config: { gpu: "gpu-sumiu" } },
      ),
      READY,
    );
    expect(row(rows, "cadeira")).toMatchObject({ state: "aviso", summary: null, warning: OUT_OF_CATALOG });
    expect(row(rows, "pc")).toMatchObject({ state: "aviso", summary: "Lian Li O11 Air Mini", warning: OUT_OF_CATALOG });
  });

  it("enquanto as peças carregam, nada é aviso e a linha diz que está carregando", () => {
    const rows = slotRows(scene({ slot: "cadeira", produto_id: "cad" }), {
      ...READY,
      lookup: () => undefined,
      productsReady: false,
    });
    expect(row(rows, "cadeira")).toMatchObject({ state: "escolhido", summary: LOADING_SUMMARY, warning: null });
  });
});

describe("describeRow", () => {
  it("diz o vazio, o conteúdo com a medida por extenso e o aviso", () => {
    const rows = slotRows(scene({ slot: "monitor", produto_id: "m27", orientacao: "paisagem" }), READY);
    expect(describeRow(row(rows, "pc"))).toBe("Nenhuma peça escolhida.");
    expect(describeRow(row(rows, "monitor"))).toBe("LG UltraGear 27GR75Q, 27 polegadas.");
    const missing = slotRows(scene({ slot: "cadeira", produto_id: "sumiu" }), READY);
    expect(describeRow(row(missing, "cadeira"))).toBe(`Aviso: ${OUT_OF_CATALOG}`);
  });
});
