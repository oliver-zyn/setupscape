import { HeaderBar } from "@/components/ui/HeaderBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/** Cabeçalho das telas sem palco: o nome do site e o botão de tema. */
export function SiteHeader() {
  return (
    <HeaderBar>
      <ThemeToggle />
    </HeaderBar>
  );
}
