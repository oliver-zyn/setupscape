import { describe, expect, it } from "vitest";
import { createEmptyScene, type Scene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { SECOND_MONITOR_OUT, describeRow, slotRows, type RowContext, type SlotRowModel } from "./slot-rows";

const SHOWN: RowContext = { secondMonitorHidden: false };

const monitor = (
  formato: Extract<SceneItem, { slot: "monitor" }>["formato"],
  tamanho: number,
  orientacao: "paisagem" | "retrato" = "paisagem",
): SceneItem => ({ slot: "monitor", formato, tamanho, orientacao });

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
    const rows = slotRows(scene(), SHOWN);
    expect(rows.map((entry) => entry.id)).toEqual(SLOT_GROUPS.map((group) => group.id));
    for (const entry of rows) {
      expect(entry).toMatchObject({ state: "vazio", summary: null, meta: null, warning: null });
    }
  });

  it("o PC mostra só o gabinete, pelo tamanho, estilo e cor; a placa de vídeo fica no detalhe", () => {
    const rows = slotRows(
      scene({ slot: "pc", tamanho: "medio", estilo: "vidro", cor: "#f1f1f1", placa_de_video: { ventoinhas: 3 } }),
      SHOWN,
    );
    expect(row(rows, "pc")).toMatchObject({ state: "escolhido", summary: "Gabinete torre média branco com frente de vidro", meta: null });
  });

  it("a cadeira sai pelo tipo e pela cor", () => {
    const rows = slotRows(scene({ slot: "cadeira", tipo: "ergonomica", cor: "#f1f1f1" }), SHOWN);
    expect(row(rows, "cadeira").summary).toBe("Cadeira ergonômica branca");
  });

  it("teclado, mouse e tapete aparecem juntos na linha do grupo", () => {
    const rows = slotRows(
      scene({ slot: "mouse" }, { slot: "teclado", formato: "65" }, { slot: "tapete", tamanho: "90x40" }),
      SHOWN,
    );
    expect(row(rows, "perifericos").summary).toBe("Teclado 65% preto, Mouse preto, Desk mat de 90 × 40 cm preto");
  });

  it("só o tapete já conta como peça escolhida no grupo", () => {
    const rows = slotRows(scene({ slot: "tapete", tamanho: "25x21" }), SHOWN);
    expect(row(rows, "perifericos").state).toBe("escolhido");
  });

  it('um monitor mostra as polegadas; dois iguais, "2×" e o nome uma vez', () => {
    const one = row(slotRows(scene(monitor("plano", 24)), SHOWN), "monitor");
    expect(one.meta).toEqual({ text: '24"', label: "24 polegadas" });
    const pair = row(slotRows(scene(monitor("plano", 27), monitor("plano", 27, "retrato")), SHOWN), "monitor");
    expect(pair).toMatchObject({ state: "escolhido", summary: 'Monitor plano de 27" preto', meta: { text: "2×" } });
  });

  it('dois monitores diferentes: os dois nomes e "2×"', () => {
    const rows = slotRows(scene(monitor("ultrawide_curvo", 34), monitor("plano", 24)), SHOWN);
    expect(row(rows, "monitor")).toMatchObject({
      summary: 'Monitor ultrawide curvo de 34" preto, Monitor plano de 24" preto',
      meta: { text: "2×" },
    });
  });

  it("o segundo monitor que não cabe vira aviso e sai do nome e do 2×", () => {
    const rows = slotRows(scene(monitor("plano", 27), monitor("plano", 24)), { secondMonitorHidden: true });
    expect(row(rows, "monitor")).toMatchObject({
      state: "aviso",
      summary: 'Monitor plano de 27" preto',
      meta: { text: '27"' },
      warning: SECOND_MONITOR_OUT,
    });
  });

  it("os extras contam os lugares ocupados", () => {
    const rows = slotRows(
      scene({ slot: "extra", tipo: "planta", variante: "media" }, { slot: "extra", tipo: "luminaria" }),
      SHOWN,
    );
    expect(row(rows, "extras")).toMatchObject({ meta: { text: "2/12", label: "2 de 12 extras" } });
    expect(row(rows, "extras").summary).toMatch(/^Planta .+, Luminária .+$/u);
  });
});

describe("describeRow", () => {
  it("diz o vazio, o conteúdo com a medida por extenso e o aviso", () => {
    const rows = slotRows(scene(monitor("plano", 27)), SHOWN);
    expect(describeRow(row(rows, "pc"))).toBe("Nenhuma peça escolhida.");
    expect(describeRow(row(rows, "monitor"))).toBe('Monitor plano de 27" preto, 27 polegadas.');
    const hidden = slotRows(scene(monitor("plano", 27), monitor("plano", 24)), { secondMonitorHidden: true });
    expect(describeRow(row(hidden, "monitor"))).toBe(
      `Monitor plano de 27" preto, 27 polegadas. Aviso: ${SECOND_MONITOR_OUT}`,
    );
  });
});
