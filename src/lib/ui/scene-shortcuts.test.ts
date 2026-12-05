import { describe, expect, it } from "vitest";
import {
  LIGHTING_SHORTCUT,
  VIEW_SHORTCUT,
  nextOption,
  sceneShortcutOf,
  type SceneShortcutEvent,
} from "./scene-shortcuts";

function keydown(overrides: Partial<SceneShortcutEvent> = {}): SceneShortcutEvent {
  return {
    key: "v",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    target: { tagName: "BODY" },
    ...overrides,
  };
}

describe("atalhos da cena", () => {
  it("as letras do aria-keyshortcuts são V e L", () => {
    expect(VIEW_SHORTCUT).toBe("V");
    expect(LIGHTING_SHORTCUT).toBe("L");
  });

  it("V alterna a vista e L, a luz, também com o Caps Lock ligado", () => {
    expect(sceneShortcutOf(keydown({ key: "v" }))).toBe("vista");
    expect(sceneShortcutOf(keydown({ key: "V" }))).toBe("vista");
    expect(sceneShortcutOf(keydown({ key: "l" }))).toBe("luz");
    expect(sceneShortcutOf(keydown({ key: "L" }))).toBe("luz");
  });

  it("valem com o foco num botão, num rádio ou em lugar nenhum", () => {
    for (const target of [null, { tagName: "BUTTON" }, { tagName: "INPUT", type: "radio" }]) {
      expect(sceneShortcutOf(keydown({ target })), JSON.stringify(target)).toBe("vista");
    }
  });

  it("outras teclas não são atalho da cena", () => {
    for (const key of ["\\", "b", "Enter", " ", "ArrowRight", "KeyV", "Dead"]) {
      expect(sceneShortcutOf(keydown({ key })), key).toBeNull();
    }
  });

  it("com Shift, Ctrl, Cmd ou Alt a tecla é de outro atalho", () => {
    for (const modifier of ["shiftKey", "ctrlKey", "metaKey", "altKey"] as const) {
      expect(sceneShortcutOf(keydown({ key: "l", [modifier]: true })), modifier).toBeNull();
    }
  });

  it("tecla segurada não fica alternando, e evento já tratado não troca", () => {
    expect(sceneShortcutOf(keydown({ repeat: true }))).toBeNull();
    expect(sceneShortcutOf(keydown({ defaultPrevented: true }))).toBeNull();
  });

  it("com um diálogo aberto (foco nele ou no body, com o modal aberto), a letra é dele", () => {
    const inDialog = { tagName: "BUTTON", closest: () => ({}) };
    const bodyUnderModal = {
      tagName: "BODY",
      closest: () => null,
      ownerDocument: { querySelector: (selectors: string) => (selectors === "dialog:modal" ? {} : null) },
    };
    for (const target of [inDialog, bodyUnderModal]) {
      expect(sceneShortcutOf(keydown({ key: "v", target })), target.tagName).toBeNull();
      expect(sceneShortcutOf(keydown({ key: "l", target })), target.tagName).toBeNull();
    }
    const bodyAlone = { ...bodyUnderModal, ownerDocument: { querySelector: () => null } };
    expect(sceneShortcutOf(keydown({ key: "l", target: bodyAlone }))).toBe("luz");
  });

  it("num campo de texto a letra escreve", () => {
    for (const target of [
      { tagName: "INPUT", type: "text" },
      { tagName: "INPUT", type: "search" },
      { tagName: "INPUT", type: "email" },
      { tagName: "TEXTAREA" },
      { tagName: "DIV", isContentEditable: true },
    ]) {
      expect(sceneShortcutOf(keydown({ target })), JSON.stringify(target)).toBeNull();
      expect(sceneShortcutOf(keydown({ key: "L", target })), JSON.stringify(target)).toBeNull();
    }
  });
});

describe("nextOption", () => {
  it("duas opções se alternam", () => {
    expect(nextOption(["frontal", "tres_quartos"], "frontal")).toBe("tres_quartos");
    expect(nextOption(["frontal", "tres_quartos"], "tres_quartos")).toBe("frontal");
    expect(nextOption(["day", "night"], "night")).toBe("day");
  });

  it("depois da última volta à primeira; valor fora da lista vai para a primeira", () => {
    expect(nextOption(["a", "b", "c"], "c")).toBe("a");
    expect(nextOption(["a", "b", "c"], "z")).toBe("a");
  });
});
