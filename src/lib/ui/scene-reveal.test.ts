import { describe, expect, it } from "vitest";
import { frameComplete, SCENE_PATIENCE_MS, sceneMounted, sceneRevealed } from "./scene-reveal";

describe("frameComplete", () => {
  it("só o quadro sem modelo baixando e sem peça esperando o catálogo mostra a cena inteira", () => {
    expect(frameComplete({ waiting: false, loadingModels: false })).toBe(true);
    expect(frameComplete({ waiting: true, loadingModels: false })).toBe(false);
    expect(frameComplete({ waiting: false, loadingModels: true })).toBe(false);
    expect(frameComplete({ waiting: true, loadingModels: true })).toBe(false);
  });
});

describe("sceneMounted", () => {
  it("a cena monta com a interface medida no modo certo", () => {
    expect(sceneMounted({ framed: false, timedOut: false })).toBe(false);
    expect(sceneMounted({ framed: true, timedOut: false })).toBe(true);
  });

  it("se a medida nunca concorda com o modo da tela, monta ao fim da paciência, com o enquadramento que houver", () => {
    expect(sceneMounted({ framed: false, timedOut: true })).toBe(true);
  });
});

describe("sceneRevealed", () => {
  it("sem a interface medida, a cena espera; ao fim da paciência, aparece mesmo assim", () => {
    expect(sceneRevealed({ framed: false, ready: true, timedOut: false })).toBe(false);
    expect(sceneRevealed({ framed: false, ready: false, timedOut: true })).toBe(true);
  });

  it("medida a interface, aparece com o primeiro quadro completo", () => {
    expect(sceneRevealed({ framed: true, ready: false, timedOut: false })).toBe(false);
    expect(sceneRevealed({ framed: true, ready: true, timedOut: false })).toBe(true);
  });

  it("um modelo preso na rede não prende o carregamento: depois da paciência, aparece com o que tem", () => {
    expect(sceneRevealed({ framed: true, ready: false, timedOut: true })).toBe(true);
    expect(SCENE_PATIENCE_MS).toBeGreaterThanOrEqual(5_000);
    expect(SCENE_PATIENCE_MS).toBeLessThanOrEqual(20_000);
  });

  it("é monótona: com as três entradas só subindo, depois de aparecer nunca volta", () => {
    const states = [false, true];
    for (const framed of states) {
      for (const ready of states) {
        for (const timedOut of states) {
          if (!sceneRevealed({ framed, ready, timedOut })) continue;
          expect(sceneRevealed({ framed: true, ready: true, timedOut })).toBe(true);
          expect(sceneRevealed({ framed: true, ready, timedOut: true })).toBe(true);
        }
      }
    }
  });
});
