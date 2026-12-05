import { describe, expect, it, vi } from "vitest";
import {
  closeDialog,
  currentPath,
  dialogKeyAction,
  isBackdropClick,
  openDialog,
  opensInPlace,
  type LinkClick,
  type ModalDialog,
} from "./login-dialog";

/** Um `<dialog>` de mentira: `showModal` abre, `close` fecha, e cada chamada fica registrada. */
function fakeDialog(): ModalDialog & { calls: string[] } {
  const calls: string[] = [];
  let open = false;
  return {
    calls,
    get open() {
      return open;
    },
    showModal() {
      calls.push("showModal");
      open = true;
    },
    close() {
      calls.push("close");
      open = false;
    },
  };
}

function focusable(name: string, log: string[]) {
  return { name, focus: vi.fn(() => log.push(name)) };
}

const PLAIN_CLICK: LinkClick = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
};

describe("diálogo de login: abrir, fechar com Esc e devolver o foco", () => {
  it("o clique comum no Entrar abre como modal e põe o foco no campo; Esc fecha e o foco volta ao Entrar", () => {
    const dialog = fakeDialog();
    const focused: string[] = [];
    const trigger = focusable("Entrar", focused);
    const field = focusable("E-mail", focused);
    const close = focusable("Fechar", focused);
    const submit = focusable("Enviar link", focused);

    expect(opensInPlace(PLAIN_CLICK)).toBe(true);
    openDialog(dialog, field);
    expect(dialog.open).toBe(true);
    expect(focused).toEqual(["E-mail"]);

    const action = dialogKeyAction({ key: "Escape", shiftKey: false }, [close, field, submit], field);
    expect(action).toEqual({ type: "close" });
    closeDialog(dialog, trigger);
    expect(dialog.open).toBe(false);
    expect(dialog.calls).toEqual(["showModal", "close"]);
    expect(focused).toEqual(["E-mail", "Entrar"]);
  });

  it("abrir de novo com ele aberto não chama showModal outra vez (o navegador lançaria erro)", () => {
    const dialog = fakeDialog();
    openDialog(dialog, null);
    openDialog(dialog, null);
    expect(dialog.calls).toEqual(["showModal"]);
  });

  it("fechado por outro caminho (já fechado), só devolve o foco", () => {
    const dialog = fakeDialog();
    const focused: string[] = [];
    closeDialog(dialog, focusable("Entrar", focused));
    expect(dialog.calls).toEqual([]);
    expect(focused).toEqual(["Entrar"]);
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Shift", { shiftKey: true }],
    ["Alt", { altKey: true }],
    ["o botão do meio", { button: 1 }],
    ["um clique já tratado", { defaultPrevented: true }],
  ])("com %s, o link segue para /entrar (nova aba, nova janela)", (_, change) => {
    expect(opensInPlace({ ...PLAIN_CLICK, ...change })).toBe(false);
  });
});

describe("dialogKeyAction: o foco preso dentro", () => {
  const log: string[] = [];
  const close = focusable("Fechar", log);
  const field = focusable("E-mail", log);
  const submit = focusable("Enviar link", log);
  const items = [close, field, submit];

  it("Tab no último volta ao primeiro; Shift+Tab no primeiro vai ao último", () => {
    expect(dialogKeyAction({ key: "Tab", shiftKey: false }, items, submit)).toEqual({ type: "focus", target: close });
    expect(dialogKeyAction({ key: "Tab", shiftKey: true }, items, close)).toEqual({ type: "focus", target: submit });
  });

  it("no meio, o navegador cuida (nada a fazer)", () => {
    expect(dialogKeyAction({ key: "Tab", shiftKey: false }, items, close)).toBeNull();
    expect(dialogKeyAction({ key: "Tab", shiftKey: false }, items, field)).toBeNull();
    expect(dialogKeyAction({ key: "Tab", shiftKey: true }, items, submit)).toBeNull();
  });

  it("foco fora dos controles (no próprio diálogo, por exemplo): Tab vai ao primeiro, Shift+Tab ao último", () => {
    expect(dialogKeyAction({ key: "Tab", shiftKey: false }, items, null)).toEqual({ type: "focus", target: close });
    expect(dialogKeyAction({ key: "Tab", shiftKey: true }, items, null)).toEqual({ type: "focus", target: submit });
  });

  it("sem controles, nada a fazer; Esc fecha mesmo assim", () => {
    expect(dialogKeyAction({ key: "Tab", shiftKey: false }, [], null)).toBeNull();
    expect(dialogKeyAction({ key: "Escape", shiftKey: false }, [], null)).toEqual({ type: "close" });
  });

  it("as outras teclas (Enter, letras) seguem para o campo e os botões", () => {
    for (const key of ["Enter", " ", "a", "\\", "ArrowDown"]) {
      expect(dialogKeyAction({ key, shiftKey: false }, items, field), key).toBeNull();
    }
  });
});

describe("isBackdropClick: só o véu fecha", () => {
  const dialog = {};
  const field = {};

  it("toque que começou e terminou no véu (o próprio <dialog>) fecha", () => {
    expect(isBackdropClick({ target: dialog, currentTarget: dialog }, true)).toBe(true);
  });

  it("clique dentro (o alvo é um filho) não fecha", () => {
    expect(isBackdropClick({ target: field, currentTarget: dialog }, false)).toBe(false);
  });

  it("selecionar o texto do campo e soltar no véu não fecha", () => {
    expect(isBackdropClick({ target: dialog, currentTarget: dialog }, false)).toBe(false);
  });
});

describe("currentPath", () => {
  it.each([
    ["/", "", "/"],
    ["/s/abc", "", "/s/abc"],
    ["/", "base=Vitrine002", "/?base=Vitrine002"],
  ])("%s com a busca %j vira %s", (pathname, search, path) => {
    expect(currentPath(pathname, search)).toBe(path);
  });
});
