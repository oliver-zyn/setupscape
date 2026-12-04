import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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

interface FontOptions {
  src: string;
  variable: string;
  declarations?: { prop: string; value: string }[];
  /** Sem a opção, o `next/font` faz o preload. */
  preload?: boolean;
}

/** O que o layout pediu ao `next/font/local`, na ordem. */
const fontCalls = vi.hoisted(() => [] as FontOptions[]);

/*
 * O `next/font/local` só funciona dentro do compilador do Next; aqui cada
 * fonte vira a classe com o nome da variável dela.
 */
vi.mock("next/font/local", () => ({
  default: (options: FontOptions) => {
    fontCalls.push(options);
    return { variable: `fonte${options.variable}` };
  },
}));

/** As classes das fontes no <html>, que definem `--font-archivo` e `--font-martian`. */
const FONTS = 'class="fonte--font-archivo fonte--font-martian"';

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
    expect(await htmlTag()).toBe(`<html lang="pt-BR" ${FONTS} data-theme="${theme}">`);
  });

  it("sem cookie: nenhum atributo, o CSS segue o sistema", async () => {
    expect(await htmlTag()).toBe(`<html lang="pt-BR" ${FONTS}>`);
  });

  it.each(["", "dark", "light", "Escuro", " claro", "escuro;", "claro,escuro", "toString"])(
    "cookie inválido %j: nenhum atributo",
    async (value) => {
      jar.set("setupscape_tema", value);
      expect(await htmlTag()).toBe(`<html lang="pt-BR" ${FONTS}>`);
    },
  );

  it("só o cookie com o nome exato vale", async () => {
    jar.set("tema", "escuro");
    jar.set("setupscape_tema_", "escuro");
    jar.set("Setupscape_tema", "escuro");
    expect(await htmlTag()).toBe(`<html lang="pt-BR" ${FONTS}>`);
  });

  it("outros cookies (como a sessão) não mexem no tema", async () => {
    jar.set("setupscape_sessao", "abc");
    jar.set("setupscape_tema", "escuro");
    expect(await htmlTag()).toBe(`<html lang="pt-BR" ${FONTS} data-theme="escuro">`);
  });
});

const FONTS_DIR = fileURLToPath(new URL("./fonts/", import.meta.url));
const GLOBALS = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");

/** Faixa de `font-stretch` declarada para a fonte, em porcentagem. */
function stretchRange(font: FontOptions | undefined): number[] {
  const value = font?.declarations?.find(({ prop }) => prop === "font-stretch")?.value ?? "";
  return [...value.matchAll(/([\d.]+)%/g)].map(([, percent]) => Number(percent));
}

describe("RootLayout e as fontes locais", () => {
  it("toda fonte pedida é um woff2 da pasta de fontes, com a licença OFL ao lado", () => {
    expect(fontCalls.map(({ variable }) => variable)).toEqual(["--font-archivo", "--font-martian"]);
    const licenses = readdirSync(FONTS_DIR).filter((name) => /^LICENSE-.+\.txt$/.test(name));
    for (const { src } of fontCalls) {
      const file = fileURLToPath(new URL(src, import.meta.url));
      expect(path.dirname(file) + path.sep, src).toBe(FONTS_DIR);
      expect(existsSync(file), src).toBe(true);
      expect(readFileSync(file).subarray(0, 4).toString("latin1"), src).toBe("wOF2");
      // LICENSE-archivo.txt vale para archivo-*.woff2, e assim por diante.
      const license = licenses.find((name) =>
        path.basename(file).startsWith(`${name.slice("LICENSE-".length, -".txt".length)}-`),
      );
      expect(license, src).toBeDefined();
      expect(readFileSync(path.join(FONTS_DIR, license ?? ""), "utf8")).toContain(
        "SIL Open Font License, Version 1.1",
      );
    }
  });

  it("cada fonte declara a faixa de largura do arquivo, e só a Archivo vai no preload", () => {
    const font = (variable: string) => fontCalls.find((call) => call.variable === variable);
    expect(stretchRange(font("--font-archivo"))).toEqual([62, 125]);
    expect(stretchRange(font("--font-martian"))).toEqual([75, 112.5]);
    expect(font("--font-archivo")?.preload ?? true).toBe(true);
    expect(font("--font-martian")?.preload).toBe(false);
  });

  it("as larguras --stretch-* do globals.css cabem na faixa de largura da Archivo", () => {
    const [min, max] = stretchRange(fontCalls.find(({ variable }) => variable === "--font-archivo"));
    expect(min).toBeDefined();
    expect(max).toBeDefined();
    const stretches = [...GLOBALS.matchAll(/(--stretch-[\w-]+):\s*([\d.]+)%;/g)];
    expect(stretches.map(([, name]) => name)).toEqual([
      "--stretch-expanded",
      "--stretch-wide",
      "--stretch-normal",
      "--stretch-condensed",
    ]);
    for (const [, name, percent] of stretches) {
      expect(Number(percent), name).toBeGreaterThanOrEqual(min ?? Infinity);
      expect(Number(percent), name).toBeLessThanOrEqual(max ?? -Infinity);
    }
  });
});
