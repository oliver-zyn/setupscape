import { HeaderBar } from "@/components/ui/HeaderBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { AccountNav } from "./AccountNav";

/** Cabeçalho das telas sem palco: o nome do site, o botão de tema e a conta. */
export function SiteHeader() {
  return (
    <HeaderBar>
      <ThemeToggle />
      <AccountNav />
    </HeaderBar>
  );
}
