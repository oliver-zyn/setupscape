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
      bottom: 0,
      left: 300,
    });
  });

  it("escondidos, sobram só cabeçalho e aviso", () => {
    expect(stageInsets(SIZES, { drawerMode: false, panelsOpen: false, drawerOpen: true })).toEqual({
      top: 82,
      right: 0,
      bottom: 0,
      left: 0,
    });
  });

  it("no celular, a gaveta cobre a base: recolhida, só a alça e as abas", () => {
    expect(stageInsets(SIZES, { drawerMode: true, panelsOpen: true, drawerOpen: false })).toEqual({
      top: 82,
      right: 0,
      bottom: 88,
      left: 0,
    });
  });

  it("no celular com a gaveta aberta, a base vai até o topo dela", () => {
    expect(stageInsets(SIZES, { drawerMode: true, panelsOpen: false, drawerOpen: true })).toEqual({
      top: 82,
      right: 0,
      bottom: 464,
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

  it("com o seletor aberto em 1280, sobram 372 px entre a coluna e o painel da cena", () => {
    const free = freeArea({ width: 1280, height: 800 }, { top: 52, right: 268, bottom: 26, left: 640 });
    expect(free.width).toBe(372);
    expect(free.centerX).toBe(640 + 186);
  });

  it("estreito demais, cresce por baixo da faixa mais larga e fica encostado na mais estreita", () => {
    // 1100 px com o seletor: sobrariam 192 px; o mínimo é um quarto (275 px), rente ao painel da cena.
    const narrow = freeArea({ width: 1100, height: 800 }, { top: 52, right: 268, bottom: 26, left: 640 });
    expect(narrow.width).toBe(275);
    expect(narrow.centerX).toBe(1100 - 268 - 275 / 2);
    // 900 px: a coluna e o painel da cena se encostam; o setup fica no quarto rente ao painel.
    const none = freeArea({ width: 900, height: 600 }, { top: 52, right: 268, bottom: 44, left: 640 });
    expect(none.width).toBe(225);
    expect(none.centerX).toBe(900 - 268 - 225 / 2);
    // A faixa de baixo mais larga (uma gaveta alta): cresce para baixo, rente ao topo.
    const tall = freeArea({ width: 400, height: 600 }, { top: 50, right: 0, bottom: 500, left: 0 });
    expect(tall.height).toBe(150);
    expect(tall.centerY).toBe(50 + 75);
  });

  it("estreito demais, nunca sai do canvas", () => {
    const free = freeArea({ width: 400, height: 400 }, { top: 0, right: 0, bottom: 0, left: 390 });
    expect(free.centerX).toBe(400 - 50);
    const other = freeArea({ width: 400, height: 400 }, { top: 0, right: 390, bottom: 0, left: 0 });
    expect(other.centerX).toBe(50);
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
