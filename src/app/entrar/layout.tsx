import { SiteHeader } from "@/components/auth/SiteHeader";
import { SiteFooter } from "@/components/ui/SiteFooter";

/*
 * As telas de entrar têm o cabeçalho e o rodapé no fluxo da página; o editor
 * (`/`) monta os dele por cima do palco.
 */
export default function LoginLayout({ children }: LayoutProps<"/entrar">) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
