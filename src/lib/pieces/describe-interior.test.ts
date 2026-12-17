import { describe, expect, it } from "vitest";
import type { ItemOf } from "@/lib/scene/schema";
import { describeGpu } from "./describe";
import { countedName, describeInterior } from "./describe-interior";

type PcItem = ItemOf<"pc">;

/** Os nomes com a quantidade na frente, como na lista de peças. */
function names(pc: Partial<PcItem>): string[] {
  return describeInterior({ slot: "pc", tamanho: "medio", ...pc } as PcItem).map((piece) =>
    countedName(piece.text.name, piece.quantity),
  );
}

describe("describeInterior", () => {
  it("o padrão da torre média clássica", () => {
    expect(names({})).toEqual([
      "Placa-mãe ATX preta",
      "Cooler de torre preto",
      "2× Pente de memória preto com RGB",
      "4× Ventoinha preta com RGB",
      "Fonte ATX preta",
    ]);
  });

  it("o water cooler, as escolhas de cor e os cabos", () => {
    const pieces = describeInterior({
      slot: "pc",
      tamanho: "grande",
      interior: {
        placa_mae: { tamanho: "matx", cor: "#f1f1f1" },
        cooler: { tipo: "water_cooler", bomba: "tela", cor: "#f1f1f1", rgb: false },
        memoria: { pentes: 4, rgb: false, cor: "#f1f1f1" },
        ventoinhas: { traseira: 0, cor: "#f1f1f1" },
        fonte: { cor: "#f1f1f1" },
        cabos: { cor: "#ff3d3d" },
      },
    });
    expect(pieces.map((piece) => countedName(piece.text.name, piece.quantity))).toEqual([
      "Placa-mãe Micro-ATX branca",
      "Water cooler branco de 360 mm no teto",
      "4× Pente de memória branco",
      "3× Ventoinha branca com RGB",
      "Fonte ATX branca",
      "Cabos extensores vermelhos",
    ]);
    expect(pieces[1]?.text.details).toEqual(["bomba com tela", "RGB apagado"]);
    expect(pieces[3]?.text.details).toEqual(["3 na frente"]);
  });

  it("o compacto: cooler baixo, fonte SFX e nenhuma ventoinha; o panorâmico sem fonte à vista", () => {
    expect(names({ tamanho: "compacto" })).toEqual([
      "Placa-mãe Mini-ITX preta",
      "Cooler baixo preto",
      "2× Pente de memória preto com RGB",
      "Fonte SFX preta",
    ]);
    expect(names({ estilo: "panoramico", ventoinhas: 1 })).toContain("5× Ventoinha preta com RGB");
    expect(names({ estilo: "panoramico" }).some((name) => name.startsWith("Fonte"))).toBe(false);
  });

  it("a placa-mãe é preta ou branca: outra cor importada vale como a preta", () => {
    const [board] = describeInterior({ slot: "pc", tamanho: "medio", interior: { placa_mae: { cor: "#ff0000" } } });
    expect(board?.text.name).toBe("Placa-mãe ATX preta");
    expect(board?.color).toBe("#1e1f24");
  });

  it("uma ventoinha só vai sem quantidade", () => {
    expect(names({ interior: { ventoinhas: { frente: 0 } } })).toContain("Ventoinha preta com RGB");
  });
});

describe("describeGpu", () => {
  it("as ventoinhas, a turbina, a vertical e o RGB apagado", () => {
    expect(describeGpu({ ventoinhas: 2 }).name).toBe("Placa de vídeo preta com 2 ventoinhas");
    expect(describeGpu({ ventoinhas: 1 }).name).toBe("Placa de vídeo preta com 1 ventoinha");
    expect(describeGpu({ ventoinhas: 1, turbina: true, cor: "#f1f1f1" }).name).toBe("Placa de vídeo branca de turbina");
    const vertical = describeGpu({ ventoinhas: 3, cor: "#f1f1f1", montagem: "vertical", rgb: false });
    expect(vertical.name).toBe("Placa de vídeo branca com 3 ventoinhas, na vertical");
    expect(vertical.details).toEqual(["RGB apagado"]);
  });
});
