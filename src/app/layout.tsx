import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { appUrlForMetadata } from "@/lib/app-url";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme/theme";

/*
 * Fontes locais (OFL 1.1), variáveis em peso e largura; o `font-stretch` em faixa liga o eixo de largura dos
 * tokens `--stretch-*`. Só a Archivo vai no preload: a mono aparece em pouco texto.
 */
const archivo = localFont({
  src: "./fonts/archivo-latin-wdth-wght.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-archivo",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
  // Antes destas, a Arial com as medidas da Archivo, para o texto não pular.
  fallback: ["system-ui", "Segoe UI", "Roboto", "Helvetica Neue", "sans-serif"],
});

const martianMono = localFont({
  src: "./fonts/martian-mono-latin-wdth-wght.woff2",
  weight: "100 800",
  display: "swap",
  variable: "--font-martian",
  declarations: [{ prop: "font-stretch", value: "75% 112.5%" }],
  preload: false,
  // Sem a Arial ajustada: no lugar de uma mono, ela desalinharia os números.
  adjustFontFallback: false,
  fallback: ["ui-monospace", "Cascadia Mono", "Menlo", "Consolas", "monospace"],
});

/** Base dos endereços absolutos (og:url, og:image) de todas as páginas. */
const appUrl = appUrlForMetadata(process.env);

export const metadata: Metadata = {
  ...(appUrl === null ? {} : { metadataBase: new URL(appUrl) }),
  title: {
    default: SITE_NAME,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // O script do <head> põe o tema escolhido no <html> antes da hidratação: o atributo não vem do servidor.
    <html lang="pt-BR" className={`${archivo.variable} ${martianMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* O cabeçalho fica em cada tela: no editor, por cima do palco. */}
      <body>{children}</body>
    </html>
  );
}
