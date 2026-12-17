import { describe, expect, it } from "vitest";
import {
  isBackslashShortcut,
  isDialogActive,
  isTextEntry,
  keyBelongsElsewhere,
  type ShortcutEvent,
  type ShortcutTarget,
} from "./shortcuts";

function keydown(overrides: Partial<ShortcutEvent> = {}): ShortcutEvent {
  return {
    key: "\\",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    defaultPrevented: false,
    target: { tagName: "BODY" },
    ...overrides,
  };
}

describe("atalho \\", () => {
  it("a barra invertida sozinha vale", () => {
    expect(isBackslashShortcut(keydown())).toBe(true);
    expect(isBackslashShortcut(keydown({ target: null }))).toBe(true);
    expect(isBackslashShortcut(keydown({ target: { tagName: "BUTTON" } }))).toBe(true);
  });

  it("outras teclas não", () => {
    for (const key of ["/", "|", "Backslash", "b", "Enter"]) {
      expect(isBackslashShortcut(keydown({ key })), key).toBe(false);
    }
  });

  it("com Ctrl, Cmd ou Alt fica para o navegador e o sistema", () => {
    expect(isBackslashShortcut(keydown({ ctrlKey: true }))).toBe(false);
    expect(isBackslashShortcut(keydown({ metaKey: true }))).toBe(false);
    expect(isBackslashShortcut(keydown({ altKey: true }))).toBe(false);
  });

  it("evento já tratado não troca", () => {
    expect(isBackslashShortcut(keydown({ defaultPrevented: true }))).toBe(false);
  });

  it("num campo de texto a tecla escreve, não troca", () => {
    for (const target of [
      { tagName: "INPUT", type: "text" },
      { tagName: "INPUT", type: "search" },
      { tagName: "INPUT", type: "email" },
      { tagName: "input" },
      { tagName: "TEXTAREA" },
      { tagName: "SELECT" },
      { tagName: "DIV", isContentEditable: true },
    ]) {
      expect(isTextEntry(target), JSON.stringify(target)).toBe(true);
      expect(isBackslashShortcut(keydown({ target })), JSON.stringify(target)).toBe(false);
    }
  });

  it("em rádio, caixa de seleção e botão de formulário o atalho vale", () => {
    for (const type of ["radio", "checkbox", "submit", "button", "RANGE"]) {
      const target = { tagName: "INPUT", type };
      expect(isTextEntry(target), type).toBe(false);
      expect(isBackslashShortcut(keydown({ target })), type).toBe(true);
    }
  });
});

/**
 * Um elemento de mentira: `closest` acha um diálogo se ele estiver entre os
 * ancestrais dados, e o documento diz se há um `<dialog>` modal aberto.
 */
function elementIn(options: { ancestors?: string[]; modalOpen?: boolean; tagName?: string }): ShortcutTarget {
  const ancestors = options.ancestors ?? [];
  return {
    tagName: options.tagName ?? "BUTTON",
    closest: (selectors: string) =>
      selectors === 'dialog, [role="dialog"]' && ancestors.some((tag) => tag === "dialog" || tag === "role=dialog")
        ? {}
        : null,
    ownerDocument: {
      querySelector: (selectors: string) => (selectors === "dialog:modal" && options.modalOpen ? {} : null),
    },
  };
}

describe("atalhos com um diálogo aberto", () => {
  it("com o foco num diálogo (o login ou o popover de salvar), a tecla é dele", () => {
    for (const ancestor of ["dialog", "role=dialog"]) {
      const target = elementIn({ ancestors: [ancestor] });
      expect(isDialogActive(target), ancestor).toBe(true);
      expect(keyBelongsElsewhere(target), ancestor).toBe(true);
      expect(isBackslashShortcut(keydown({ target })), ancestor).toBe(false);
    }
  });

  it("com um diálogo modal aberto e o foco no body, a página por trás também não reage", () => {
    const body = elementIn({ tagName: "BODY", modalOpen: true });
    expect(isDialogActive(body)).toBe(true);
    expect(isBackslashShortcut(keydown({ target: body }))).toBe(false);
  });

  it("sem diálogo, o atalho vale", () => {
    const target = elementIn({ ancestors: ["main", "aside"] });
    expect(isDialogActive(target)).toBe(false);
    expect(keyBelongsElsewhere(target)).toBe(false);
    expect(isBackslashShortcut(keydown({ target }))).toBe(true);
    expect(isDialogActive(null)).toBe(false);
  });

  it("um campo de texto fora de diálogo continua sendo da escrita", () => {
    expect(keyBelongsElsewhere({ tagName: "INPUT", type: "search" })).toBe(true);
  });
});
