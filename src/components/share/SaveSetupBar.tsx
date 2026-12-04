"use client";

import { useActionState, useId, useState } from "react";
import { saveSetupAction } from "@/app/s/actions";
import {
  INITIAL_SAVE_SETUP_STATE,
  SAVE_SETUP_MESSAGES,
  SCENE_FIELD,
  fitsInSceneLimit,
  type SaveSetupStatus,
} from "@/lib/setups/save-form";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";
import styles from "./share.module.css";

interface SaveSetupBarProps {
  /** Com sessão o setup fica na conta; sem sessão, o link expira em 7 dias. */
  signedIn: boolean;
}

/**
 * "Salvar e compartilhar": manda a cena do store em JSON e, se der certo, a
 * action leva para o link público. Sem peças, o botão fica desativado e o
 * texto ao lado diz por quê. Cena grande demais nem sai do navegador.
 */
export function SaveSetupBar({ signedIn }: SaveSetupBarProps) {
  const store = useSceneStoreApi();
  const empty = useSceneStore((state) => state.scene.itens.length === 0);
  const [state, dispatch, pending] = useActionState(saveSetupAction, INITIAL_SAVE_SETUP_STATE);
  const [clientStatus, setClientStatus] = useState<SaveSetupStatus>("idle");
  const hintId = useId();
  const status = clientStatus === "idle" ? state.status : clientStatus;

  /** A cena entra na hora do envio: sempre a versão atual do store. */
  function submit(formData: FormData) {
    const json = JSON.stringify(store.getState().scene);
    if (!fitsInSceneLimit(json)) {
      setClientStatus("too_large");
      return;
    }
    setClientStatus("idle");
    formData.set(SCENE_FIELD, json);
    dispatch(formData);
  }

  return (
    <form action={submit} className={styles.saveBar}>
      <button
        type="submit"
        className={styles.primaryButton}
        disabled={empty || pending}
        aria-describedby={hintId}
      >
        {pending ? "Salvando…" : "Salvar e compartilhar"}
      </button>
      <div className={styles.saveText}>
        <p id={hintId} className={styles.hint}>
          {saveHint(empty, signedIn)}
        </p>
        <p className={styles.error} role="alert">
          {status === "idle" ? "" : SAVE_SETUP_MESSAGES[status]}
        </p>
      </div>
    </form>
  );
}

function saveHint(empty: boolean, signedIn: boolean): string {
  if (empty) return "Escolha pelo menos uma peça para salvar.";
  if (signedIn) return "O link fica salvo na sua conta.";
  return "Sem conta, o link expira em 7 dias. Depois de salvar, dá para guardá-lo numa conta.";
}
