import { describe, expect, it } from "vitest";
import {
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_COOKIE_NAME,
  oppositeTheme,
  parseTheme,
  resolveTheme,
  themeAnnouncement,
  themeCookie,
} from "@/lib/theme/theme";

describe("parseTheme", () => {
  it("aceita os dois temas", () => {
    expect(parseTheme("claro")).toBe("claro");
    expect(parseTheme("escuro")).toBe("escuro");
  });

  it("sem cookie, não escolhe tema (segue o sistema)", () => {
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

describe("themeCookie", () => {
  it("grava o tema por um ano no site inteiro", () => {
    expect(THEME_COOKIE_MAX_AGE_SECONDS).toBe(31_536_000);
    expect(themeCookie("escuro", { secure: false })).toBe(
      `${THEME_COOKIE_NAME}=escuro; Path=/; Max-Age=31536000; SameSite=Lax`,
    );
  });

  it("marca Secure em HTTPS", () => {
    expect(themeCookie("claro", { secure: true })).toBe(
      "setupscape_tema=claro; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
    );
  });

  it("o valor gravado é lido de volta", () => {
    const value = themeCookie("escuro", { secure: false }).split(";")[0]?.split("=")[1];
    expect(parseTheme(value)).toBe("escuro");
  });
});
