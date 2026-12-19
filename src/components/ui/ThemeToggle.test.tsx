import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_STORAGE_KEY } from "@/lib/theme/theme";
import { THEME_STATUS_ID, ThemeToggle } from "./ThemeToggle";

/**
 * O clique do botão, com `document` e `window` de mentira: qual tema vai para o <html>, o que fica guardado no
 * `localStorage` e o que a região de anúncio passa a dizer.
 */
function browser(options: { chosen?: string; systemDark: boolean; storageBlocked?: boolean }) {
  const dataset: Record<string, string> = {};
  if (options.chosen !== undefined) dataset.theme = options.chosen;
  const saved: string[] = [];
  const status = { textContent: "" };
  vi.stubGlobal("document", {
    documentElement: { dataset },
    getElementById: (id: string) => (id === THEME_STATUS_ID ? status : null),
    get cookie() {
      return "";
    },
    set cookie(line: string) {
      throw new Error(`o tema não usa cookie: ${line}`);
    },
  });
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" && options.systemDark,
    }),
    localStorage: {
      setItem(key: string, value: string) {
        if (options.storageBlocked) throw new DOMException("cota", "QuotaExceededError");
        if (key === THEME_STORAGE_KEY) saved.push(value);
      },
    },
  });
  return { dataset, saved, status };
}

/** O botão é o primeiro filho; o segundo é a região de anúncio. */
function click() {
  const onClick = ThemeToggle().props.children[0].props.onClick as () => void;
  onClick();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ThemeToggle: clique", () => {
  it("sem escolha e sistema escuro: vai para o claro", () => {
    const page = browser({ systemDark: true });
    click();
    expect(page.dataset.theme).toBe("claro");
    expect(page.saved).toEqual(["claro"]);
  });

  it("sem escolha e sistema claro: vai para o escuro", () => {
    const page = browser({ systemDark: false });
    click();
    expect(page.dataset.theme).toBe("escuro");
    expect(page.saved).toEqual(["escuro"]);
  });

  it("a escolha salva vale mais que o sistema", () => {
    const escolhidoEscuro = browser({ chosen: "escuro", systemDark: false });
    click();
    expect(escolhidoEscuro.dataset.theme).toBe("claro");

    const escolhidoClaro = browser({ chosen: "claro", systemDark: true });
    click();
    expect(escolhidoClaro.dataset.theme).toBe("escuro");
  });

  it("atributo inválido no <html> conta como sem escolha", () => {
    const page = browser({ chosen: "dark", systemDark: true });
    click();
    expect(page.dataset.theme).toBe("claro");
  });

  it("dois cliques voltam ao tema de antes, gravando as duas escolhas", () => {
    const page = browser({ chosen: "claro", systemDark: false });
    click();
    click();
    expect(page.dataset.theme).toBe("claro");
    expect(page.saved).toEqual(["escuro", "claro"]);
  });

  it("anuncia o tema que entrou, a cada clique", () => {
    const page = browser({ systemDark: false });
    expect(page.status.textContent).toBe("");
    click();
    expect(page.status.textContent).toBe("Tema escuro ativado");
    click();
    expect(page.status.textContent).toBe("Tema claro ativado");
  });

  it("sem como guardar, o tema troca do mesmo jeito", () => {
    const page = browser({ systemDark: false, storageBlocked: true });
    expect(click).not.toThrow();
    expect(page.dataset.theme).toBe("escuro");
    expect(page.status.textContent).toBe("Tema escuro ativado");
  });
});

describe("ThemeToggle: HTML do servidor", () => {
  const markup = renderToStaticMarkup(<ThemeToggle />);

  it("é um botão comum, sem aria-label que esconderia o nome de cada tema", () => {
    expect(markup).toMatch(/^<button type="button"/);
    expect(markup).not.toContain("aria-label");
  });

  it("a região de anúncio sai vazia: nada é anunciado na carga", () => {
    expect(markup).toContain(
      `<span id="${THEME_STATUS_ID}" role="status" aria-live="polite" class="`,
    );
    expect(markup).toMatch(/aria-live="polite"[^>]*><\/span>$/);
  });

  it("traz o nome dos dois temas (o CSS mostra um) e esconde os ícones", () => {
    expect(markup).toContain("Ativar tema escuro");
    expect(markup).toContain("Ativar tema claro");
    expect(markup.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(2);
  });
});
