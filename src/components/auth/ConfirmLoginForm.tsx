"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { confirmLoginAction } from "@/app/entrar/actions";
import { INITIAL_CONFIRM_LOGIN_STATE } from "@/lib/auth/login-form";
import styles from "./AuthForm.module.css";
import { ExpiredLinkNotice } from "./ExpiredLinkNotice";

interface ConfirmLoginFormProps {
  token: string;
  /** Já mascarado no servidor (veja maskEmail): o e-mail inteiro não vem para cá. */
  maskedEmail: string;
}

/**
 * O token só é consumido quando a pessoa clica: leitores de e-mail e
 * antivírus abrem links sozinhos (GET) e gastariam o token. O e-mail
 * mascarado mostra em qual conta o link entra, para quem recebeu o link de
 * outra pessoa não entrar na conta dela sem perceber.
 */
export function ConfirmLoginForm({ token, maskedEmail }: ConfirmLoginFormProps) {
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
      <p className={styles.lead}>
        Você vai entrar como <strong>{maskedEmail}</strong> neste navegador.
      </p>
      <p className={styles.message}>
        Não é o seu e-mail? Não clique em Entrar: <Link href="/entrar">peça um link para o seu</Link>.
      </p>
      <form action={formAction} className={styles.form}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" disabled={pending} className={styles.button}>
          {pending ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </>
  );
}
