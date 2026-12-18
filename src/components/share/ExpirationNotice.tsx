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

/** none: este navegador não salvou o setup (ou ele tem dono); login: salvou, sem sessão; button: com sessão. */
export type ClaimMode = "none" | "login" | "button";

interface ExpirationNoticeProps {
  /** O que vem depois de "Este link expira em" (`expirationLabel`); null se o setup tem dono. */
  expiresLabel: string | null;
  claimMode: ClaimMode;
  /** /entrar com volta para este setup. */
  loginHref: string;
  /** `claimSetupAction` já ligada ao slug. */
  claimAction: () => Promise<ClaimSetupState>;
}

/** "Este link expira em …" e o caminho para guardar o setup numa conta; fica montada depois de guardar. */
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
    <div className={styles.expiration}>
      {expiresLabel !== null && (
        <div className={styles.expirationLine}>
          <span>Este link expira em {expiresLabel}.</span>
          {claimMode === "login" && (
            <Link href={loginHref} className={styles.expirationLink}>
              Entre para guardar
              <span className="visually-hidden"> este setup na sua conta</span>
            </Link>
          )}
          {claimMode === "button" && (
            <form action={dispatch}>
              <Button
                type="submit"
                variant="secondary"
                size="compact"
                loading={pending}
                loadingText="Guardando…"
              >
                Guardar na minha conta
              </Button>
            </form>
          )}
        </div>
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
