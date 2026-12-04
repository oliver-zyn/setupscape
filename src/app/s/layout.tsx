import { SiteHeader } from "@/components/auth/SiteHeader";
import { SiteFooter } from "@/components/ui/SiteFooter";

/*
 * O link público tem o cabeçalho e o rodapé no fluxo da página; o editor
 * (`/`) monta os dele por cima do palco.
 */
export default function SharedSetupLayout({ children }: LayoutProps<"/s">) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
