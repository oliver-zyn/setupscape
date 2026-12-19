import { describe, expect, it } from "vitest";
import {
  THEME_SCRIPT,
  THEME_STORAGE_KEY,
  oppositeTheme,
  parseTheme,
  resolveTheme,
  themeAnnouncement,
} from "@/lib/theme/theme";

describe("parseTheme", () => {
  it("aceita os dois temas", () => {
    expect(parseTheme("claro")).toBe("claro");
    expect(parseTheme("escuro")).toBe("escuro");
  });

  it("sem escolha guardada, não escolhe tema (segue o sistema)", () => {
    expect(parseTheme(undefined)).toBeNull();
    expect(parseTheme(null)).toBeNull();
    expect(parseTheme("")).toBeNull();
  });

  it("ignora valores inválidos", () => {
    expect(parseTheme("dark")).toBeNull();
    expect(parseTheme("ESCURO")).toBeNull();
    expect(parseTheme(" claro")).toBeNull();
    expect(parseTheme("claro; Path=/")).toBeNull();
    expect(parseTheme("toString")).toBeNull();
  });
});

describe("resolveTheme", () => {
  it("a escolha salva vale mais que o sistema", () => {
    expect(resolveTheme("claro", true)).toBe("claro");
    expect(resolveTheme("escuro", false)).toBe("escuro");
  });

  it("sem escolha, segue o sistema", () => {
    expect(resolveTheme(null, true)).toBe("escuro");
    expect(resolveTheme(null, false)).toBe("claro");
  });
});

describe("oppositeTheme", () => {
  it("troca um tema pelo outro", () => {
    expect(oppositeTheme("claro")).toBe("escuro");
    expect(oppositeTheme("escuro")).toBe("claro");
  });
});

describe("themeAnnouncement", () => {
  it("anuncia o tema que acabou de entrar", () => {
    expect(themeAnnouncement("escuro")).toBe("Tema escuro ativado");
    expect(themeAnnouncement("claro")).toBe("Tema claro ativado");
  });
});

/** Roda o script do <head> com o `localStorage` e o `document` dados; devolve o `data-theme` que ficou. */
function runThemeScript(storage: { getItem(key: string): string | null }): string | undefined {
  const dataset: Record<string, string> = {};
  const run = new Function("localStorage", "document", THEME_SCRIPT) as (storage: unknown, document: unknown) => void;
  run(storage, { documentElement: { dataset } });
  return dataset.theme;
}

describe("THEME_SCRIPT", () => {
  it.each(["claro", "escuro"])("tema %s guardado: vai para o <html>", (theme) => {
    expect(runThemeScript({ getItem: (key) => (key === THEME_STORAGE_KEY ? theme : null) })).toBe(theme);
  });

  it.each([null, "", "dark", "ESCURO", " claro", "claro,escuro", "toString", "<script>"])(
    "valor %j: nada no <html>, o CSS segue o sistema",
    (value) => {
      expect(runThemeScript({ getItem: () => value })).toBeUndefined();
    },
  );

  it("localStorage bloqueado (navegação privada, cookies de terceiros): não lança", () => {
    const blocked = {
      getItem(): string | null {
        throw new DOMException("bloqueado", "SecurityError");
      },
    };
    expect(() => runThemeScript(blocked)).not.toThrow();
    expect(runThemeScript(blocked)).toBeUndefined();
  });

  it("é um script curto, sem nada que feche a tag antes da hora", () => {
    expect(THEME_SCRIPT.length).toBeLessThan(300);
    expect(THEME_SCRIPT).not.toMatch(/<\/script/i);
  });
});
