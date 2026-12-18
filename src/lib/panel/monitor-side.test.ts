import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { monitorsFit, pcDeskFit } from "@/lib/scene/assembly";
import type { DeskModelId } from "@/lib/scene/desks";
import { setDeskModel, setSecondMonitorSide } from "@/lib/scene/edit";
import { createEmptyScene, type ItemOf, type Scene, type SceneItem } from "@/lib/scene/schema";
import type { MonitorOrientation, PcPosition } from "@/lib/scene/slots";
import {
  caseFitsWithSide,
  secondHiddenNotice,
  secondSideBlock,
  secondSideBlockedReason,
  sideFreeingCase,
  sideShowingSecond,
} from "./monitor-side";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function monitor(formato: ItemOf<"monitor">["formato"], tamanho: number, orientacao: MonitorOrientation = "paisagem") {
  return { slot: "monitor", formato, tamanho, orientacao } as const satisfies ItemOf<"monitor">;
}

const M27 = monitor("plano", 27);

function sceneOn(desk: DeskModelId, ...itens: SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
}

function withCase(scene: Scene, posicao?: PcPosition): Scene {
  const pc: ItemOf<"pc"> = posicao ? { slot: "pc", tamanho: "medio", posicao } : { slot: "pc", tamanho: "medio" };
  return { ...scene, itens: [...scene.itens, pc] };
}

describe("o lado do segundo monitor no painel", () => {
  it("o lado em que ele já está e a cena com um monitor só nunca ficam bloqueados", () => {
    const pair = withCase(sceneOn("desk_160", M27, M27), "mesa_esquerda");
    expect(secondSideBlock(pair, "direita", MANIFEST)).toBeNull();
    expect(secondSideBlock(withCase(sceneOn("desk_160", M27), "mesa_esquerda"), "esquerda", MANIFEST)).toBeNull();
  });

  it("na 160 com dois 27\", a esquerda fica livre sem gabinete, com ele no chão ou no automático", () => {
    for (const posicao of [undefined, "chao"] as const) {
      expect(secondSideBlock(withCase(sceneOn("desk_160", M27, M27), posicao), "esquerda", MANIFEST)).toBeNull();
    }
    expect(secondSideBlock(sceneOn("desk_160", M27, M27), "esquerda", MANIFEST)).toBeNull();
  });

  it("o gabinete pedido na mesa, à esquerda, ocupa o lugar: a esquerda fica bloqueada, com a frase", () => {
    const scene = withCase(sceneOn("desk_160", M27, M27), "mesa_esquerda");
    expect(pcDeskFit(scene, MANIFEST)?.mesa_esquerda).toBeNull();
    const block = secondSideBlock(scene, "esquerda", MANIFEST);
    expect(block).toEqual({ kind: "gabinete", posicao: "mesa_esquerda" });
    expect(secondSideBlockedReason("esquerda", block!)).toBe(
      "Com o segundo monitor à esquerda, o gabinete, na mesa à esquerda, ficaria sem lugar. Mude a posição do gabinete antes.",
    );
  });

  it("espelhado: com o segundo à esquerda e o gabinete na mesa, à direita, a direita fica bloqueada", () => {
    const scene = setSecondMonitorSide(withCase(sceneOn("desk_160", M27, M27), "mesa_direita"), "esquerda");
    expect(pcDeskFit(scene, MANIFEST)?.mesa_direita).toBeNull();
    expect(secondSideBlock(scene, "direita", MANIFEST)).toEqual({ kind: "gabinete", posicao: "mesa_direita" });
    expect(secondSideBlock(scene, "esquerda", MANIFEST)).toBeNull();
  });

  it("o gabinete que já não cabe no lugar pedido não bloqueia o lado (ele não perde nada com a troca)", () => {
    // Na 120, dois 27" não deixam lugar para o gabinete em nenhum lado do tampo.
    const scene = withCase(sceneOn("desk_120", M27, M27), "mesa_esquerda");
    expect(pcDeskFit(scene, MANIFEST)?.mesa_esquerda).not.toBeNull();
    expect(secondSideBlock(scene, "esquerda", MANIFEST)).toBeNull();
  });

  it("o par que não cabe daquele lado bloqueia, com a frase do par", () => {
    const wide = monitor("superwide_curvo", 49);
    const scene = sceneOn("desk_120", wide, wide);
    expect(monitorsFit(scene, MANIFEST)).toBe(false);
    expect(secondSideBlock(scene, "esquerda", MANIFEST)).toEqual({ kind: "par" });
    expect(secondSideBlockedReason("esquerda", { kind: "par" })).toBe(
      "O segundo monitor não cabe à esquerda do principal nesta mesa.",
    );
  });
});

describe("os avisos do que deixou de caber", () => {
  it("o segundo fora da cena: sem o outro lado cabendo (o caso de todas as mesas de hoje), o aviso de sempre", () => {
    const wide = monitor("superwide_curvo", 49);
    for (const scene of [sceneOn("desk_120", wide, wide), setSecondMonitorSide(sceneOn("desk_120", wide, wide), "esquerda")]) {
      expect(sideShowingSecond(scene, MANIFEST)).toBeNull();
    }
    expect(sideShowingSecond(sceneOn("desk_160", M27, M27), MANIFEST)).toBeNull();
    expect(secondHiddenNotice(null)).toBe(
      "O segundo monitor não cabe ao lado do principal nesta mesa e não aparece na cena. Troque o formato, o tamanho ou a mesa, ou remova este.",
    );
  });

  it("com o outro lado cabendo, o aviso do segundo fora da cena diz para trocar o lado", () => {
    expect(secondHiddenNotice("direita")).toBe(
      "O segundo monitor não cabe à esquerda do principal nesta mesa e não aparece na cena. À direita ele cabe: troque o lado, ou o formato, o tamanho ou a mesa, ou remova este.",
    );
    expect(secondHiddenNotice("esquerda")).toMatch(/^O segundo monitor não cabe à direita .* À esquerda ele cabe: troque o lado/);
  });

  it("o gabinete que perdeu o lugar ao trocar de mesa: o aviso diz que o segundo do outro lado devolve o lugar", () => {
    // Na L, dois 27" em retrato com o segundo à esquerda deixam o gabinete na mesa, à esquerda (no braço da L).
    const portrait = monitor("plano", 27, "retrato");
    const onL = setSecondMonitorSide(withCase(sceneOn("desk_l", portrait, portrait), "mesa_esquerda"), "esquerda");
    expect(pcDeskFit(onL, MANIFEST)?.mesa_esquerda).toBeNull();
    expect(sideFreeingCase(onL, MANIFEST)).toBeNull();
    // Na 160, o segundo à esquerda fica no lugar dele; com o segundo à direita, ele volta a caber.
    const on160 = setDeskModel(onL, "desk_160");
    expect(pcDeskFit(on160, MANIFEST)?.mesa_esquerda).toBe("monitor");
    expect(sideFreeingCase(on160, MANIFEST)).toBe("direita");
    expect(caseFitsWithSide("direita")).toBe("Com o segundo monitor à direita, ele cabe.");
  });

  it("quando trocar o lado não devolve o lugar do gabinete, o aviso não fala do lado", () => {
    const scene = withCase(sceneOn("desk_120", M27, M27), "mesa_esquerda");
    expect(pcDeskFit(scene, MANIFEST)?.mesa_esquerda).not.toBeNull();
    expect(sideFreeingCase(scene, MANIFEST)).toBeNull();
    expect(sideFreeingCase(withCase(sceneOn("desk_120", M27), "mesa_esquerda"), MANIFEST)).toBeNull();
  });
});
