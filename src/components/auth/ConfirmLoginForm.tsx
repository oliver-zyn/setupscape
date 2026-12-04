"use client";

import { useActionState, useEffect, useRef } from "react";
import { confirmLoginAction } from "@/app/entrar/actions";
import { INITIAL_CONFIRM_LOGIN_STATE } from "@/lib/auth/login-form";
import styles from "./AuthForm.module.css";
import { ExpiredLinkNotice } from "./ExpiredLinkNotice";

interface ConfirmLoginFormProps {
  token: string;
}

/**
 * O token só é consumido quando a pessoa clica: leitores de e-mail e
 * antivírus abrem links sozinhos (GET) e gastariam o token.
 */
export function ConfirmLoginForm({ token }: ConfirmLoginFormProps) {
  const [state, formAction, pending] = useActionState(
    confirmLoginAction,
    INITIAL_CONFIRM_LOGIN_STATE,
  );
  const noticeRef = useRef<HTMLDivElement>(null);
  const invalid = state.status === "invalid_token";

  // Tira o token da barra de endereço e do histórico ao abrir a página. O
  // campo oculto continua levando o token, e a server action é enviada para
  // a URL atual (/entrar/confirmar, que é a mesma página).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("token")) return;
    url.searchParams.delete("token");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    if (invalid) noticeRef.current?.focus();
  }, [invalid]);

  if (invalid) return <ExpiredLinkNotice ref={noticeRef} />;

  return (
    <>
      <p className={styles.lead}>Clique em Entrar para abrir sua sessão neste navegador.</p>
      <form action={formAction} className={styles.form}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" disabled={pending} className={styles.button}>
          {pending ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </>
  );
}
