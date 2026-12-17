import { describe, expect, it } from "vitest";
import { editorInsets, editorLayoutChange, type EditorChrome, type EditorLayout } from "./editor-insets";

const chrome: EditorChrome = { header: 52, notice: 30, cardRight: 356, bottom: 120, sheet: 400 };
const desk: EditorLayout = { sheetMode: false, groupOpen: false, viewMode: false };
const phone: EditorLayout = { sheetMode: true, groupOpen: false, viewMode: false };

describe("editorInsets", () => {
  it("no computador, o cartão aberto tira a esquerda; a doca e a barra, a base", () => {
    expect(editorInsets(chrome, desk)).toEqual({ top: 82, right: 0, bottom: 120, left: 0 });
    expect(editorInsets(chrome, { ...desk, groupOpen: true })).toEqual({ top: 82, right: 0, bottom: 120, left: 356 });
  });

  it("no celular, a folha aberta soma à base e nada sai dos lados", () => {
    expect(editorInsets(chrome, phone)).toEqual({ top: 82, right: 0, bottom: 120, left: 0 });
    expect(editorInsets(chrome, { ...phone, groupOpen: true })).toEqual({ top: 82, right: 0, bottom: 520, left: 0 });
  });

  it("no modo de visualização, o palco inteiro, com ou sem grupo aberto", () => {
    for (const layout of [desk, phone]) {
      expect(editorInsets(chrome, { ...layout, groupOpen: true, viewMode: true })).toEqual({
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      });
    }
  });
});

describe("editorLayoutChange", () => {
  it("abrir e fechar o grupo movem a câmera", () => {
    expect(editorLayoutChange(desk, { ...desk, groupOpen: true })).toBe("abriu");
    expect(editorLayoutChange({ ...desk, groupOpen: true }, desk)).toBe("fechou");
    expect(editorLayoutChange(phone, { ...phone, groupOpen: true })).toBe("abriu");
  });

  it("entrar no modo de visualização esconde tudo; sair mostra de volta", () => {
    const open = { ...desk, groupOpen: true };
    expect(editorLayoutChange(open, { ...open, viewMode: true })).toBe("fechou");
    expect(editorLayoutChange({ ...open, viewMode: true }, open)).toBe("abriu");
  });

  it("sem troca, trocando de grupo ou de modo de janela, a câmera vai direto", () => {
    expect(editorLayoutChange(desk, desk)).toBeNull();
    expect(editorLayoutChange({ ...desk, groupOpen: true }, { ...desk, groupOpen: true })).toBeNull();
    expect(editorLayoutChange(desk, { ...phone, groupOpen: true })).toBeNull();
    // Escondido pelo modo de visualização, abrir ou fechar o grupo não mexe nas faixas.
    expect(editorLayoutChange({ ...desk, viewMode: true }, { ...desk, viewMode: true, groupOpen: true })).toBeNull();
  });
});
