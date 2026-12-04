import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RootLayout from "./layout";

/** Cookies da requisição que o `cookies()` do Next devolve no teste. */
const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
  }),
}));

// Cabeçalho e rodapé têm testes próprios; aqui só importa o <html>.
vi.mock("@/components/auth/SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("@/components/ui/SiteFooter", () => ({ SiteFooter: () => null }));

/** A tag de abertura do <html> que o servidor manda. */
async function htmlTag(): Promise<string> {
  const tree = await RootLayout({
    children: <main />,
    params: Promise.resolve({}),
  } as LayoutProps<"/">);
  return /<html[^>]*>/.exec(renderToStaticMarkup(tree))?.[0] ?? "";
}

beforeEach(() => {
  jar.clear();
});

describe("RootLayout e o cookie de tema", () => {
  it.each(["claro", "escuro"])("cookie %s: o <html> já sai com o tema", async (theme) => {
    jar.set("setupscape_tema", theme);
    expect(await htmlTag()).toBe(`<html lang="pt-BR" data-theme="${theme}">`);
  });

  it("sem cookie: nenhum atributo, o CSS segue o sistema", async () => {
    expect(await htmlTag()).toBe('<html lang="pt-BR">');
  });

  it.each(["", "dark", "light", "Escuro", " claro", "escuro;", "claro,escuro", "toString"])(
    "cookie inválido %j: nenhum atributo",
    async (value) => {
      jar.set("setupscape_tema", value);
      expect(await htmlTag()).toBe('<html lang="pt-BR">');
    },
  );

  it("só o cookie com o nome exato vale", async () => {
    jar.set("tema", "escuro");
    jar.set("setupscape_tema_", "escuro");
    jar.set("Setupscape_tema", "escuro");
    expect(await htmlTag()).toBe('<html lang="pt-BR">');
  });

  it("outros cookies (como a sessão) não mexem no tema", async () => {
    jar.set("setupscape_sessao", "abc");
    jar.set("setupscape_tema", "escuro");
    expect(await htmlTag()).toBe('<html lang="pt-BR" data-theme="escuro">');
  });
});
