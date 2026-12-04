import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_STATUS_ID, ThemeToggle } from "./ThemeToggle";

/**
 * O clique do botão, com `document` e `window` de mentira: qual tema vai
 * para o <html>, qual linha vai para o `document.cookie` e o que a região
 * de anúncio passa a dizer.
 */
function browser(options: {
  chosen?: string;
  systemDark: boolean;
  protocol?: "http:" | "https:";
}) {
  const dataset: Record<string, string> = {};
  if (options.chosen !== undefined) dataset.theme = options.chosen;
  const cookies: string[] = [];
  const status = { textContent: "" };
  const document = {
    documentElement: { dataset },
    getElementById: (id: string) => (id === THEME_STATUS_ID ? status : null),
    get cookie() {
      return "";
    },
    set cookie(line: string) {
      cookies.push(line);
    },
  };
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", {
    location: { protocol: options.protocol ?? "http:" },
    matchMedia: (query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" && options.systemDark,
    }),
  });
  return { dataset, cookies, status };
}

/** O botão é o primeiro filho; o segundo é a região de anúncio. */
function click() {
  const onClick = ThemeToggle().props.children[0].props.onClick as () => void;
  onClick();
}

const COOKIE = "Path=/; Max-Age=31536000; SameSite=Lax";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ThemeToggle: clique", () => {
  it("sem escolha e sistema escuro: vai para o claro", () => {
    const page = browser({ systemDark: true });
    click();
    expect(page.dataset.theme).toBe("claro");
    expect(page.cookies).toEqual([`setupscape_tema=claro; ${COOKIE}`]);
  });

  it("sem escolha e sistema claro: vai para o escuro", () => {
    const page = browser({ systemDark: false });
    click();
    expect(page.dataset.theme).toBe("escuro");
    expect(page.cookies).toEqual([`setupscape_tema=escuro; ${COOKIE}`]);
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
    expect(page.cookies).toEqual([
      `setupscape_tema=escuro; ${COOKIE}`,
      `setupscape_tema=claro; ${COOKIE}`,
    ]);
  });

  it("anuncia o tema que entrou, a cada clique", () => {
    const page = browser({ systemDark: false });
    expect(page.status.textContent).toBe("");
    click();
    expect(page.status.textContent).toBe("Tema escuro ativado");
    click();
    expect(page.status.textContent).toBe("Tema claro ativado");
  });

  it("Secure só quando a página está em HTTPS", () => {
    const http = browser({ systemDark: false, protocol: "http:" });
    click();
    expect(http.cookies[0]).not.toContain("Secure");

    const https = browser({ systemDark: false, protocol: "https:" });
    click();
    expect(https.cookies).toEqual([`setupscape_tema=escuro; ${COOKIE}; Secure`]);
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
