import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RETURN_TO_PARAM } from "@/lib/auth/return-to";
import { LoginDialog } from "./LoginDialog";
import { LOGIN_LEAD, LOGIN_TITLE } from "./LoginIntro";

/** A página onde o cabeçalho está. */
const location = vi.hoisted(() => ({ pathname: "/", search: "" }));

vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));

afterEach(() => {
  location.pathname = "/";
  location.search = "";
});

/** O HTML do servidor: o que aparece antes do JavaScript (e sem ele). */
function render(pathname: string, search = ""): string {
  location.pathname = pathname;
  location.search = search;
  return renderToStaticMarkup(<LoginDialog navClassName="conta" />);
}

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
}

/** A tag de abertura do primeiro elemento que casa com o padrão. */
function openingTag(html: string, pattern: RegExp): string {
  const tag = new RegExp(`<[a-z0-9]+\\b[^>]*${pattern.source}[^>]*>`).exec(html)?.[0];
  if (tag === undefined) throw new Error(`nenhuma tag com ${pattern.source}`);
  return tag;
}

describe("LoginDialog: o Entrar do cabeçalho", () => {
  it.each([
    ["no editor", "/", "", "/"],
    ["no editor com base", "/", "base=Vitrine002", "/?base=Vitrine002"],
    ["no link do setup", "/s/Vitrine002", "", "/s/Vitrine002"],
  ])("%s, é um link para /entrar que volta para a página atual", (_, pathname, search, returnTo) => {
    const html = render(pathname, search);
    const link = openingTag(html, /href="\/entrar/);
    expect(link).toMatch(/^<a\b/);
    const href = attribute(link, "href")?.replaceAll("&amp;", "&") ?? "";
    expect(new URL(href, "http://site.test").searchParams.get(RETURN_TO_PARAM)).toBe(returnTo);
    expect(attribute(link, "aria-haspopup")).toBe("dialog");
    expect(html).toMatch(/<nav aria-label="Conta" class="conta"><a\b[^>]*>Entrar<\/a><\/nav>/);
    // O formulário do diálogo pede o link com o mesmo retorno.
    expect(html).toContain(`<input type="hidden" name="returnTo" value="${returnTo.replaceAll("&", "&amp;")}"/>`);
  });

  it("retorno que não vale (a própria /entrar): link simples, sem retorno no formulário", () => {
    const html = render("/entrar/confirmar");
    expect(attribute(openingTag(html, /href="\/entrar/), "href")).toBe("/entrar");
    expect(html).not.toContain('name="returnTo"');
  });

  it("o diálogo vem fechado, fora da navegação, com nome e descrição", () => {
    const html = render("/");
    const dialog = openingTag(html, /aria-labelledby/);
    expect(dialog).toMatch(/^<dialog\b/);
    expect(dialog).not.toMatch(/\sopen[\s=>]/);
    expect(html.indexOf("</nav>")).toBeLessThan(html.indexOf("<dialog"));

    const title = openingTag(html, new RegExp(`id="${attribute(dialog, "aria-labelledby")}"`));
    expect(title).toMatch(/^<h2\b/);
    expect(html).toContain(`${title}${LOGIN_TITLE}</h2>`);
    const lead = openingTag(html, new RegExp(`id="${attribute(dialog, "aria-describedby")}"`));
    expect(html).toContain(`${lead}${LOGIN_LEAD}</p>`);
  });

  it("dentro: Fechar, o campo de e-mail com rótulo, o botão principal e a região de estado vazia", () => {
    const html = render("/");
    const inside = html.slice(html.indexOf("<dialog"));
    expect(inside).toMatch(/<button type="button"[^>]*aria-label="Fechar"/);
    const field = openingTag(inside, /type="email"/);
    expect(inside).toContain(`<label for="${attribute(field, "id")}"`);
    expect(attribute(field, "autoComplete") ?? attribute(field, "autocomplete")).toBe("email");
    expect(field).toContain('required=""');
    expect(inside).toMatch(/<button type="submit"[^>]*>Enviar link<\/button>/);
    expect(inside).toContain('<div role="status"');
    expect(inside).toMatch(/<div role="status"[^>]*><\/div>/);
  });
});
