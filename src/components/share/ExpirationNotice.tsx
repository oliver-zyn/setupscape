"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import {
  CLAIM_SETUP_MESSAGES,
  INITIAL_CLAIM_SETUP_STATE,
  type ClaimSetupState,
} from "@/lib/setups/save-form";
import styles from "./share.module.css";

/**
 * none: este navegador não salvou o setup (ou ele já tem dono).
 * login: salvou, mas está sem sessão. button: salvou e tem sessão.
 */
export type ClaimMode = "none" | "login" | "button";

interface ExpirationNoticeProps {
  /**
   * O que vem depois de "Este link expira em", feito no servidor (veja
   * `expirationLabel`); null se o setup tem dono.
   */
  expiresLabel: string | null;
  claimMode: ClaimMode;
  /** /entrar com volta para este setup. */
  loginHref: string;
  /** `claimSetupAction` já ligada ao slug. */
  claimAction: () => Promise<ClaimSetupState>;
}

/**
 * "Este link expira em …" e o caminho para guardar o setup numa conta. Fica
 * montado depois do "Guardar na minha conta": a página volta sem a data de
 * expiração e a mensagem de sucesso continua aqui.
 */
export function ExpirationNotice({
  expiresLabel,
  claimMode,
  loginHref,
  claimAction,
}: ExpirationNoticeProps) {
  const [state, dispatch, pending] = useActionState(claimAction, INITIAL_CLAIM_SETUP_STATE);
  if (expiresLabel === null && state.status === "idle") return null;
  const message = state.status === "idle" ? "" : CLAIM_SETUP_MESSAGES[state.status];
  const success = state.status === "claimed";

  return (
    <div className={styles.card}>
      {expiresLabel !== null && (
        <p className={styles.expires}>Este link expira em {expiresLabel}.</p>
      )}
      {expiresLabel !== null && claimMode === "login" && (
        <p>
          <Link href={loginHref}>Entre para guardar este setup na sua conta</Link>
          <span className={styles.hint}> (com conta, o link não expira).</span>
        </p>
      )}
      {expiresLabel !== null && claimMode === "button" && (
        <form action={dispatch}>
          <Button type="submit" variant="secondary" loading={pending} loadingText="Guardando…">
            Guardar na minha conta
          </Button>
        </form>
      )}
      <p className={styles.success} role="status">
        {success ? message : ""}
      </p>
      <p className={styles.error} role="alert">
        {success ? "" : message}
      </p>
    </div>
  );
}
