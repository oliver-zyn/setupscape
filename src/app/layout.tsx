import type { Metadata } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { SiteHeader } from "@/components/auth/SiteHeader";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { appUrlForMetadata } from "@/lib/auth/app-url";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { THEME_COOKIE_NAME, parseTheme } from "@/lib/theme/theme";

/*
 * Fontes locais (OFL 1.1, licenças ao lado dos arquivos), variáveis em peso e
 * largura. O `font-stretch` em faixa liga o eixo de largura, que os tokens
 * `--stretch-*` do `globals.css` usam. Só a Archivo vai no preload: a mono
 * aparece em pouco texto (números e medidas) e pode chegar depois.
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

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Tema escolhido no botão do cabeçalho; sem escolha, o CSS segue o sistema.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE_NAME)?.value);

  return (
    <html
      lang="pt-BR"
      className={`${archivo.variable} ${martianMono.variable}`}
      data-theme={theme ?? undefined}
    >
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
