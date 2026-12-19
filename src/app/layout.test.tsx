import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { THEME_SCRIPT } from "@/lib/theme/theme";
import RootLayout from "./layout";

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

/** O HTML que o servidor manda, sem o conteúdo da página. */
function layoutMarkup(): string {
  return renderToStaticMarkup(RootLayout({ children: <main />, params: Promise.resolve({}) } as LayoutProps<"/">));
}

describe("RootLayout e o tema", () => {
  it("o <html> sai sem tema: o servidor não sabe a escolha, que fica no navegador", () => {
    expect(/<html[^>]*>/.exec(layoutMarkup())?.[0]).toBe(`<html lang="pt-BR" ${FONTS}>`);
  });

  it("o script do tema é o primeiro do <head>, antes de qualquer pintura", () => {
    const head = /<head>(.*?)<\/head>/.exec(layoutMarkup())?.[1] ?? "";
    expect(head.startsWith(`<script>${THEME_SCRIPT}</script>`)).toBe(true);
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
