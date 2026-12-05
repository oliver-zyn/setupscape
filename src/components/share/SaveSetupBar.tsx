"use client";

import { useActionState, useId, useState } from "react";
import { saveSetupAction } from "@/app/s/actions";
import {
  INITIAL_SAVE_SETUP_STATE,
  SAVE_SETUP_MESSAGES,
  SCENE_FIELD,
  TITLE_FIELD,
  fitsInSceneLimit,
  readSaveTitle,
  type SaveSetupState,
  type SaveSetupStatus,
} from "@/lib/setups/save-form";
import { Button } from "@/components/ui/Button";
import { SETUP_IMAGE_FIELD } from "@/lib/setups/setup-image";
import { SETUP_TITLE_MAX_LENGTH } from "@/lib/setups/title";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";
import { captureSceneImage } from "./scene-image";
import { useOptionalShareCard } from "./ShareCardProvider";
import styles from "./share.module.css";

interface SaveSetupBarProps {
  /** Com sessão o setup fica na conta; sem sessão, o link expira em 7 dias. */
  signedIn: boolean;
}

const TITLE_ERRORS: readonly SaveSetupStatus[] = ["title_too_long", "title_invalid"];

/**
 * O formulário do "Salvar e compartilhar" (no popover do cabeçalho): manda a
 * cena do store em JSON e o título opcional e, se der certo, a action leva
 * para o link público. Sem peças, o botão fica desativado e o texto acima diz
 * por quê. Cena grande demais ou título fora da regra nem saem do navegador
 * (a action confere de novo). Junto vai a imagem da cena para a prévia do
 * link, quando dá para capturar; sem ela, o setup é salvo do mesmo jeito.
 */
export function SaveSetupBar({ signedIn }: SaveSetupBarProps) {
  const store = useSceneStoreApi();
  const capture = useOptionalShareCard();
  const empty = useSceneStore((state) => state.scene.itens.length === 0);
  const [state, dispatch, pending] = useActionState(saveSetupAction, INITIAL_SAVE_SETUP_STATE);
  const [clientStatus, setClientStatus] = useState<SaveSetupStatus>("idle");
  // Resposta do servidor que a pessoa já corrigiu editando o título: deixa de aparecer.
  const [dismissedState, setDismissedState] = useState<SaveSetupState | null>(null);
  // Controlado: o React limpa campos não controlados depois da action, e um erro apagaria o título.
  const [title, setTitle] = useState("");
  const hintId = useId();
  const titleId = useId();
  const titleHintId = useId();
  const errorId = useId();
  const serverStatus = state === dismissedState ? "idle" : state.status;
  const status = clientStatus === "idle" ? serverStatus : clientStatus;
  const titleError = TITLE_ERRORS.includes(status);

  function editTitle(value: string) {
    setTitle(value);
    if (!titleError) return;
    setClientStatus("idle");
    setDismissedState(state);
  }

  /** A cena entra na hora do envio: sempre a versão atual do store. */
  function submit(formData: FormData) {
    const parsedTitle = readSaveTitle(title);
    if (!parsedTitle.ok) {
      setClientStatus(parsedTitle.status);
      return;
    }
    const json = JSON.stringify(store.getState().scene);
    if (!fitsInSceneLimit(json)) {
      setClientStatus("too_large");
      return;
    }
    setClientStatus("idle");
    formData.set(TITLE_FIELD, parsedTitle.titulo ?? "");
    formData.set(SCENE_FIELD, json);
    const image = capture?.snapshot ? captureSceneImage(capture.snapshot) : null;
    if (image) formData.set(SETUP_IMAGE_FIELD, image, "cena.jpg");
    else formData.delete(SETUP_IMAGE_FIELD);
    dispatch(formData);
  }

  return (
    <form action={submit} className={styles.saveBar}>
      <div className={styles.titleField}>
        <label htmlFor={titleId} className={styles.titleLabel}>
          Título (opcional)
        </label>
        <input
          id={titleId}
          name={TITLE_FIELD}
          type="text"
          className={styles.titleInput}
          value={title}
          onChange={(event) => editTitle(event.target.value)}
          placeholder="Ex.: Meu canto de jogo"
          autoComplete="off"
          enterKeyHint="send"
          aria-invalid={titleError || undefined}
          aria-describedby={titleError ? `${titleHintId} ${errorId}` : titleHintId}
        />
        {/* Sem maxLength: ele conta unidades UTF-16 e cortaria emoji em silêncio; quem barra é readSaveTitle. */}
        <p id={titleHintId} className={styles.hint}>
          Até {SETUP_TITLE_MAX_LENGTH} caracteres.
        </p>
      </div>
      <p id={hintId} className={styles.hint}>
        {saveHint(empty, signedIn)}
      </p>
      <Button
        type="submit"
        variant="primary"
        disabled={empty}
        loading={pending}
        loadingText="Criando link…"
        aria-describedby={hintId}
      >
        Criar link
      </Button>
      <p id={errorId} className={styles.error} role="alert">
        {status === "idle" ? "" : SAVE_SETUP_MESSAGES[status]}
      </p>
    </form>
  );
}

function saveHint(empty: boolean, signedIn: boolean): string {
  if (empty) return "Escolha pelo menos uma peça para salvar.";
  if (signedIn) return "O link fica salvo na sua conta.";
  return "Sem conta, o link expira em 7 dias. Depois de salvar, dá para guardá-lo numa conta.";
}
