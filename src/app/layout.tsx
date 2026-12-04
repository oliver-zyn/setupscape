import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/auth/SiteHeader";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { appUrlForMetadata } from "@/lib/auth/app-url";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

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
    <html lang="pt-BR">
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
