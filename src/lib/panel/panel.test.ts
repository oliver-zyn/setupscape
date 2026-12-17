import { describe, expect, it } from "vitest";
import { SceneEditError } from "@/lib/scene/edit";
import type { SceneItem } from "@/lib/scene/schema";
import { categoryName, SLOT_CATEGORY } from "./categories";
import { colorInputValue, defaultItemColor, normalizeHexColor } from "./colors";
import { editErrorMessage } from "./errors";
import { extraBlockedReason, extraHiddenNotice, placeText } from "./extras";

describe("categoria de cada slot", () => {
  it("cada slot de item único põe uma categoria; no PC, o gabinete", () => {
    expect(SLOT_CATEGORY).toEqual({
      pc: "pc_case",
      monitor: "monitor",
      teclado: "keyboard",
      mouse: "mouse",
      tapete: "deskmat",
      cadeira: "chair",
    });
  });

  it("o nome da categoria no meio da frase começa em minúscula", () => {
    expect(categoryName("gpu")).toBe("placa de vídeo");
    expect(categoryName("deskmat")).toBe("mousepad ou desk mat");
  });
});

describe("motivos dos extras que não cabem", () => {
  it("diz por que a superfície não aceita mais um extra", () => {
    expect(extraBlockedReason("prateleira", "cheia")).toBe("A prateleira está cheia.");
    expect(extraBlockedReason("chao", "cheia")).toBe("O chão está cheio.");
    expect(extraBlockedReason("mesa", "sem_espaco")).toBe("Sem espaço na mesa.");
    expect(extraBlockedReason("prateleira", "sem_prateleira")).toBe("Ponha a prateleira em Decoração.");
    expect(extraBlockedReason("prateleira", "grande")).toBe("Grande demais para a prateleira.");
    expect(extraBlockedReason("mesa", "limite")).toBe("A cena já tem 12 decorações: tire uma antes de pôr outra.");
  });

  it("o aviso do extra guardado que não aparece diz qual e por quê", () => {
    expect(extraHiddenNotice("Luminária articulada preta", "mesa", "sem_espaco", true)).toBe(
      '"Luminária articulada preta" continua no setup, mas não aparece na cena: sem espaço na mesa. Escolha outro lugar em "Onde fica" ou tire outra decoração.',
    );
    // Sem outra superfície para escolher (o pôster), só o motivo.
    expect(extraHiddenNotice("Pôster A3 com moldura preta", "parede", "cheia", false)).toBe(
      '"Pôster A3 com moldura preta" continua no setup, mas não aparece na cena: a parede está cheia.',
    );
    // Outro lugar não resolve: sem a dica.
    expect(extraHiddenNotice("Webcam preta", "mesa", "sem_monitor", true)).toBe(
      '"Webcam preta" continua no setup, mas não aparece na cena: escolha um monitor primeiro.',
    );
  });

  it("onde o extra pode ficar, numa frase curta", () => {
    expect(placeText(["mesa", "prateleira"])).toBe("Mesa ou prateleira");
    expect(placeText(["chao", "mesa", "prateleira"])).toBe("Chão, mesa ou prateleira");
    expect(placeText(["parede"])).toBe("Parede");
  });
});

describe("cores", () => {
  it("normaliza para #rrggbb minúsculo e recusa o resto", () => {
    expect(normalizeHexColor("#ABC")).toBe("#aabbcc");
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");
    expect(normalizeHexColor("#AbCdEf")).toBe("#abcdef");
    expect(normalizeHexColor("\t#123456\n")).toBe("#123456");
  });

  it("recusa formatos inválidos", () => {
    const invalid = ["", " ", "#", "#ab", "#abcd", "#1234567", "#ggg", "#gggggg", "# abc"];
    for (const value of [...invalid, "0xabcdef", "rgb(0,0,0)"]) {
      expect(normalizeHexColor(value), JSON.stringify(value)).toBeNull();
    }
  });

  it("o resultado sempre passa no formato que a cena guarda", () => {
    for (const value of ["#ABC", "#abcdef", " #FfFfFf "]) {
      expect(normalizeHexColor(value)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("campo de cor: escolhida inválida cai na original; original curta é expandida", () => {
    expect(colorInputValue("#FFF", "#1e1f24")).toBe("#ffffff");
    expect(colorInputValue("vermelho", "#1E1F24")).toBe("#1e1f24");
    expect(colorInputValue(null, "#ABC")).toBe("#aabbcc");
    expect(colorInputValue("", "")).toBe("#8a8d93");
    expect(colorInputValue(null, "invalida")).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("cor sem escolha: a padrão da peça; no extra, a da variante", () => {
    const items: [SceneItem, string][] = [
      [{ slot: "pc", tamanho: "medio" }, "#1e1f24"],
      [{ slot: "teclado", formato: "full" }, "#1e1f24"],
      [{ slot: "extra", tipo: "planta", variante: "cacto" }, "#e8735c"],
      [{ slot: "extra", tipo: "luminaria", variante: "cogumelo" }, "#f1f1f1"],
    ];
    for (const [item, color] of items) expect(defaultItemColor(item), JSON.stringify(item)).toBe(color);
  });
});

describe("mensagens de erro", () => {
  it("SceneEditError vira mensagem amigável; outro erro segue adiante", () => {
    expect(editErrorMessage(new SceneEditError("ponha um teclado antes do formato"))).toBe(
      "Ponha um teclado antes do formato.",
    );
    const bug = new TypeError("bug");
    expect(() => editErrorMessage(bug)).toThrow(bug);
  });

  it("editErrorMessage: maiúscula, um ponto só, sem espaços nas pontas", () => {
    expect(editErrorMessage(new SceneEditError("já tem 3 extras."))).toBe("Já tem 3 extras.");
    expect(editErrorMessage(new SceneEditError("  sem gabinete  "))).toBe("Sem gabinete.");
  });

  it("editErrorMessage: qualquer outro valor lançado segue adiante sem mudar", () => {
    const error = new Error("falha");
    expect(() => editErrorMessage(error)).toThrow(error);
    expect(() => editErrorMessage("texto")).toThrow("texto");
  });
});
