import Link from "next/link";
import type { ComponentProps, ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import styles from "./Button.module.css";

/**
 * primary: a ação principal da tela, no ciano da marca e com brilho (uma por tela).
 * secondary: as outras ações, na tinta forte do acento. ghost: as discretas,
 * sem fundo (Entrar, Remover, Cancelar, os ícones do cabeçalho).
 */
export type ButtonVariant = "primary" | "secondary" | "ghost";

/** compact: na altura das pílulas (`--control-height-s`), para ações miúdas. */
export type ButtonSize = "normal" | "compact";

interface ButtonLook {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

interface ButtonClassOptions extends ButtonLook {
  /** Só o ícone: quadrado, sem recheio. */
  iconOnly?: boolean;
  className?: string;
}

/**
 * As classes do botão. Quem não pode usar o `Button` (o de tema, cujo nome
 * vem do CSS) põe o mesmo visual no próprio elemento com elas.
 */
export function buttonClassName({
  variant = "secondary",
  size = "normal",
  iconOnly = false,
  className,
}: ButtonClassOptions = {}): string {
  return [
    styles.button,
    styles[variant],
    size === "compact" ? styles.compact : null,
    iconOnly ? styles.iconOnly : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Texto visível (com ou sem ícone), ou só o ícone: aí o nome vem do `aria-label`. */
type ButtonContent =
  | { children: ReactNode; icon?: ReactNode }
  | { children?: never; icon: ReactNode; "aria-label": string };

export type ButtonProps = Omit<ComponentPropsWithRef<"button">, "children"> &
  ButtonLook &
  ButtonContent & {
    /**
     * Ocupado (enviando, gerando): o texto troca por `loadingText`, o botão
     * ganha `aria-busy` e não aceita outro clique, mas continua focável.
     */
    loading?: boolean;
    loadingText?: ReactNode;
  };

/** O clique durante o "ocupado" não envia o formulário de novo nem chega a quem usa. */
function ignoreClick(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

/**
 * O botão do site. `type` é "button" por padrão (só envia formulário quando
 * pedido). Desabilitado: `disabled`, ou `aria-disabled` quando o foco precisa
 * ficar nele (aí quem usa ignora o clique).
 */
export function Button({
  variant,
  size,
  icon,
  children,
  loading = false,
  loadingText,
  className,
  type = "button",
  onClick,
  "aria-label": ariaLabel,
  "aria-disabled": ariaDisabled,
  ...rest
}: ButtonProps) {
  const iconOnly = children === undefined;
  if (iconOnly && !ariaLabel?.trim()) {
    throw new Error("Botão só com ícone precisa de aria-label.");
  }
  return (
    <button
      type={type}
      className={buttonClassName({ variant, size, iconOnly, className })}
      aria-label={ariaLabel}
      aria-disabled={loading || ariaDisabled}
      aria-busy={loading || undefined}
      onClick={loading ? ignoreClick : onClick}
      {...rest}
    >
      <ButtonIcon icon={icon} />
      {loading && loadingText !== undefined ? loadingText : children}
    </button>
  );
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "children"> &
  ButtonLook & { children: ReactNode; icon?: ReactNode };

/** Um link (`Link` do Next) com a cara do botão: "Montar o meu", "Entrar". */
export function ButtonLink({ variant, size, icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClassName({ variant, size, className })} {...rest}>
      <ButtonIcon icon={icon} />
      {children}
    </Link>
  );
}

function ButtonIcon({ icon }: { icon: ReactNode }) {
  if (icon === undefined || icon === null) return null;
  return (
    <span className={styles.icon} aria-hidden="true">
      {icon}
    </span>
  );
}
