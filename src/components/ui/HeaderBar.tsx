import type { ReactNode, Ref } from "react";
import styles from "./HeaderBar.module.css";
import { Wordmark } from "./Wordmark";

interface HeaderBarProps {
  /** Antes do nome do site: o botão de menu do editor. */
  start?: ReactNode;
  /** À direita: tema, conta e, no editor, o "Salvar e compartilhar". */
  children: ReactNode;
  /** Posição dada por quem usa (no editor, por cima do palco). */
  className?: string;
  /** Escondido por quem usa (o modo de visualização do editor): fora do foco e do leitor de tela. */
  inert?: boolean;
  ref?: Ref<HTMLElement>;
}

/**
 * Cabeçalho fino de todas as telas: sem fundo próprio, só uma faixa do
 * `--color-stage-fade` para o transparente, com o texto na parte opaca. No
 * editor ele fica por cima do palco; nas outras telas, no fluxo da página.
 */
export function HeaderBar({ start, children, className, inert, ref }: HeaderBarProps) {
  return (
    <header
      ref={ref}
      inert={inert}
      className={[styles.header, start ? styles.withStart : null, className].filter(Boolean).join(" ")}
    >
      <div className={styles.start}>
        {start}
        <Wordmark />
      </div>
      <div className={styles.tools}>{children}</div>
    </header>
  );
}
