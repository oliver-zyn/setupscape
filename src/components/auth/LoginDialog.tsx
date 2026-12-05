"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useId, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { loginHref, sanitizeReturnTo } from "@/lib/auth/return-to";
import styles from "./AuthForm.module.css";
import {
  closeDialog,
  currentPath,
  dialogKeyAction,
  isBackdropClick,
  openDialog,
  opensInPlace,
} from "./login-dialog";
import { LoginIntro } from "./LoginIntro";
import { LoginRequestForm } from "./LoginRequestForm";

/** O campo que recebe o foco ao abrir. */
const EMAIL_FIELD = 'input[type="email"]';

/** O que recebe foco por Tab dentro do diálogo. */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), [tabindex]:not([tabindex="-1"])';

interface LoginDialogProps {
  /** Classe da navegação "Conta" (a mesma de quando há sessão). */
  navClassName?: string;
}

/**
 * "Entrar" do cabeçalho, sem sessão. É um link para `/entrar?voltar=<página
 * atual>` (funciona sem JavaScript, em nova aba e com o botão do meio); o
 * clique comum abre, sem navegar, o diálogo de login por cima da página
 * escurecida, com o mesmo retorno. Foco no campo ao abrir e preso dentro;
 * Esc, o "Fechar" e o clique no véu fecham e devolvem o foco ao "Entrar".
 */
export function LoginDialog({ navClassName }: LoginDialogProps) {
  const returnTo = useReturnTo();
  const titleId = useId();
  const leadId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const pressedOnBackdrop = useRef(false);

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (!opensInPlace(event) || dialogRef.current === null) return;
    event.preventDefault();
    openDialog(dialogRef.current, dialogRef.current.querySelector<HTMLInputElement>(EMAIL_FIELD));
  }

  function close() {
    if (dialogRef.current) closeDialog(dialogRef.current, triggerRef.current);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    // Os atalhos da página (como o `\` dos painéis) não valem com o diálogo aberto.
    event.stopPropagation();
    const focusables = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const action = dialogKeyAction(event, focusables, document.activeElement);
    if (action === null) return;
    event.preventDefault();
    if (action.type === "close") {
      close();
    } else {
      action.target.focus();
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDialogElement>) {
    pressedOnBackdrop.current = event.target === event.currentTarget;
  }

  function onClick(event: MouseEvent<HTMLDialogElement>) {
    if (isBackdropClick(event, pressedOnBackdrop.current)) close();
    pressedOnBackdrop.current = false;
  }

  return (
    <>
      <nav aria-label="Conta" className={navClassName}>
        <ButtonLink
          ref={triggerRef}
          href={loginHref(returnTo)}
          variant="ghost"
          aria-haspopup="dialog"
          onClick={open}
        >
          Entrar
        </ButtonLink>
      </nav>
      {/* Fechado por outro caminho (o voltar do Android), o foco também volta ao "Entrar". */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={leadId}
        className={`${styles.surface} ${styles.dialog}`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onClick={onClick}
        onClose={() => triggerRef.current?.focus()}
      >
        <div className={styles.sheet}>
          <LoginIntro
            level="h2"
            titleId={titleId}
            leadId={leadId}
            action={
              <Button
                variant="ghost"
                icon={<CloseIcon />}
                aria-label="Fechar"
                className={styles.close}
                onClick={close}
              />
            }
          />
          <LoginRequestForm returnTo={returnTo} />
        </div>
      </dialog>
    </>
  );
}

/** A página atual (caminho e busca), validada como retorno do login. */
function useReturnTo(): string | null {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return sanitizeReturnTo(currentPath(pathname, search));
}

function CloseIcon() {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
