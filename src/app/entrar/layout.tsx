import { HeaderBar } from "@/components/ui/HeaderBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/*
 * As telas de entrar têm o cabeçalho no fluxo da página; o editor (`/`)
 * monta o dele por cima do palco. O cabeçalho fica sem a conta: aqui
 * o "Entrar" abriria o mesmo login que já está na tela.
 */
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
