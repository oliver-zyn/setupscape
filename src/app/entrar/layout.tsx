import { HeaderBar } from "@/components/ui/HeaderBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/* O cabeçalho das telas de entrar fica no fluxo e sem a conta: o "Entrar" abriria o login que já está na tela. */
export default function LoginLayout({ children }: LayoutProps<"/entrar">) {
  return (
    <>
      <HeaderBar>
        <ThemeToggle />
      </HeaderBar>
      {children}
    </>
  );
}
