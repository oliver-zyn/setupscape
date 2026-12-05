import { describe, expect, it } from "vitest";
import {
  chromeFramed,
  freeArea,
  NO_INSETS,
  sameInsets,
  stageInsets,
  type ChromeSizes,
} from "./stage-insets";

const SIZES: ChromeSizes = {
  header: 52,
  notice: 30,
  footer: 26,
  leftPanel: 300,
  rightPanel: 268,
  drawerPeek: 88,
  drawerOpen: 464,
};

describe("stageInsets", () => {
  it("com os painéis abertos, os lados são as larguras deles", () => {
    expect(stageInsets(SIZES, { drawerMode: false, panelsOpen: true, drawerOpen: false })).toEqual({
      top: 82,
      right: 268,
      bottom: 26,
      left: 300,
    });
  });

  it("escondidos, sobram só cabeçalho, aviso e rodapé", () => {
    expect(stageInsets(SIZES, { drawerMode: false, panelsOpen: false, drawerOpen: true })).toEqual({
      top: 82,
      right: 0,
      bottom: 26,
      left: 0,
    });
  });

  it("no celular, a gaveta cobre a base: recolhida, só a alça e as abas", () => {
    expect(stageInsets(SIZES, { drawerMode: true, panelsOpen: true, drawerOpen: false })).toEqual({
      top: 82,
      right: 0,
      bottom: 88 + 26,
      left: 0,
    });
  });

  it("no celular com a gaveta aberta, a base vai até o topo dela", () => {
    expect(stageInsets(SIZES, { drawerMode: true, panelsOpen: false, drawerOpen: true })).toEqual({
      top: 82,
      right: 0,
      bottom: 464 + 26,
      left: 0,
    });
  });

  it("sem aviso, o topo é só o cabeçalho", () => {
    expect(stageInsets({ ...SIZES, notice: 0 }, { drawerMode: false, panelsOpen: true, drawerOpen: false }).top).toBe(52);
  });
});

describe("freeArea", () => {
  it("é o retângulo entre as faixas, com o centro deslocado para o lado do painel menor", () => {
    const free = freeArea({ width: 1280, height: 800 }, { top: 52, right: 268, bottom: 26, left: 300 });
    expect(free.width).toBe(712);
    expect(free.height).toBe(722);
    expect(free.centerX).toBe(300 + 356);
    expect(free.centerY).toBe(52 + 361);
  });

  it("sem faixas, é o canvas inteiro", () => {
    expect(freeArea({ width: 900, height: 600 }, NO_INSETS)).toEqual({
      width: 900,
      height: 600,
      centerX: 450,
      centerY: 300,
    });
  });

  it("numa janela apertada, nunca fica menor que um quarto do canvas", () => {
    const free = freeArea({ width: 600, height: 400 }, { top: 300, right: 300, bottom: 200, left: 300 });
    expect(free.width).toBe(150);
    expect(free.height).toBe(100);
  });
});

describe("sameInsets", () => {
  it("compara os quatro lados", () => {
    expect(sameInsets(NO_INSETS, { top: 0, right: 0, bottom: 0, left: 0 })).toBe(true);
    expect(sameInsets(NO_INSETS, { top: 0, right: 0, bottom: 1, left: 0 })).toBe(false);
  });
});

describe("chromeFramed", () => {
  it("antes da primeira medida, a câmera ainda não pode enquadrar", () => {
    expect(chromeFramed(null, false)).toBe(false);
    expect(chromeFramed(null, true)).toBe(false);
  });

  it("no celular, a medida da gaveta não vale enquanto a hidratação ainda acha que é computador", () => {
    const drawerMeasure = { sizes: SIZES, drawerMode: true };
    // Na hidratação o estado começa como computador (o servidor não sabe a largura).
    expect(chromeFramed(drawerMeasure, false)).toBe(false);
    // Depois da hidratação, o estado vira gaveta e a mesma medida passa a valer.
    expect(chromeFramed(drawerMeasure, true)).toBe(true);
  });

  it("no computador, a medida vale logo, com o estado e o CSS no mesmo modo", () => {
    expect(chromeFramed({ sizes: SIZES, drawerMode: false }, false)).toBe(true);
    expect(chromeFramed({ sizes: SIZES, drawerMode: false }, true)).toBe(false);
  });
});
