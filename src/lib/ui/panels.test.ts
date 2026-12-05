import { describe, expect, it } from "vitest";
import {
  DEFAULT_PANELS_STATE,
  PANELS_COOKIE_MAX_AGE_SECONDS,
  PANELS_COOKIE_NAME,
  drawerHandleLabel,
  isDialogActive,
  isPanelsShortcut,
  isTextEntry,
  keyBelongsElsewhere,
  panelsCookie,
  panelsStateOf,
  panelsToggleLabel,
  parsePanelsState,
  type ShortcutEvent,
  type ShortcutTarget,
} from "./panels";

describe("parsePanelsState", () => {
  it("aceita os dois estados", () => {
    expect(parsePanelsState("abertos")).toBe("abertos");
    expect(parsePanelsState("escondidos")).toBe("escondidos");
  });

  it("sem cookie, os painéis aparecem", () => {
    expect(DEFAULT_PANELS_STATE).toBe("abertos");
    expect(parsePanelsState(undefined)).toBe("abertos");
    expect(parsePanelsState(null)).toBe("abertos");
    expect(parsePanelsState("")).toBe("abertos");
  });

  it("valor estranho vale como o padrão", () => {
    for (const value of ["fechados", "ESCONDIDOS", " escondidos", "escondidos; Path=/", "toString"]) {
      expect(parsePanelsState(value), value).toBe("abertos");
    }
  });
});

describe("panelsCookie", () => {
  it("grava o estado por um ano no site inteiro", () => {
    expect(PANELS_COOKIE_MAX_AGE_SECONDS).toBe(31_536_000);
    expect(panelsCookie("escondidos", { secure: false })).toBe(
      `${PANELS_COOKIE_NAME}=escondidos; Path=/; Max-Age=31536000; SameSite=Lax`,
    );
  });

  it("marca Secure em HTTPS", () => {
    expect(panelsCookie("abertos", { secure: true })).toBe(
      "setupscape_paineis=abertos; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
    );
  });

  it("o valor gravado é lido de volta", () => {
    for (const open of [true, false]) {
      const line = panelsCookie(panelsStateOf(open), { secure: false });
      const value = line.split(";")[0]?.split("=")[1];
      expect(parsePanelsState(value)).toBe(panelsStateOf(open));
    }
  });
});

describe("rótulos", () => {
  it("o botão de menu diz o que o clique faz", () => {
    expect(panelsToggleLabel(true)).toBe("Esconder painéis");
    expect(panelsToggleLabel(false)).toBe("Mostrar painéis");
  });

  it("a alça da gaveta também", () => {
    expect(drawerHandleLabel(true)).toBe("Recolher painel");
    expect(drawerHandleLabel(false)).toBe("Abrir painel");
  });
});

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
  it("a barra invertida sozinha mostra ou esconde", () => {
    expect(isPanelsShortcut(keydown())).toBe(true);
    expect(isPanelsShortcut(keydown({ target: null }))).toBe(true);
    expect(isPanelsShortcut(keydown({ target: { tagName: "BUTTON" } }))).toBe(true);
  });

  it("outras teclas não", () => {
    for (const key of ["/", "|", "Backslash", "b", "Enter"]) {
      expect(isPanelsShortcut(keydown({ key })), key).toBe(false);
    }
  });

  it("com Ctrl, Cmd ou Alt fica para o navegador e o sistema", () => {
    expect(isPanelsShortcut(keydown({ ctrlKey: true }))).toBe(false);
    expect(isPanelsShortcut(keydown({ metaKey: true }))).toBe(false);
    expect(isPanelsShortcut(keydown({ altKey: true }))).toBe(false);
  });

  it("evento já tratado não troca", () => {
    expect(isPanelsShortcut(keydown({ defaultPrevented: true }))).toBe(false);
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
      expect(isPanelsShortcut(keydown({ target })), JSON.stringify(target)).toBe(false);
    }
  });

  it("em rádio, caixa de seleção e botão de formulário o atalho vale", () => {
    for (const type of ["radio", "checkbox", "submit", "button", "RANGE"]) {
      const target = { tagName: "INPUT", type };
      expect(isTextEntry(target), type).toBe(false);
      expect(isPanelsShortcut(keydown({ target })), type).toBe(true);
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
      expect(isPanelsShortcut(keydown({ target })), ancestor).toBe(false);
    }
  });

  it("com um diálogo modal aberto e o foco no body, a página por trás também não reage", () => {
    const body = elementIn({ tagName: "BODY", modalOpen: true });
    expect(isDialogActive(body)).toBe(true);
    expect(isPanelsShortcut(keydown({ target: body }))).toBe(false);
  });

  it("sem diálogo, o atalho vale", () => {
    const target = elementIn({ ancestors: ["main", "aside"] });
    expect(isDialogActive(target)).toBe(false);
    expect(keyBelongsElsewhere(target)).toBe(false);
    expect(isPanelsShortcut(keydown({ target }))).toBe(true);
    expect(isDialogActive(null)).toBe(false);
  });

  it("um campo de texto fora de diálogo continua sendo da escrita", () => {
    expect(keyBelongsElsewhere({ tagName: "INPUT", type: "search" })).toBe(true);
  });
});
