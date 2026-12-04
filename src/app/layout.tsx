import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { SiteHeader } from "@/components/auth/SiteHeader";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { appUrlForMetadata } from "@/lib/auth/app-url";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { THEME_COOKIE_NAME, parseTheme } from "@/lib/theme/theme";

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
    <html lang="pt-BR" data-theme={theme ?? undefined}>
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
