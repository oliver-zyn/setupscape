"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { saveSetupAction } from "@/app/s/actions";
import {
  INITIAL_SAVE_SETUP_STATE,
  SCENE_FIELD,
  TITLE_FIELD,
  fitsInSceneLimit,
  readSaveTitle,
  saveSetupMessage,
  type SaveSetupState,
  type SaveSetupStatus,
} from "@/lib/setups/save-form";
import { Button } from "@/components/ui/Button";
import { SETUP_IMAGE_FIELD } from "@/lib/setups/setup-image";
import { SETUP_TITLE_MAX_LENGTH } from "@/lib/setups/title";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { captureSceneImage } from "./scene-image";
import { useOptionalShareCard } from "./ShareCardProvider";
import styles from "./share.module.css";

const TITLE_ERRORS: readonly SaveSetupStatus[] = ["title_too_long", "title_invalid"];

/** Sem conta: o link é a única forma de voltar ao setup, e qualquer pessoa com ele vê a cena. */
const SAVE_HINT = "O link não expira. Guarde-o: quem tiver o link vê o setup.";

/**
 * O formulário do "Salvar e compartilhar": manda a cena e o título e, se der certo, a action leva ao link
 * público. Cena grande demais ou título fora da regra nem saem do navegador. A imagem da prévia vai junto
 * quando dá.
 */
export function SaveSetupBar() {
  const store = useSceneStoreApi();
  const markSetupSaved = useViewStore((state) => state.markSetupSaved);
  const unmarkSetupSaved = useViewStore((state) => state.unmarkSetupSaved);
  const capture = useOptionalShareCard();
  const empty = useSceneStore((state) => state.scene.itens.length === 0);
  const [state, dispatch, pending] = useActionState(saveSetupAction, INITIAL_SAVE_SETUP_STATE);
  const [clientStatus, setClientStatus] = useState<SaveSetupStatus>("idle");
  // Resposta do servidor que a pessoa já corrigiu editando o título: deixa de aparecer.
  const [dismissedState, setDismissedState] = useState<SaveSetupState | null>(null);
  // Controlado: o React limpa campos não controlados depois da action, e um erro apagaria o título.
  const [title, setTitle] = useState("");
  // Este envio marcou o "já salvou": dando certo, a action leva ao link e o formulário some; voltando um estado, o
  // servidor recusou, e a marca sai.
  const markedBySubmit = useRef(false);
  const hintId = useId();
  const titleId = useId();
  const titleHintId = useId();
  const errorId = useId();
  const serverState = state === dismissedState ? INITIAL_SAVE_SETUP_STATE : state;
  const shown: SaveSetupState = clientStatus === "idle" ? serverState : { status: clientStatus };
  const status = shown.status;
  const titleError = TITLE_ERRORS.includes(status);

  useEffect(() => {
    if (!markedBySubmit.current || state === INITIAL_SAVE_SETUP_STATE) return;
    markedBySubmit.current = false;
    unmarkSetupSaved();
  }, [state, unmarkSetupSaved]);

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
    if (!useViewStore.getState().setupSaved) {
      markedBySubmit.current = true;
      markSetupSaved();
    }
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
        {empty ? "Escolha pelo menos uma peça para salvar." : SAVE_HINT}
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
        {saveSetupMessage(shown)}
      </p>
    </form>
  );
}
