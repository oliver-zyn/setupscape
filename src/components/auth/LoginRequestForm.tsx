"use client";

import { useActionState, useEffect, useRef } from "react";
import { requestLoginAction } from "@/app/entrar/actions";
import { Button } from "@/components/ui/Button";
import { EMAIL_MAX_LENGTH } from "@/lib/auth/email";
import { INITIAL_LOGIN_REQUEST_STATE, LOGIN_REQUEST_MESSAGES } from "@/lib/auth/login-form";
import styles from "./AuthForm.module.css";

interface LoginRequestFormProps {
  /** Caminho já validado para voltar depois do login. */
  returnTo: string | null;
}

export function LoginRequestForm({ returnTo }: LoginRequestFormProps) {
  const [state, formAction, pending] = useActionState(
    requestLoginAction,
    INITIAL_LOGIN_REQUEST_STATE,
  );
  const message = state.status === "idle" ? "" : LOGIN_REQUEST_MESSAGES[state.status];
  const inputRef = useRef<HTMLInputElement>(null);

  // E-mail recusado: o foco volta ao campo para corrigir. Depende de `state`
  // (um objeto novo a cada envio) para focar também numa segunda recusa.
  useEffect(() => {
    if (state.status === "invalid_email") inputRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} className={styles.form}>
      <label htmlFor="login-email" className={styles.label}>
        E-mail
      </label>
      <input
        ref={inputRef}
        id="login-email"
        name="email"
        type="email"
        required
        maxLength={EMAIL_MAX_LENGTH}
        autoComplete="email"
        defaultValue={state.email}
        aria-invalid={state.status === "invalid_email" || undefined}
        aria-describedby="login-message"
        className={styles.input}
      />
      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
      <Button type="submit" variant="primary" loading={pending} loadingText="Enviando...">
        Enviar link
      </Button>
      <p id="login-message" role="status" className={styles.message}>
        {message}
      </p>
    </form>
  );
}
